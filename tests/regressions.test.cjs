'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadCalculator } = require('./support/calculator.cjs');

test('R-03: impossible weight or height blocks batch packaging without losing order demand', () => {
    const { calc, state, element, field } = loadCalculator();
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
