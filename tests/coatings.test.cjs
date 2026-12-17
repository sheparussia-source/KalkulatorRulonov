'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadCalculator } = require('./support/calculator.cjs');

const ROOT = path.join(__dirname, '..');

test('coatings: Mono without lacquer matches baseline defaults and hides details', () => {
    const { calc, state, element } = loadCalculator();
    assert.equal(state.glueCount, 0);
    assert.equal(state.hasVarnish, false);
    assert.equal(state.weighCoats, false);
    assert.equal(state.coatUm0, 1);
    assert.equal(state.coatUm1, 1);
    assert.equal(state.coatUm2, 1);
    assert.equal(state.coatGsm0, 2);
    assert.equal(state.coatGsm1, 2);
    assert.equal(state.coatGsm2, 1.5);
    assert.equal(element('coatDetails').hidden, true);

    const roll = calc.calculateAll();
    assert.equal(roll.h_um, 50);
    assert.equal(roll.effective_h_um, 50);
    assert.equal(calc.dryCoatMass(), 0);
    assert.ok(Math.abs(roll.lengthMeters - Math.PI * (235 * 235 - 92 * 92) / 200) < 1e-9);
    assert.ok(Math.abs(roll.netWeightKg - roll.areaSqM * 50 * 0.92 / 1000) < 1e-9);

    // Baseline print and saved comparison lines stay clean without extra coating clutter
    calc.fillPrintCard(roll);
    assert.equal(element('printThickness').textContent, '50 мкм');
    const lines = calc.parameterLines(roll);
    assert.equal(lines[0], 'Ø 235 мм · 500 мм · 50 мкм');
    assert.ok(!lines.some(l => /клей|лак|Дуплекс|Триплекс/i.test(l)));
});

test('coatings: full matrix (Mono/Duplex/Triplex × lacquer × mass × windingLayers 1/2/4) forward & inverse round-trip', () => {
    const { calc, state } = loadCalculator();
    for (const layers of [1, 2, 4]) {
        for (const glueCount of [0, 1, 2]) {
            for (const hasVarnish of [false, true]) {
                for (const weighCoats of [false, true]) {
                    const coatUm0 = 0.75, coatUm1 = 1.25, coatUm2 = 0.6;
                    const coatGsm0 = 2.1, coatGsm1 = 1.85, coatGsm2 = 1.45;
                    Object.assign(state, {
                        coreInnerDiam: 76, coreWall: 8, coreDensity: 0.72,
                        thicknessMicrons: 60, rollWidth: 450, density: 0.92,
                        windingLayers: layers, glueCount, hasVarnish, weighCoats,
                        coatUm0, coatUm1, coatUm2, coatGsm0, coatGsm1, coatGsm2
                    });

                    const extraUm = (glueCount >= 1 ? coatUm0 : 0) + (glueCount >= 2 ? coatUm1 : 0) + (hasVarnish ? coatUm2 : 0);
                    const expectedH = 60 + extraUm;
                    const extraGsm = weighCoats
                        ? ((glueCount >= 1 ? coatGsm0 : 0) + (glueCount >= 2 ? coatGsm1 : 0) + (hasVarnish ? coatGsm2 : 0))
                        : 0;

                    // Forward D -> L
                    calc.acceptRollDiameter(320);
                    const f = calc.calculateAll();
                    const expL = Math.PI * (320 * 320 - 92 * 92) / (4 * expectedH * layers);
                    const expArea = expL * 0.45 * layers;
                    const expNet = expArea * (60 * 0.92 + extraGsm) / 1000;
                    assert.ok(Math.abs(f.h_um - expectedH) < 1e-12);
                    assert.ok(Math.abs(f.effective_h_um - expectedH * layers) < 1e-12);
                    assert.ok(Math.abs(f.lengthMeters - expL) < 1e-9);
                    assert.ok(Math.abs(f.areaSqM - expArea) < 1e-9);
                    assert.ok(Math.abs(f.netWeightKg - expNet) < 1e-9);

                    // Inverse L -> D
                    calc.setLengthAndRecalcDiam(500);
                    const invL = calc.calculateAll();
                    const expD = Math.round(Math.sqrt(4 * expectedH * layers * 500 / Math.PI + 92 * 92) * 10) / 10;
                    assert.equal(invL.D, expD);
                    assert.ok(Math.abs(invL.lengthMeters - 500) < 1e-9);

                    // Inverse Net Weight -> L -> D
                    calc.setNetWeightAndRecalc(18.5);
                    const invW = calc.calculateAll();
                    const expReqL = (18.5 * 1e6) / (450 * layers * (60 * 0.92 + extraGsm));
                    assert.ok(Math.abs(invW.lengthMeters - expReqL) < 1e-8);
                    assert.ok(Math.abs(invW.netWeightKg - 18.5) < 1e-8);
                }
            }
        }
    }
});

test('coatings: mass toggle affects roll weight, pallet weight, max tiers and batch rolls without changing geometry', () => {
    const { calc, state } = loadCalculator();
    Object.assign(state, {
        thicknessMicrons: 20, rollWidth: 500, density: 0.92, windingLayers: 1,
        glueCount: 2, hasVarnish: true,
        coatUm0: 1, coatUm1: 1, coatUm2: 1,
        coatGsm0: 2, coatGsm1: 2, coatGsm2: 1.5,
        tiers: 2, maxWeightLimitKg: 580, maxHeightLimitMm: 1800,
        batchOrderValue: 1000, batchOrderUnit: 'kg'
    });
    calc.setLengthAndRecalcDiam(1000);

    state.weighCoats = false;
    const cOff = calc.calculateAll();
    const tOff = calc.computeMaxAllowedTiers(cOff);
    const bOff = calc.computeBatch(cOff);

    state.weighCoats = true;
    const cOn = calc.calculateAll();
    const tOn = calc.computeMaxAllowedTiers(cOn);
    const bOn = calc.computeBatch(cOn);

    assert.equal(cOn.D, cOff.D);
    assert.equal(cOn.lengthMeters, cOff.lengthMeters);
    assert.ok(Math.abs((cOn.netWeightKg - cOff.netWeightKg) - 2.75) < 1e-9);
    assert.ok(cOn.totalPalletGrossWeight > cOff.totalPalletGrossWeight);
    assert.equal(tOff, 2);
    assert.equal(tOn, 1);
    assert.equal(bOff.totalRollsNeeded, 109);
    assert.equal(bOn.totalRollsNeeded, 84);
});

test('coatings: comma/dot fractional inputs, validation, hidden-field isolation, summary, print, saved calcs and reset', () => {
    const { calc, state, element, field, loadSummary } = loadCalculator();
    const summary = loadSummary();
    const fire = (el, ev) => (el.handlers[ev] || []).forEach(fn => fn({ target: el }));

    // Switch to Triplex + Lacquer + Mass ON via DOM events
    const structEl = element('filmStructure');
    structEl.value = '2';
    fire(structEl, 'change');

    const varnishEl = element('hasVarnish');
    varnishEl.checked = true;
    fire(varnishEl, 'change');

    const weighEl = element('weighCoats');
    weighEl.checked = true;
    fire(weighEl, 'change');

    assert.equal(element('coatDetails').hidden, false);
    assert.equal(element('coatRow0').hidden, false);
    assert.equal(element('coatRow1').hidden, false);
    assert.equal(element('coatRow2').hidden, false);

    // Comma and dot fractional inputs
    field('coatUm0', '0,8');
    field('coatUm1', '1.25');
    field('coatUm2', '0,5');
    field('coatGsm0', '2,2');
    field('coatGsm1', '1.8');
    field('coatGsm2', '1,4');

    assert.ok(Math.abs(calc.webThickness() - 52.55) < 1e-9);
    assert.ok(Math.abs(calc.dryCoatMass() - 5.4) < 1e-9);

    // Reject invalid inputs (junk, negative, zero thickness)
    field('coatUm0', 'abc');
    assert.equal(state.coatUm0, 0.8);
    field('coatUm0', '0');
    assert.equal(state.coatUm0, 0.8);
    field('coatGsm0', '-3');
    assert.equal(state.coatGsm0, 2.2);
    // Zero dry grammage IS allowed
    field('coatGsm0', '0');
    assert.equal(state.coatGsm0, 0);
    field('coatGsm0', '2,2');
    assert.equal(state.coatGsm0, 2.2);

    // Coat total must be formatted cleanly (2 decimals, not 8-decimal float noise)
    const totalText = element('coatTotal').textContent;
    assert.ok(totalText.includes('Полотно: 50 + 0,8 + 1,25 + 0,5 = 52,55 мкм'));
    assert.equal(element('coatDelta2').textContent, '+2,55 мкм');
    assert.match(totalText, /Масса покрытий: \+\d+,\d{2} кг \(\+5,4 г\/м²\)/);
    assert.doesNotMatch(totalText, /\d,\d{4,}/);

    // Print card and copied summary include structure and coatings
    calc.fillPrintCard();
    assert.match(element('printThickness').textContent, /Триплекс \+ лак: 50 \+ клей 1: 0,8 \+ клей 2: 1,25 \+ лак: 0,5 = 52,55 мкм.*\+5,4 г\/м²/);
    const sumText = summary.buildSummaryText();
    assert.match(sumText, /Структура: Триплекс \+ лак/);
    assert.match(sumText, /\+5,4 г\/м²/);

    // Fit tiers to limits so pallet is packable and save calculation to comparison
    state.tiers = 2;
    calc.updateUI();
    element('inputCompareComment').value = 'Триплекс с лаком';
    calc.saveCurrentCalc();
    assert.match(element('compareTableBody').innerHTML, /Триплекс \+ лак/);
    assert.match(element('compareTableBody').innerHTML, /52,55 мкм/);

    // Switch back to Duplex (no lacquer): coatRow1 & coatRow2 hidden and excluded from math!
    structEl.value = '1';
    fire(structEl, 'change');
    varnishEl.checked = false;
    fire(varnishEl, 'change');
    assert.equal(element('coatRow0').hidden, false);
    assert.equal(element('coatRow1').hidden, true);
    assert.equal(element('coatRow2').hidden, true);
    assert.ok(Math.abs(calc.webThickness() - 50.8) < 1e-9);
    assert.ok(Math.abs(calc.dryCoatMass() - 2.2) < 1e-9);

    // Switch to Mono (no lacquer): all coating fields hidden & excluded even while weighCoats was checked
    structEl.value = '0';
    fire(structEl, 'change');
    assert.equal(element('coatDetails').hidden, true);
    assert.equal(calc.webThickness(), 50);
    assert.equal(calc.dryCoatMass(), 0);

    // Reset to defaults restores all coating values and UI
    fire(element('btnResetDefaults'), 'click');
    assert.equal(state.glueCount, 0);
    assert.equal(state.hasVarnish, false);
    assert.equal(state.weighCoats, false);
    assert.equal(state.coatUm0, 1);
    assert.equal(state.coatUm1, 1);
    assert.equal(state.coatUm2, 1);
    assert.equal(state.coatGsm0, 2);
    assert.equal(state.coatGsm1, 2);
    assert.equal(state.coatGsm2, 1.5);
    assert.equal(element('coatGsm2').value, '1,5');
    assert.equal(element('coatDetails').hidden, true);
});

test('coatings: index.html preserves strict CSP and includes all four SHEPAX help popovers', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    // Strict CSP: zero inline <style>, zero style="..." attributes, zero inline event handlers
    assert.doesNotMatch(html, /<style[\s>]/i);
    assert.doesNotMatch(html, /\sstyle\s*=/i);
    assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
    assert.doesNotMatch(html, /<script(?![^>]*(?:\bsrc=|type=["']application\/ld\+json["']))/i);

    // All 4 required SHEPAX help popovers present
    for (const title of [
        'data-help-title="Толщина плёнок"',
        'data-help-title="Учёт клея и лака"',
        'data-help-title="Толщина и сухой расход"',
        'data-help-title="Учёт массы покрытий"'
    ]) {
        assert.ok(html.includes(title), 'Missing help popover: ' + title);
    }
});
