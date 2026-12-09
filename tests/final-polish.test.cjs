'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {loadCalculator} = require('./support/calculator.cjs');

test('dense links produce one stroke and keep every pair, including coincident points', () => {
    const {calc} = loadCalculator();
    const points = Array.from({length:128}, (_,i)=>({x:i%8,y:i%8}));
    const {collisions} = calc.inspectPointCollisions(points,80);
    const calls = [];
    const ctx = {
        save(){}, restore(){}, setLineDash(){}, beginPath(){calls.push('begin');},
        moveTo(x,y){calls.push([x,y]);}, lineTo(x,y){calls.push([x,y]);},
        stroke(){calls.push('stroke');}
    };
    calc.strokeCollisionLinks(ctx,points,collisions,4,5,2,'#fecdd3',1.5);
    assert.equal(collisions.length,8128);
    assert.equal(calls.filter(x=>x==='stroke').length,1);
    assert.equal(calls.length,2*collisions.length+2);
    for(const [index,{i,j}] of collisions.entries()){
        assert.deepEqual(calls[index*2+1],[4+points[i].x*2,5+points[i].y*2]);
        assert.deepEqual(calls[index*2+2],[4+points[j].x*2,5+points[j].y*2]);
    }
});

test('touch moves coalesce into one canvas redraw and final touch flushes latest position', () => {
    const {calc,element,ui}=loadCalculator();
    const canvas=element('canvasModalEditor');
    canvas.width=1256;canvas.height=856;
    canvas.getBoundingClientRect=()=>({left:0,top:0,width:1256,height:856});
    element('modalPalletType').value='1200x800';
    const frames=new Map();
    let next=0,draws=0;
    ui.requestAnimationFrame=fn=>{frames.set(++next,fn);return next;};
    ui.cancelAnimationFrame=id=>frames.delete(id);
    calc.drawModalEditorCanvas=()=>{draws++;};
    calc.syncSelectedRollInputs=()=>{};
    calc.applyModalSnapping=(x,y)=>({x,y});
    vm.runInContext('modalPointsMm=[{x:0,y:0}];draggingPointIdx=0;',calc);
    const move=x=>canvas.handlers.touchmove[0]({touches:[{clientX:x,clientY:100}],preventDefault(){}});
    move(100);move(110);move(120);
    assert.equal(frames.size,1);
    assert.equal(draws,0);
    const [frame,render]=frames.entries().next().value;
    frames.delete(frame);render();
    assert.equal(draws,1);
    move(140);
    canvas.handlers.touchend[0]();
    assert.equal(frames.size,0);
    assert.equal(draws,2);
    assert.equal(vm.runInContext('modalPointsMm[0].x',calc),112);
    assert.equal(vm.runInContext('draggingPointIdx',calc),-1);
});
