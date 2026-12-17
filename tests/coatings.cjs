// Run from the repository root with node tests/coatings.cjs
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const fields = {};
const ctx = vm.createContext({window:{addEventListener(){}}, document:{
    getElementById(id){ return fields[id] ||= {}; }, querySelectorAll(){return [];}
}});
const run = code => vm.runInContext(code, ctx);
for (const name of ['formulas','pallet','packing','print','ui']) {
    run(fs.readFileSync('js/' + name + '.js','utf8'));
}
run('updateUI = () => {}; state.thicknessMicrons = 80; state.rollWidth = 500; state.density = 0.92');
for (const glue of [0,1,2]) for (const varnish of [false,true]) for (const mass of [false,true]) {
    const h = 80 + glue + Number(varnish);
    const gsm = 80 * .92 + (mass ? glue * 2 + Number(varnish) * 1.5 : 0);
    run(`Object.assign(state, {glueCount:${glue},hasVarnish:${varnish},weighCoats:${mass}});setLengthAndRecalcDiam(1000)`);
    const c = run('calculateAll()');
    assert.equal(c.h_um,h);
    assert.equal(c.D,Math.round(Math.sqrt(4000*h/Math.PI+c.d_core**2)*10)/10);
    assert.ok(Math.abs(c.netWeightKg-gsm/2)<1e-8);
    run('setNetWeightAndRecalc('+gsm/2+')');
    assert.ok(Math.abs(run('calculateAll().lengthMeters')-1000)<1e-8);
    run('state.exactLockedLength = null');
    assert.ok(Math.abs(run('calculateAll().lengthMeters')-Math.PI*(c.D**2-c.d_core**2)/(4*h))<1e-8);
}
run('Object.assign(state,{coatUm0:0.7,coatUm1:1.2,coatUm2:0.5,coatGsm1:1.9}); syncCoatingPanel();fillPrintCard()');
assert.match(fields.printThickness.textContent,/82,4/);
assert.equal(run('dryCoatMass()'),5.4);
run('state.glueCount=1;syncCoatingPanel()');
assert.equal(fields.coatRow1.hidden,true);
assert.equal(run('dryCoatMass()'),3.5);
assert.equal(run('webThickness()'),81.2);
run('Object.assign(state,coatingDefaults());syncCoatingPanel(true)');
assert.equal(fields.coatDetails.hidden,true);
assert.equal(run('webThickness()'),80);
console.log('PASS');
