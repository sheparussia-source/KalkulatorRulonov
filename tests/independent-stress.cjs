'use strict';

// node tests/independent-stress.cjs [seed]
const assert = require('node:assert/strict');
const { loadCalculator } = require('./support/calculator.cjs');
const seed = Number(process.argv[2] ?? 20261209) >>> 0;
let rng = seed;
function integer(min, max) {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    return min + Math.floor(rng / 2 ** 32 * (max - min + 1));
}
function near(actual, expected, label) {
    assert.ok(Math.abs(actual - expected) <= 1e-8 * Math.max(1, Math.abs(expected)),
        label + ': expected ' + expected + ', got ' + actual);
}
function slots(span, size, gap) {
    let count = 0;
    while ((count + 1) * size + count * gap <= span + 1e-9) count++;
    return count;
}

const { calc, state } = loadCalculator();
const initial = { ...state };
const stats = {
    rollsAndOrders: 0, inversePairs: 0, inverseOutOfRange: 0, tierLimits: 0,
    blockedBatches: 0, horizontalOversize: 0, verticalLayouts: 0, strictGeometryFlagsWithinTolerance: 0
};
const palletTypes = Object.keys(calc.pallets);

function palletOracle(rollsInRow, across, direct, pyramid, tier, heightOfRoll, hasSheets) {
    const activeTiers = pyramid ? Math.min(tier, across) : tier;
    const sheets = hasSheets ? (pyramid ? 1 : activeTiers) : 0;
    const count = pyramid ? rollsInRow * activeTiers * (2 * across - activeTiers + 1) / 2 : direct * tier;
    const rise = pyramid ? heightOfRoll + (activeTiers - 1) * Math.sqrt(0.75) * heightOfRoll
        : tier * heightOfRoll;
    return { count, sheets, height: Math.round(145 + rise + sheets * state.interlayerThickMm) };
}

for (let i = 0; i < 20000; i++) {
    Object.assign(state, {
        rollDiam: integer(1770, 12000) / 10, coreInnerDiam: integer(0, 1) ? 76 : 152,
        coreWall: integer(1, 120) / 10, thicknessMicrons: integer(1, 1800) / 10,
        windingLayers: [1, 2, 4][integer(0, 2)], rollWidth: integer(30, 3000),
        density: integer(30, 200) / 100, coreDensity: integer(30, 120) / 100,
        printStepMm: integer(10, 1000), printStreams: integer(1, 12), tiers: integer(1, 12),
        palletType: palletTypes[integer(0, 2)], orientation: integer(0, 1) ? 'horizontal' : 'vertical',
        horizAxis: integer(0, 1) ? 'along_length' : 'along_width',
        horizStackType: integer(0, 1) ? 'pyramid' : 'straight', useInterlayer: Boolean(integer(0, 1)),
        rollGap: integer(0, 90), exactLockedLength: null,
        batchOrderUnit: ['rolls', 'kg', 'm', 'sqm', 'impr'][integer(0, 4)], batchOrderValue: integer(1, 100000)
    });
    const pallet = calc.pallets[state.palletType];
    state.palletWoodWeight = pallet.defaultWeight;
    const actual = calc.calculateAll();
    const d = state.rollDiam;
    const b = state.rollWidth;
    const core = state.coreInnerDiam + 2 * state.coreWall;
    const annulus = Math.PI * (d - core) * (d + core) / 4;
    const effectiveH = state.thicknessMicrons * state.windingLayers;
    const length = annulus / effectiveH;
    const area = length * b * state.windingLayers / 1000;
    const net = annulus * b * state.density / 1e6;
    const coreMass = Math.PI * state.coreWall * (state.coreInnerDiam + state.coreWall) * b * state.coreDensity / 1e6;
    const impressions = Math.floor(length * 1000 / state.printStepMm) * state.printStreams;
    for (const [key, expected] of Object.entries({
        rawD: d, lengthMeters: length, areaSqM: area, netWeightKg: net, coreWeightKg: coreMass,
        grossWeightKg: net + coreMass, effective_h_um: effectiveH
    })) near(actual[key], expected, i + ' ' + key);
    assert.equal(actual.turnsCount, Math.round((d - core) * 500 / effectiveH), 'turns ' + i);
    assert.equal(actual.impPerRoll.wholeCount, impressions, 'impressions ' + i);

    const horizontal = state.orientation === 'horizontal';
    const alongLength = state.horizAxis === 'along_length';
    const axial = slots(alongLength ? pallet.w : pallet.h, b, state.rollGap);
    const across = slots(alongLength ? pallet.h : pallet.w, d, state.rollGap);
    if (horizontal && (!axial || !across)) stats.horizontalOversize++;
    // R-01 remains pending. Model its current floor of one position separately from strict fit.
    const bottom = horizontal ? Math.max(1, axial) * Math.max(1, across)
        : state.schemes.find(s => s.id === state.activeSchemeId).points.length;
    const pyramid = horizontal && state.horizStackType === 'pyramid';
    const structure = t => palletOracle(Math.max(1, axial), Math.max(1, across), bottom, pyramid, t,
        horizontal ? d : b, state.useInterlayer);
    const full = structure(state.tiers);
    assert.equal(actual.totalRollsOnPallet, full.count, 'capacity ' + i);
    assert.equal(actual.totalHeightMm, full.height, 'height ' + i);
    assert.equal(actual.sheetsPerPallet, full.sheets, 'sheets ' + i);

    const wrap = state.useInterlayer ? state.stretchWrapWeightKg : 0;
    const one = structure(1);
    const possible = one.height <= state.maxHeightLimitMm
        && one.count * (net + coreMass) + pallet.defaultWeight + one.sheets * state.interlayerWeightKg + wrap
            <= state.maxWeightLimitKg;
    const perUnit = { kg: net, m: length, sqm: area, rolls: 1, impr: impressions }[state.batchOrderUnit];
    const rolls = perUnit > 0 ? Math.ceil(state.batchOrderValue / perUnit) : 0;
    const batch = calc.computeBatch(actual);
    assert.equal(batch.canPack, possible, 'plan availability ' + i);
    assert.equal(batch.totalRollsNeeded, rolls, 'order demand ' + i);
    near(batch.actualNetKg, rolls * net, i + ' order mass');
    near(batch.actualLengthM, rolls * length, i + ' order length');
    assert.equal(batch.actualImpressionsWhole, rolls * impressions, 'order impressions ' + i);

    if (possible) {
        const pallets = Math.ceil(rolls / full.count);
        const complete = Math.floor(rolls / full.count);
        const remainder = rolls % full.count;
        let partialTiers = 1;
        while (remainder > structure(partialTiers).count) partialTiers++;
        const sheets = complete * full.sheets + (remainder ? structure(partialTiers).sheets : 0);
        const gross = rolls * (net + coreMass) + pallets * (pallet.defaultWeight + wrap) + sheets * state.interlayerWeightKg;
        const cost = rolls * 1.1 + sheets * 3 + pallets * 130;
        assert.equal(batch.totalPallets, pallets, 'pallets ' + i);
        assert.equal(batch.fullPallets, complete, 'full pallets ' + i);
        assert.equal(batch.remainderRolls, remainder, 'remainder ' + i);
        assert.equal(batch.totalSheetsAllPallets, sheets, 'batch sheets ' + i);
        if (remainder) {
            assert.equal(batch.lastPalletTiers, partialTiers, 'partial tiers ' + i);
            assert.equal(batch.lastPalletHeightMm, structure(partialTiers).height, 'partial height ' + i);
        }
        near(batch.totalBatchGrossKg, gross, i + ' shipment weight');
        const pricing = calc.comparisonCost(calc.comparisonCounts(batch));
        near(pricing.rub, cost, i + ' price');
        near(pricing.perKg, rolls > 0 ? cost / (rolls * net) : 0, i + ' price per kg');
    } else {
        for (const key of ['rollsPerPallet', 'totalPallets', 'lastPalletTiers', 'totalSheetsAllPallets', 'totalBatchGrossKg']) {
            assert.equal(batch[key], 0, i + ' blocked ' + key);
        }
        assert.equal(calc.comparisonCost(calc.comparisonCounts(batch)).rub, 0);
        stats.blockedBatches++;
    }
    stats.rollsAndOrders++;
}

Object.assign(state, initial);
for (let i = 0; i < 5000; i++) {
    const h = integer(10, 500);
    const layers = [1, 2, 4][integer(0, 2)];
    const length = integer(100, 3000);
    const density = integer(50, 150) / 100;
    const width = integer(100, 1200);
    Object.assign(state, { thicknessMicrons: h, windingLayers: layers, density, rollWidth: width });
    const diameter = Math.hypot(92, Math.sqrt(4 * length * h * layers / Math.PI));
    if (diameter < 94 || diameter >= 1199) {
        stats.inverseOutOfRange++;
        continue;
    }
    const shownD = Math.round(diameter * 10) / 10;
    const mass = length * width * layers * h * density / 1e6;
    calc.setLengthAndRecalcDiam(length);
    near(calc.calculateAll().D, shownD, 'inverse length diameter');
    near(calc.calculateAll().lengthMeters, length, 'inverse length');
    calc.setNetWeightAndRecalc(mass);
    near(calc.calculateAll().D, shownD, 'inverse weight diameter');
    near(calc.calculateAll().netWeightKg, mass, 'inverse weight');
    stats.inversePairs++;
}

Object.assign(state, initial, { activeSchemeId: 'std_1', orientation: 'vertical' });
for (let i = 0; i < 2000; i++) {
    Object.assign(state, {
        rollWidth: integer(10, 900), rollDiam: integer(110, 425),
        maxHeightLimitMm: integer(300, 3500), maxWeightLimitKg: integer(50, 3000),
        useInterlayer: Boolean(integer(0, 1)), exactLockedLength: null
    });
    const actual = calc.calculateAll();
    let allowed = 0;
    for (let t = 1; t <= 15; t++) {
        const height = 145 + t * (state.rollWidth + (state.useInterlayer ? state.interlayerThickMm : 0));
        const mass = state.palletWoodWeight + t * actual.grossWeightKg
            + (state.useInterlayer ? t * state.interlayerWeightKg + state.stretchWrapWeightKg : 0);
        if (height <= state.maxHeightLimitMm && mass <= state.maxWeightLimitKg) allowed = t;
    }
    assert.equal(calc.computeMaxAllowedTiers(actual), allowed, 'tier limit ' + i);
    stats.tierLimits++;
}

Object.assign(state, initial);
for (const shape of state.schemes) for (const pallet of Object.values(calc.pallets)) {
    for (const d of [100, 150, 200, 235, 240, 295, 400, 480, 600, 800, 1200]) for (const gap of [0, 2, 10, 30]) {
        const pts = calc.getActualRollPositionsMm(shape, pallet.w, pallet.h, d, gap);
        const overhang = Math.max(...pts.flatMap(({ x, y }) => [d / 2 - x, d / 2 - y, x + d / 2 - pallet.w, y + d / 2 - pallet.h]));
        let minimum = Infinity;
        for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
            minimum = Math.min(minimum, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
        }
        if (calc.doesSchemeFitPallet(shape, pallet.w, pallet.h, d, gap)) {
            assert.ok(overhang <= 2.5 + 1e-8 && minimum >= d + gap - 2 - 1e-8, 'scheme tolerance ' + shape.id);
            if (overhang > 1e-8 || minimum < d - 1e-8) stats.strictGeometryFlagsWithinTolerance++;
        }
        stats.verticalLayouts++;
    }
}
console.log(JSON.stringify({ seed, ...stats, failures: 0 }, null, 2));
