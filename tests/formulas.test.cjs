'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');

function loadCalcContext() {
  const ctx = {
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    Date,
    JSON,
    Infinity,
    NaN,
    isFinite,
    isNaN,
    parseFloat,
    parseInt,
    console,
    localStorage: {
      _map: new Map(),
      getItem(k) { return this._map.has(k) ? this._map.get(k) : null; },
      setItem(k, v) { this._map.set(k, String(v)); },
      removeItem(k) { this._map.delete(k); },
    },
    document: {
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
      activeElement: null,
    },
    window: {
      addEventListener: () => {},
      devicePixelRatio: 1,
      print: () => {},
    },
  };
  ctx.globalThis = ctx;

  // Load pure math/layout/packing modules verbatim
  for (const rel of ['js/formulas.js', 'js/pallet.js', 'js/packing.js']) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInNewContext(code, ctx, { filename: rel });
  }

  // Extract default `state` and `calculateAll()` verbatim from js/ui.js without DOM bootstrap
  const uiSrc = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8').replace(/\r\n/g, '\n');
  const stateMatch = uiSrc.match(/const state = \{[\s\S]*?\n\};/);
  const calcMatch = uiSrc.match(/function calculateAll\(\) \{[\s\S]*?\n\}\n/);
  assert.ok(stateMatch, 'state object must exist in js/ui.js');
  assert.ok(calcMatch, 'calculateAll() must exist in js/ui.js');
  vm.runInNewContext(stateMatch[0] + '\nthis.state = state;\n' + calcMatch[0], ctx, { filename: 'js/ui.js#calc' });

  ctx.initSchemes();
  return ctx;
}

const near = (actual, expected, eps = 1e-6, label = '') => {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${label}: expected ${expected} ± ${eps}, got ${actual}`
  );
};

test('filmLengthMeters & formatRollMeters exact spiral winding formula', () => {
  const ctx = loadCalcContext();
  // Default: D=235, dCore=76 + 2*8 = 92, effectiveH=50 um
  // L = pi * (235^2 - 92^2) / (4 * 50) = pi * (55225 - 8464) / 200 = pi * 46761 / 200 = 734.5200704...
  const expectedL = (Math.PI * (235 * 235 - 92 * 92)) / (4 * 50);
  near(ctx.filmLengthMeters(235, 92, 50), expectedL, 1e-9, 'default length');
  assert.equal(ctx.filmLengthMeters(92, 92, 50), 0);
  assert.equal(ctx.filmLengthMeters(80, 92, 50), 0);
  assert.equal(ctx.filmLengthMeters(235, 92, 0), 0);
  assert.equal(ctx.formatRollMeters(expectedL), '734,520');
});

test('calculateAll baseline default control values (D=235, B=500, h=50, EUR 3 tiers, std_18)', () => {
  const ctx = loadCalcContext();
  const c = ctx.calculateAll();
  assert.equal(c.D, 235);
  assert.equal(c.d_inner, 76);
  assert.equal(c.d_core, 92);
  assert.equal(c.layers, 1);
  assert.equal(c.effective_h_um, 50);
  near(c.lengthMeters, 734.5200704317347, 1e-6, 'lengthMeters');
  assert.equal(c.turnsCount, 1430);
  near(c.areaSqM, 367.26003521586734, 1e-6, 'areaSqM');
  near(c.netWeightKg, 16.8939616199299, 1e-6, 'netWeightKg');
  // Core weight: (pi/4)*(92^2 - 76^2) * 500 / 1000 * 0.72 / 1000
  const expCore = ((Math.PI / 4) * (92 * 92 - 76 * 76) * 500 / 1000) * 0.72 / 1000;
  near(c.coreWeightKg, expCore, 1e-9, 'coreWeightKg');
  near(c.grossWeightKg, c.netWeightKg + expCore, 1e-9, 'grossWeightKg');
  assert.equal(c.rollsPerTier, 18);
  assert.equal(c.totalRollsOnPallet, 54);
  assert.equal(c.sheetsPerPallet, 3);
  // Height: 145 + 3*500 + 3*4 = 1657 mm
  assert.equal(c.totalHeightMm, 1657);
  // Impressions: floor(734520.0704 / 250) = 2938
  assert.equal(c.impPerRoll.wholeCount, 2938);
  assert.equal(c.totalPalletImpressionsWhole, 2938 * 54);
});

test('winding layers (2-layer sleeve, 4-layer gusset) preserve exact area/weight physics', () => {
  const ctx = loadCalcContext();
  ctx.state.windingLayers = 2;
  const c2 = ctx.calculateAll();
  assert.equal(c2.effective_h_um, 100);
  // Effective thickness doubles -> length halves, but area = L * B * 2 stays IDENTICAL!
  const expectedL2 = (Math.PI * (235 * 235 - 92 * 92)) / (4 * 100);
  near(c2.lengthMeters, expectedL2, 1e-9, '2-layer length');
  near(c2.areaSqM, expectedL2 * 0.5 * 2, 1e-9, '2-layer area');

  ctx.state.windingLayers = 4;
  const c4 = ctx.calculateAll();
  assert.equal(c4.effective_h_um, 200);
  near(c4.areaSqM, c2.areaSqM, 1e-6, '4-layer area equals 2-layer area for same D');
});

test('piecesInRoll & calculateImpressions multi-stream and remainder behavior', () => {
  const ctx = loadCalcContext();
  const fit1 = ctx.piecesInRoll(1000, 250, 1);
  assert.equal(fit1.count, 4000);
  assert.equal(fit1.remainderMm, 0);

  const fit2 = ctx.piecesInRoll(734.5200704317347, 250, 2);
  assert.equal(fit2.count, 2938 * 2);
  near(fit2.remainderMm, 20.0704317, 1e-4, 'remainderMm');

  const imp = ctx.calculateImpressions(1000, 300, 3);
  assert.equal(imp.wholeCount, 3333 * 3);
  assert.equal(ctx.piecesInRoll(1000, 0, 2), null);
});

test('pallet schemes: 16 preloaded schemes, std_3 triangle fit, and horizontal pyramid layout', () => {
  const ctx = loadCalcContext();
  assert.equal(ctx.state.schemes.length, 16);

  // std_18 fits 210mm on 1200x800, exceeds 800mm height at 235mm (so auto-select picks 12 rolls/tier)
  const s18 = ctx.state.schemes.find((s) => s.id === 'std_18');
  assert.equal(ctx.doesSchemeFitPallet(s18, 1200, 800, 210, 0), true);
  assert.equal(ctx.doesSchemeFitPallet(s18, 1200, 800, 235, 0), false);
  const ind12 = ctx.state.schemes.find((s) => s.id === 'ind_12');
  assert.equal(ctx.doesSchemeFitPallet(ind12, 1200, 800, 235, 0), true);

  // std_3 special triangle placement up to 460mm
  const s3 = ctx.state.schemes.find((s) => s.id === 'std_3');
  assert.equal(ctx.doesSchemeFitPallet(s3, 1200, 800, 460, 0), true);

  // Horizontal pyramid stacking
  ctx.state.orientation = 'horizontal';
  ctx.state.horizAxis = 'along_length';
  ctx.state.horizStackType = 'pyramid';
  ctx.state.tiers = 3;
  const stPyr = ctx.calculatePalletStructureForTiers(3, 235, 500, 0);
  // 1200/500 = 2 cols along length, 800/235 = 3 rows along width -> base 3 -> pyramid 3+2+1 = 6 * 2 = 12 rolls
  assert.equal(stPyr.rollsPerTier, 6);
  assert.equal(stPyr.maxPyramidTiers, 3);
  assert.equal(stPyr.totalRollsOnPallet, 12);
  assert.equal(stPyr.sheetsPerPallet, 1);
  // Height: 145 + 4 + 235 + 2 * 235 * sqrt(3)/2 = 791.03... -> 791
  assert.equal(stPyr.totalHeightMm, 791);
});

test('computeBatch & comparisonCost exact batch planning for 3000 kg order', () => {
  const ctx = loadCalcContext();
  const calc = ctx.calculateAll();
  const batch = ctx.computeBatch(calc);
  // 3000 / 16.8939616... = 177.578 -> 178 rolls
  assert.equal(batch.totalRollsNeeded, 178);
  // 178 / 54 = 3 full pallets (162) + 16 remainder = 4 pallets
  assert.equal(batch.totalPallets, 4);
  assert.equal(batch.fullPallets, 3);
  assert.equal(batch.remainderRolls, 16);
  assert.equal(batch.lastPalletRolls, 16);
  assert.equal(batch.lastPalletTiers, 1);
  assert.equal(batch.totalSheetsAllPallets, 3 * 3 + 1);

  const counts = ctx.comparisonCounts(batch);
  const cost = ctx.comparisonCost(counts);
  // 178*1.1 + 10*3 + 4*10 + 4*120 = 195.8 + 30 + 40 + 480 = 745.8 RUB
  near(cost.rub, 745.8, 1e-6, 'packaging cost RUB');
  near(cost.perKg, 745.8 / batch.actualNetKg, 1e-6, 'cost per kg');
});

test('computeMaxAllowedTiers respects height and weight limits', () => {
  const ctx = loadCalcContext();
  const calc = ctx.calculateAll();
  // 1800mm max height, 1000kg max weight: 3 tiers = 1657mm (~978.9 kg) <= limits; 4 tiers > 1800mm & > 1000kg
  assert.equal(ctx.computeMaxAllowedTiers(calc), 3);

  ctx.state.maxHeightLimitMm = 1200;
  assert.equal(ctx.computeMaxAllowedTiers(calc), 2);
});
