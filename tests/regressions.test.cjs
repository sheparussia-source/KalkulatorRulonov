'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadCalculator } = require('./support/calculator.cjs');

test('R-03: impossible weight or height blocks batch packaging without losing order demand', () => {
    const { calc, state, element, field } = loadCalculator();
    calc.manualSelectScheme('ind_12');
    for (const [id, value] of [['inputMaxWeightLimit', 50], ['inputMaxHeightLimit', 300]]) {
        field('inputMaxWeightLimit', 1000);
        field('inputMaxHeightLimit', 1800);
        field(id, value);
        const roll = calc.calculateAll();
        assert.equal(calc.computeMaxAllowedTiers(roll), 0);
        calc.autoFitTiersToLimits();
        assert.equal(state.tiers, 3);
        const batch = calc.computeBatch(roll);
        assert.equal(batch.canPack, false);
        assert.equal(batch.totalRollsNeeded, 178);
        for (const key of ['rollsPerPallet', 'fullPallets', 'remainderRolls', 'totalPallets', 'lastPalletGrossKg',
            'lastPalletTiers', 'totalBatchGrossKg', 'totalSheetsAllPallets']) assert.equal(batch[key], 0, key);
        assert.equal(element('batchTotalPallets').textContent, '—');
        assert.equal(element('batchTotalGrossKg').textContent, '—');
        assert.match(element('palletLimitsStatusText').textContent, /Нет допустимых ярусов/);
        assert.match(calc.comparisonPrintHtml(roll), /Нет допустимых ярусов/);
        assert.equal(element('btnSaveComparison').disabled, true);
    }
    field('inputMaxHeightLimit', 1800);
    assert.equal(calc.computeBatch(calc.calculateAll()).totalPallets, 5);
    assert.equal(element('btnSaveComparison').disabled, false);
});

test('R-03: an empty layout has no capacity and cannot trigger division by zero', () => {
    const { calc, state } = loadCalculator();
    state.schemes = [];
    const batch = calc.computeBatch(calc.calculateAll());
    assert.equal(batch.canPack, false);
    assert.equal(batch.lastPalletRolls, 0);
    assert.equal(batch.totalPallets, 0);
    assert.equal(batch.totalRollsNeeded, 178);
});

test('R-04: both pallet sizes use the original diameter at the gap between capacities', () => {
    const { calc, state, field } = loadCalculator();
    Object.assign(state, { orientation: 'horizontal', horizAxis: 'along_width', tiers: 2,
        batchOrderUnit: 'rolls', batchOrderValue: 3 });
    field('inputRollDiam', '400,04');
    const roll = calc.calculateAll();
    assert.equal(roll.rawD, 400.04);
    assert.equal(roll.D, 400);
    assert.equal(roll.rollsPerTier, 2);
    assert.equal(roll.totalRollsOnPallet, 4);
    const batch = calc.computeBatch(roll);
    assert.equal(batch.lastPalletTiers, 2);
    assert.equal(batch.lastPalletHeightMm, 953);
    assert.equal(batch.lastPalletSheets, 2);
    assert.ok(Math.abs(calc.comparisonCost(calc.comparisonCounts(batch)).rub - 139.3) < 1e-8);
});

test('R-06: changing thickness at the lower diameter bound updates length and keeps the warning on blur', () => {
    const { calc, element, field } = loadCalculator();
    field('inputRollLength', 4);
    field('inputThickness', 10, 'input');
    field('inputThickness', 10, 'change');
    const roll = calc.calculateAll();
    assert.equal(roll.rawD, 93);
    assert.equal(roll.lengthMeters, Math.PI * (93 * 93 - 92 * 92) / 40);
    assert.match(element('rollLengthLimitWarning').textContent, /невозможно сохранить.*минимальном диаметре 93 мм/);
    field('inputRollLength', 150);
    assert.equal(calc.calculateAll().lengthMeters, 150);
    assert.equal(element('rollLengthLimitWarning').textContent, '');
});

test('R-06: an incomplete short target can be extended before committing it', () => {
    const { calc, element, field } = loadCalculator();
    const original = calc.calculateAll().lengthMeters;
    field('inputRollLength', 1, 'input');
    assert.equal(calc.calculateAll().lengthMeters, original);
    assert.equal(element('inputRollLength').value, '1');
    field('inputRollLength', 1, 'change');
    assert.equal(calc.calculateAll().rawD, 93);
    assert.match(element('rollLengthLimitWarning').textContent, /невозможно сохранить/);
});

test('R-07: slider and typed diameter share the core-dependent bounds', () => {
    const { calc, element, field, state } = loadCalculator();
    calc.setCalcLockMode('diam');
    calc.selectCore(152);
    assert.equal(element('sliderRollDiam').min, 177);
    assert.equal(element('sliderRollDiam').max, 1200);
    field('sliderRollDiam', 100, 'input');
    assert.equal(state.rollDiam, 177);
    field('inputRollDiam', 100);
    assert.equal(state.rollDiam, 177);
    field('inputRollDiam', 1100.25);
    assert.equal(element('sliderRollDiam').value, 1100.25);
    field('sliderRollDiam', 1201, 'input');
    assert.equal(state.rollDiam, 1200);
    field('inputCoreWall', 35);
    assert.equal(element('sliderRollDiam').min, 223);
    calc.setQuickDiam(100);
    assert.equal(state.rollDiam, 223);
});

test('R-09: the copied summary uses committed parameters and includes all active warnings', () => {
    const { calc, element, field, loadSummary } = loadCalculator();
    const summary = loadSummary();
    field('inputRollLength', 4);
    field('inputThickness', 10);
    field('inputMaxWeightLimit', 50);
    field('inputMaxHeightLimit', 300);
    field('inputWidth', 9999, 'input');
    element('overhangWarningBanner').classList.remove('hidden');
    element('overhangWarningText').textContent = 'Нахлёст рулонов. Свес за край паллеты.';
    const text = summary.buildSummaryText();
    assert.match(text, /Ширина 500 мм/);
    assert.doesNotMatch(text, /9999/);
    for (const warning of ['невозможно сохранить', 'Превышение', 'Нет допустимых ярусов', 'Нахлёст', 'Свес']) {
        assert.ok(text.includes(warning), warning);
    }
    element('overhangWarningBanner').classList.add('hidden');
    assert.doesNotMatch(summary.buildSummaryText(), /Нахлёст/);
    assert.ok(calc.calculateAll().lengthMeters > 4);
});

test('R-12: numeric controls reject trailing junk, prefixes, exponents and malformed grouping', () => {
    const { state, field } = loadCalculator();
    for (const invalid of ['2abc', '2,5', '0x2', '1e1', '1 2']) {
        field('inputTiers', invalid);
        assert.equal(state.tiers, 3, invalid);
    }
    field('inputTiers', '2');
    assert.equal(state.tiers, 2);
    for (const invalid of ['0x2', '1,2.3', '1e309', '1 2', '-1', '']) {
        field('inputDensity', invalid);
        assert.equal(state.density, 0.92, invalid);
    }
    field('inputDensity', '0,95');
    field('inputWidth', '1 200,5');
    assert.equal(state.density, 0.95);
    assert.equal(state.rollWidth, 1200.5);
    field('inputWidth', '12 00,5');
    assert.equal(state.rollWidth, 1200.5);
});

test('R-01: an allowed overhang stays conditional and is shown on all report paths', () => {
    const { calc, state, element, loadSummary } = loadCalculator();
    Object.assign(state, { orientation: 'horizontal', horizAxis: 'along_length',
        rollWidth: 1300, tiers: 1, batchOrderUnit: 'rolls', batchOrderValue: 8 });
    calc.updateUI();
    const roll = calc.calculateAll();
    const batch = calc.computeBatch(roll);
    assert.equal(batch.canPack, true);
    assert.equal(batch.totalPallets, 3);
    const warning = /Свес: слева 50 мм, справа 50 мм/;
    assert.match(element('overhangWarningText').textContent, warning);
    assert.match(element('compareTableBody').innerHTML, warning);
    assert.match(loadSummary().buildSummaryText(), warning);
    assert.match(element('printPalletWarnings').textContent, warning);
    assert.match(calc.comparisonPrintHtml(roll), warning);
    calc.saveCurrentCalc();
    state.rollWidth = 500;
    calc.updateUI();
    assert.match(element('compareTableBody').innerHTML, warning);
});

test('R-02: even a sub-mm physical overlap blocks custom packing while tangency is valid', () => {
    const { calc, state, element } = loadCalculator();
    const scheme = { id: 'custom_close', title: 'Проба', pallet: '1200x800',
        maxDiam: 235, isCustom: true, points: [{ nx: 300 / 1200, ny: 0.5 }, { nx: 534.8 / 1200, ny: 0.5 }] };
    state.schemes.push(scheme);
    calc.manualSelectScheme(scheme.id);
    let roll = calc.calculateAll();
    assert.equal(calc.computeBatch(roll).canPack, false);
    assert.equal(calc.computeMaxAllowedTiers(roll), 0);
    assert.equal(roll.totalRollsOnPallet, 0);
    assert.match(element('overhangWarningText').textContent, /пересекаются.*0,2 мм/);
    assert.equal(element('printTotalRolls').textContent, '—');
    scheme.points[1].nx = 535 / 1200;
    calc.updateUI();
    roll = calc.calculateAll();
    assert.equal(calc.computeBatch(roll).canPack, true);
    assert.equal(roll.totalRollsOnPallet, 6);
});

test('R-05: pyramid centers, full and partial heights share the support geometry in both axes', () => {
    const { calc, state } = loadCalculator();
    Object.assign(state, { orientation: 'horizontal', horizStackType: 'pyramid', rollDiam: 235,
        rollWidth: 500, rollGap: 40, tiers: 3, batchOrderUnit: 'rolls', batchOrderValue: 7 });
    for (const axis of ['along_length', 'along_width']) {
        state.horizAxis = axis;
        const roll = calc.calculateAll();
        const g = roll.geometry;
        const d = 235;
        const rise = Math.sqrt(d * d - 137.5 * 137.5);
        assert.equal(roll.totalHeightMm, Math.round(145 + 4 + d + (roll.effectiveTiers - 1) * rise));
        const batch = calc.computeBatch(roll);
        assert.equal(batch.canPack, true);
        assert.equal(batch.lastPalletHeightMm, Math.round(145 + 4 + d + (batch.lastPalletTiers - 1) * rise));

        // Fill bottom-up, including the actual number of rolls on the last pallet.
        let remaining = batch.lastPalletRolls;
        const placed = [];
        for (let t = 0; t < batch.lastPalletTiers; t++) {
            for (let i = 0; i < g.across - t; i++) for (let a = 0; a < g.axial; a++) {
                if (remaining === 0) continue;
                const point = calc.horizontalTierCenter(g, t, i, a);
                if (t > 0) {
                    for (const supportIndex of [i, i + 1]) {
                        const support = placed.find(p => p.t === t - 1 && p.i === supportIndex && p.a === a);
                        assert.ok(support);
                        assert.ok(Math.abs(Math.hypot(point.x - support.x, point.y - support.y, point.z - support.z) - d) < 1e-8);
                    }
                }
                for (const prior of placed.filter(p => p.a === a)) {
                    assert.ok(Math.hypot(point.x - prior.x, point.y - prior.y, point.z - prior.z) >= d - 1e-8);
                }
                placed.push({ ...point, t, i, a });
                remaining--;
            }
        }
        assert.equal(remaining, 0);
    }
});

test('R-05: a gap at or above the diameter blocks the pyramid, and third-tier overlap is prevented', () => {
    const { calc, state, element } = loadCalculator();
    Object.assign(state, { orientation: 'horizontal', horizStackType: 'pyramid', rollDiam: 100,
        rollWidth: 500, tiers: 4, rollGap: 80 });
    assert.equal(calc.calculateAll().maxPyramidTiers, 2);
    calc.updateUI();
    assert.equal(state.tiers, 2);
    for (const gap of [100, 101]) {
        state.rollGap = gap;
        calc.updateUI();
        assert.equal(calc.computeBatch(calc.calculateAll()).canPack, false);
        assert.equal(element('batchTotalPallets').textContent, '—');
        assert.match(element('overhangWarningText').textContent, /двух опор нет/);
    }
});

test('R-05: 2D top-tier outlines project the same pyramid centers that 3D receives', () => {
    const { calc, state, captureViews } = loadCalculator();
    Object.assign(state, { orientation: 'horizontal', horizStackType: 'pyramid',
        rollDiam: 235, rollWidth: 500, rollGap: 40, tiers: 2 });
    for (const axis of ['along_length', 'along_width']) {
        state.horizAxis = axis;
        const roll = calc.calculateAll();
        const { outlines, meshes } = captureViews(roll);
        assert.equal(meshes.length, roll.totalRollsOnPallet);
        const upper = meshes.filter(mesh => mesh.tier === 1);
        assert.equal(outlines.length, upper.length);
        const scale = Math.min((480 - 68) / 1200, (320 - 68) / 800);
        for (let i = 0; i < upper.length; i++) {
            const [x, y, w, h] = outlines[i];
            assert.ok(Math.abs((x + w / 2 - 240) / scale - upper[i].x) < 1e-8);
            assert.ok(Math.abs((y + h / 2 - 160) / scale - upper[i].z) < 1e-8);
            assert.equal(Math.round(upper[i].y + 235 / 2), roll.totalHeightMm);
        }
    }
});

test('R-08: height uses one final whole-mm rounding in vertical, horizontal and pyramid layouts', () => {
    const { calc, state } = loadCalculator();
    Object.assign(state, { activeSchemeId: 'std_1', tiers: 1, rollGap: 0, maxWeightLimitKg: 3000 });
    for (const [orientation, stack] of [['vertical', 'straight'], ['horizontal', 'straight'], ['horizontal', 'pyramid']]) {
        for (const [fraction, expected, allowed] of [[0.49, 304, true], [0.50, 305, false], [0.51, 305, false]]) {
            Object.assign(state, { orientation, horizStackType: stack, maxHeightLimitMm: 304,
                rollDiam: 155 + fraction, rollWidth: 155 + fraction });
            const roll = calc.calculateAll();
            assert.equal(roll.totalHeightMm, expected);
            assert.equal(calc.computeMaxAllowedTiers(roll) > 0, allowed);
        }
    }
});

test('R-10: full and partial pallets include wrap independently of sheets and match the price', () => {
    const { calc, state } = loadCalculator();
    state.batchOrderUnit = 'rolls';
    const capacity = calc.calculateAll().totalRollsOnPallet;
    state.batchOrderValue = capacity + 1;
    for (const useInterlayer of [false, true]) {
        state.useInterlayer = useInterlayer;
        const roll = calc.calculateAll();
        const batch = calc.computeBatch(roll);
        const sheets = useInterlayer ? state.tiers + 1 : 0;
        assert.equal(batch.totalPallets, 2);
        assert.equal(batch.totalSheetsAllPallets, sheets);
        assert.equal(batch.totalWrapAllPallets, 3);
        assert.equal(calc.comparisonCounts(batch).stretch, 2);
        assert.ok(Math.abs(batch.lastPalletGrossKg - (roll.grossWeightKg + 22 + 1.5 + (useInterlayer ? 0.8 : 0))) < 1e-8);
        assert.ok(Math.abs(batch.totalBatchGrossKg - ((capacity + 1) * roll.grossWeightKg + 44 + 3 + sheets * 0.8)) < 1e-8);
        assert.ok(Math.abs(calc.comparisonCost(calc.comparisonCounts(batch)).rub - ((capacity + 1) * 1.1 + sheets * 3 + 260)) < 1e-8);
    }
});

test('R-13: limits govern tiers above 20 and reject an over-limit selected plan', () => {
    const { calc, state, field, element } = loadCalculator();
    Object.assign(state, { rollWidth: 10, rollDiam: 100, maxHeightLimitMm: 3500,
        maxWeightLimitKg: 3000, batchOrderUnit: 'rolls', batchOrderValue: 300 });
    calc.manualSelectScheme('std_1');
    const max = calc.computeMaxAllowedTiers(calc.calculateAll());
    assert.equal(max, 239);
    field('inputTiers', 50);
    assert.equal(state.tiers, 50);
    calc.autoFitTiersToLimits();
    assert.equal(state.tiers, max);
    assert.equal(Number(element('inputTiers').max), max);
    field('inputMaxHeightLimit', 300);
    assert.equal(calc.computeBatch(calc.calculateAll()).canPack, false);
    calc.autoFitTiersToLimits();
    assert.equal(state.tiers, 11);
    assert.equal(calc.computeBatch(calc.calculateAll()).canPack, true);
});

test('R-13: automatic scheme selection tries a smaller footprint count when weight rules out the largest', () => {
    const { calc, state, field } = loadCalculator();
    field('inputMaxWeightLimit', 50);
    assert.equal(state.activeSchemeId, 'std_1');
    assert.equal(calc.computeMaxAllowedTiers(calc.calculateAll()), 1);
    calc.autoFitTiersToLimits();
    assert.equal(calc.computeBatch(calc.calculateAll()).canPack, true);
});

