'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function makeStorage(initial = {}) {
    const data = new Map(Object.entries(initial));
    const removed = [];
    return {
        data,
        removed,
        getItem(k) { return data.has(k) ? data.get(k) : null; },
        setItem(k, v) { data.set(k, String(v)); },
        removeItem(k) { removed.push(k); data.delete(k); }
    };
}

function makeFakeElement(tag = 'div', id = '') {
    const attrs = new Map();
    const children = [];
    return {
        tagName: tag.toUpperCase(),
        id,
        className: '',
        textContent: '',
        value: '',
        hidden: false,
        checked: false,
        clientWidth: 420,
        clientHeight: 260,
        style: {},
        classList: {
            add() {},
            remove() {},
            toggle() {},
            contains() { return false; }
        },
        children,
        get childElementCount() { return children.length; },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        addEventListener() {},
        append(...nodes) {
            for (const n of nodes) {
                if (n && n._isFragment) children.push(...n.children);
                else if (n) children.push(n);
            }
        },
        appendChild(n) {
            if (n && n._isFragment) children.push(...n.children);
            else if (n) children.push(n);
            return n;
        },
        replaceChildren(...nodes) {
            children.length = 0;
            this.append(...nodes);
        },
        querySelectorAll() { return []; },
        querySelector() { return null; }
    };
}

function loadAppContext(initialStorage = {}) {
    const localStorage = makeStorage(initialStorage);
    const elements = new Map();
    const getEl = (id) => {
        if (!elements.has(id)) elements.set(id, makeFakeElement('div', id));
        return elements.get(id);
    };
    const document = {
        getElementById: getEl,
        querySelector: () => null,
        querySelectorAll: () => [],
        createElement: (tag) => makeFakeElement(tag),
        createElementNS: (_ns, tag) => makeFakeElement(tag),
        createDocumentFragment: () => {
            const frag = makeFakeElement('fragment');
            frag._isFragment = true;
            return frag;
        },
        documentElement: { getAttribute: () => 'light' }
    };
    const sandbox = {
        console,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Date,
        JSON,
        Set,
        Map,
        RegExp,
        Error,
        isNaN,
        isFinite,
        parseFloat,
        parseInt,
        localStorage,
        document,
        window: { innerWidth: 1440, innerHeight: 900, addEventListener() {}, removeEventListener() {} },
        requestAnimationFrame: null
    };
    sandbox.window.document = document;
    sandbox.window.localStorage = localStorage;
    vm.createContext(sandbox);
    for (const file of ['js/formulas.js', 'js/pallet.js', 'js/packing.js', 'js/print.js', 'js/ui.js']) {
        const code = fs.readFileSync(path.join(ROOT, file), 'utf8');
        vm.runInContext(code, sandbox, { filename: file });
    }
    const run = (expr) => vm.runInContext(expr, sandbox);
    return { sandbox, localStorage, elements, run };
}

test('CALC-01-R1: 3D geometry key invalidates when custom scheme roll coordinates move (same roll count)', () => {
    const { sandbox, run } = loadAppContext();
    const state = run('state');
    const customScheme = {
        id: 'custom_drag_1',
        title: 'Своя схема',
        pallet: '1200x800',
        maxDiam: 300,
        shifted: false,
        isStandard: false,
        isCustom: true,
        points: [
            { nx: 0.25, ny: 0.5 },
            { nx: 0.75, ny: 0.5 }
        ]
    };
    state.schemes.push(customScheme);
    state.activeSchemeId = customScheme.id;
    state.orientation = 'vertical';
    state.palletType = '1200x800';
    state.rollDiam = 250;

    let sideDrawCalls = 0;
    sandbox.__incSide = () => { sideDrawCalls++; };
    run('drawTopViewCanvas = () => {}; drawSideViewCanvas = () => { __incSide(); }; fillPrintCard = () => {}; threeCtx.initialized = true;');

    sandbox.__c1 = run('calculateAll()');
    run('scheduleHeavyVisuals(__c1)');
    assert.equal(sideDrawCalls, 1, 'initial 3D render runs once');

    // Non-geometric change (batch order) MUST keep 3D cached (perf optimization preserved)
    state.batchOrderValue = 9999;
    sandbox.__c2 = run('calculateAll()');
    run('scheduleHeavyVisuals(__c2)');
    assert.equal(sideDrawCalls, 1, 'non-geometric change skips redundant 3D rebuild');

    // Moving a custom roll (same points.length = 2) MUST invalidate 3D and redraw
    customScheme.points[0].nx = 0.35;
    sandbox.__c3 = run('calculateAll()');
    run('scheduleHeavyVisuals(__c3)');
    assert.equal(sideDrawCalls, 2, 'moving custom roll triggers 3D rebuild');

    // Resizing 3D container MUST also invalidate 3D key
    sandbox.document.getElementById('container3DView').clientWidth = 640;
    run('scheduleHeavyVisuals(__c3)');
    assert.equal(sideDrawCalls, 3, 'resizing 3D container triggers 3D rebuild');
});

test('CALC-01-R2: scheme card SVG signature invalidates when custom roll moves or scheme metadata changes', () => {
    const { sandbox, run } = loadAppContext();
    const state = run('state');
    const customScheme = {
        id: 'custom_card_1',
        title: 'Своя 1',
        pallet: '1200x800',
        maxDiam: 300,
        shifted: false,
        isStandard: false,
        isCustom: true,
        points: [
            { nx: 0.25, ny: 0.5 },
            { nx: 0.75, ny: 0.5 }
        ]
    };
    state.schemes.push(customScheme);
    state.schemeFilter = 'custom';

    let svgCalls = 0;
    sandbox.__incSvg = () => { svgCalls++; };
    run('const __origSvg = generateSchemeCardSVG; generateSchemeCardSVG = (s) => { __incSvg(); return __origSvg(s); };');

    run('renderSchemeCards()');
    assert.equal(svgCalls, 1, 'initial render generates SVG once');

    // Unrelated update must skip re-render
    run('renderSchemeCards()');
    assert.equal(svgCalls, 1, 'unchanged state reuses cached cards');

    // Moving a roll in the custom scheme must trigger re-render
    customScheme.points[1].ny = 0.62;
    run('renderSchemeCards()');
    assert.equal(svgCalls, 2, 'custom roll move invalidates scheme card signature');

    // Updating shifted flag must trigger re-render
    customScheme.shifted = true;
    run('renderSchemeCards()');
    assert.equal(svgCalls, 3, 'custom scheme shifted flag change invalidates signature');
});

test('localStorage recovery preserves valid user data and auto-cleans only corrupt records', () => {
    const validCalc = [{ id: 'c1', name: 'Заказ #1', params: ['Ø235', '500 мм'], rolls: 36 }];
    const validPrices = { pallet: 450, sheet: 85, stretch: 320, core: 2.5 };
    const validCustom = [{
        id: 'custom_1001',
        title: 'Сохранённая',
        pallet: '1200x800',
        maxDiam: 320,
        shifted: false,
        points: [{ nx: 0.3, ny: 0.5 }, { nx: 0.7, ny: 0.5 }]
    }];

    // Case 1: All valid records must be preserved intact
    const ctxValid = loadAppContext({
        rollcalc_saved_calcs_v1: JSON.stringify(validCalc),
        rollcalc_pack_prices_v1: JSON.stringify(validPrices),
        rollcalc_custom_schemes_v1: JSON.stringify(validCustom)
    });
    ctxValid.run('loadSavedCalcs(); loadPackPrices(); initSchemes();');
    assert.equal(ctxValid.run('savedCalcs.length'), 1);
    assert.equal(ctxValid.run('savedCalcs[0].name'), 'Заказ #1');
    assert.equal(ctxValid.run('state.packPrices.pallet'), 450);
    assert.equal(ctxValid.run('state.schemes.filter(s => s.isCustom).length'), 1);
    assert.equal(ctxValid.localStorage.removed.length, 0, 'valid localStorage keys must never be removed');

    // Case 2: Corrupt JSON / wrong top-level type must be auto-cleaned without throwing
    const ctxCorrupt = loadAppContext({
        rollcalc_saved_calcs_v1: '{broken-json',
        rollcalc_pack_prices_v1: '[1,2,3]',
        rollcalc_custom_schemes_v1: '{"not":"array"}'
    });
    ctxCorrupt.run('loadSavedCalcs(); loadPackPrices(); initSchemes();');
    assert.equal(ctxCorrupt.run('savedCalcs.length'), 0);
    assert.equal(ctxCorrupt.run('state.packPrices.pallet'), 120);
    assert.equal(ctxCorrupt.run('state.schemes.filter(s => s.isCustom).length'), 0);
    assert.equal(ctxCorrupt.localStorage.removed.includes('rollcalc_saved_calcs_v1'), true);
    assert.equal(ctxCorrupt.localStorage.removed.includes('rollcalc_pack_prices_v1'), true);
    assert.equal(ctxCorrupt.localStorage.removed.includes('rollcalc_custom_schemes_v1'), true);
});
