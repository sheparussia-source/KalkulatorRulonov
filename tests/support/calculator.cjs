'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadCalculator(root = path.join(__dirname, '../..')) {
    const nodes = new Map();
    const ready = [];
    const storage = new Map();
    function element(id) {
        if (!nodes.has(id)) {
            const attributes = new Map();
            const classes = new Set(id === 'overhangWarningBanner' ? ['hidden'] : []);
            let text = '';
            nodes.set(id, {
                value: '', dataset: {}, style: {}, handlers: {}, children: [],
                append(...items) { this.children.push(...items); },
                replaceChildren(...items) { this.children = items; },
                get textContent() { return text; },
                set textContent(value) { text = String(value); },
                addEventListener(event, handler) { (this.handlers[event] ??= []).push(handler); },
                setAttribute(name, value) { attributes.set(name, value); },
                getAttribute(name) { return attributes.get(name) ?? null; },
                querySelector: () => null,
                querySelectorAll: () => [],
                classList: {
                    add: name => classes.add(name),
                    remove: name => classes.delete(name),
                    contains: name => classes.has(name),
                    toggle(name, value) {
                        if (value) classes.add(name);
                        else classes.delete(name);
                    }
                }
            });
        }
        return nodes.get(id);
    }
    const localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
    const window = { localStorage, addEventListener(event, fn) { if (event === 'DOMContentLoaded') ready.push(fn); } };
    const document = {
        getElementById: element, createElement: () => element(Symbol()),
        querySelector: () => null, querySelectorAll: () => [],
        addEventListener() {}, activeElement: null, documentElement: element('html'), readyState: 'loading'
    };
    const context = vm.createContext({
        console, window, document, localStorage,
        MutationObserver: class { observe() {} },
        setTimeout() {}, clearTimeout() {}
    });
    function load(name) {
        vm.runInContext(fs.readFileSync(path.join(root, 'js', name + '.js'), 'utf8'), context, { filename: name + '.js' });
    }
    for (const name of ['formulas', 'pallet', 'packing', 'print', 'ui']) load(name);
    vm.runInContext(`
        this.state = state;
        this.pallets = PALLET_DIMENSIONS;
        this.drawTop = drawTopViewCanvas;
        this.drawSide = drawSideViewCanvas;
        this.drawSchemeCards = renderSchemeCards;
        drawTopViewCanvas = () => {};
        drawSideViewCanvas = () => {};
        renderSchemeCards = () => {};
    `, context);
    ready[0]();
    return {
        calc: context, element, state: context.state, ui: window, document,
        loadSummary() {
            document.readyState = 'complete';
            load('shepax-ui');
            return window.SHEPAX_ROLLS_UI;
        },
        captureViews(roll) {
            const outlines = [];
            const meshes = [];
            let dashed = false;
            const canvas = new Proxy({
                setLineDash(pattern) { dashed = pattern.length > 0; },
                strokeRect(...rect) { if (dashed) outlines.push(rect); }
            }, { get: (target, key) => target[key] || (() => {}) });
            Object.assign(element('canvasTopView'), {
                parentElement: { clientWidth: 480, clientHeight: 320 },
                getContext: () => canvas
            });
            class Dummy {}
            class Mesh {
                position = { set() {}, copy() {} };
            }
            context.THREE = {
                MeshLambertMaterial: Dummy, LineBasicMaterial: Dummy, BoxGeometry: Dummy,
                EdgesGeometry: Dummy, Mesh, LineSegments: Mesh
            };
            context.captureMesh = (x, y, z, tier) => meshes.push({ x, y, z, tier });
            vm.runInContext(`
                threeCtx.initialized = true;
                threeCtx.camera = { updateProjectionMatrix() {} };
                threeCtx.renderer = { setSize() {} };
                threeCtx.palletGroup = { children: [], add() {} };
                update3DCameraPosition = () => {};
                render3DScene = () => {};
                create3DRollMesh = (_, __, ___, ____, tier) => ({
                    rotation: {},
                    position: { set: (x, y, z) => captureMesh(x, y, z, tier) }
                });
            `, context);
            context.drawTop(roll);
            context.drawSide(roll);
            return { outlines, meshes };
        },
        field(id, value, event = 'change') {
            const node = element(id);
            node.value = String(value);
            for (const handler of node.handlers[event] || []) handler({ target: node });
        }
    };
}

module.exports = { loadCalculator };
