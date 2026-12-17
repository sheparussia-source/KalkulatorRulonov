'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const THREE = require('../lib/three.min.js');
const {loadCalculator} = require('./support/calculator.cjs');

test('3D presets keep pallet, sheets and rolls inside the viewport', () => {
    const {calc, state, element} = loadCalculator();
    calc.THREE = THREE;
    const ctx = vm.runInContext('threeCtx', calc);
    Object.assign(ctx, {
        initialized: true,
        renderer: {setSize() {}, render() {}},
        camera: new THREE.PerspectiveCamera(38, 1, 10, 15000),
        palletGroup: new THREE.Group()
    });
    for (const [orientation, width] of [['vertical',500],['vertical',1200],['horizontal',800]]) {
        Object.assign(state, {orientation,rollWidth:width,tiers:3});
        for (const w of [285,370,500]) {
            Object.assign(element('container3DView'), {clientWidth:w,clientHeight:240});
            calc.drawSide(calc.calculateAll());
            assert.ok(ctx.bounds.max.y > 150);
            for (const preset of ['iso','front','side','top']) {
                ctx.zoomFactor = 0.4;
                calc.set3DCameraPreset(preset);
                assert.equal(ctx.zoomFactor, 1);
                ctx.camera.updateMatrixWorld();
                ctx.palletGroup.traverse(mesh => {
                    if (!mesh.geometry) return;
                    const matrix = new THREE.Matrix4();
                    const point = new THREE.Vector3();
                    const positions = mesh.geometry.attributes.position;
                    for (let i=0; i<(mesh.isInstancedMesh ? mesh.count : 1); i++) {
                        if (mesh.isInstancedMesh) mesh.getMatrixAt(i,matrix);
                        for (let j=0; j<positions.count; j++) {
                            point.fromBufferAttribute(positions,j).applyMatrix4(matrix)
                                .applyMatrix4(mesh.matrixWorld).project(ctx.camera);
                            assert.ok(Math.abs(point.x)<=0.901 && Math.abs(point.y)<=0.651 && Math.abs(point.z)<1);
                        }
                    }
                });
            }
        }
    }
});
