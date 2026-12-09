'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const vm=require('node:vm');
const {loadCalculator}=require('./support/calculator.cjs');

test('custom editor rejects a 129th point without discarding the active schema', () => {
    const {calc,element}=loadCalculator();
    for (const n of [127,128,129]) assert.equal(vm.runInContext('allowCustomPointCount('+n+')',calc),n<=128);
    vm.runInContext('modalPointsMm = Array.from({length:128}, (_,i)=>({x:i,y:0})); addRollToModalCanvas()',calc);
    assert.equal(vm.runInContext('modalPointsMm.length',calc),128);
    assert.match(element('modalValidationMsg').textContent,/128/);
    const points=Array.from({length:129},(_,i)=>({nx:i/130,ny:0.5}));
    const row={id:'custom_123',title:'Synthetic legacy',subtitle:'',pallet:'1200x800',maxDiam:80,points};
    calc.window.localStorage.setItem('rollcalc_custom_schemes_v1',JSON.stringify([row]));
    calc.initSchemes();
    assert.equal(calc.state.schemes.at(-1).points.length,129);
});

test('axis rejection matches the old pair order, overlap and tangency', () => {
    const {calc}=loadCalculator();
    let seed=21729;
    function random(){ seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32; }
    for(let n=0;n<100;n++){
        const d=10+random()*100;
        const points=[{x:0,y:0},{x:d,y:0},{x:d-0.01,y:0},...Array.from({length:n},()=>({x:random()*160,y:random()*160}))];
        const expected={collisions:[],maxOverlap:0};
        for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
            const dist=Math.hypot(points[i].x-points[j].x,points[i].y-points[j].y);
            if(calc.belowContact(dist,d)){
                expected.collisions.push({i,j});expected.maxOverlap=Math.max(expected.maxOverlap,d-dist);
            }
        }
        assert.equal(JSON.stringify(calc.inspectPointCollisions(points,d)),JSON.stringify(expected));
    }
});
