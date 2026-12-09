'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadCalculator } = require('./support/calculator.cjs');

const key = 'rollcalc_custom_schemes_v1';
const scheme = {
    id: 'custom_123', title: 'Проба < > " &', pallet: '1200x800',
    maxDiam: 400, shifted: true, points: [{ nx: 0.5, ny: 0.5 }]
};

test('corrupt local storage and invalid rows leave the preloaded schemes usable', () => {
    const { calc, state, ui } = loadCalculator();
    const initial = state.schemes.length;
    for (const raw of ['{', '{}', 'null']) {
        ui.localStorage.setItem(key, raw);
        calc.initSchemes();
        assert.equal(state.schemes.length, initial);
    }
    const rows = [null, { ...scheme, id: 'std_3' }, { ...scheme, points: [null] },
        { ...scheme, pallet: 'unknown-pallet' }, { ...scheme, pallet: ['1200x800'] },
        { ...scheme, pallet: { toString: null } }, { ...scheme, maxDiam: '400' }, scheme, scheme];
    ui.localStorage.setItem(key, JSON.stringify(rows));
    calc.initSchemes();
    assert.equal(state.schemes.length, initial + 1);
    assert.equal(state.schemes.at(-1).title, scheme.title);
    assert.equal(state.schemes.at(-1).rollsCount, 1);
    assert.equal(state.schemes.at(-1).isCustom, true);
    assert.equal(state.schemes.at(-1).isStandard, false);
});

test('cards and SVG are built with DOM nodes and event listeners', () => {
    const { calc, state, document, ui } = loadCalculator();
    ui.localStorage.setItem(key, JSON.stringify([scheme]));
    calc.initSchemes();
    state.schemes = [state.schemes.at(-1)];
    let selected;
    let removed;
    calc.manualSelectScheme = id => { selected = id; };
    calc.deleteCustomScheme = (event, id) => { event.stopPropagation(); removed = id; };

    function node(tag) {
        return {
            tag, children: [], events: {},
            append(...items) { this.children.push(...items); },
            replaceChildren(...items) { this.children = items; },
            setAttribute(name) { assert.doesNotMatch(name, /^on/i); },
            addEventListener(name, fn) { this.events[name] = fn; },
            set innerHTML(_) { assert.fail('Card writes HTML'); }
        };
    }
    const grid = node('grid');
    const lookup = document.getElementById;
    document.getElementById = id => id === 'schemesGridContainer' ? grid : lookup(id);
    document.createElement = node;
    document.createElementNS = (_, tag) => node(tag);
    document.createDocumentFragment = () => node('fragment');
    calc.drawSchemeCards();

    const [card] = grid.children[0].children;
    const [remove, , preview] = card.children;
    assert.equal(preview.children[0].tag, 'svg');
    card.events.click();
    remove.events.click({ stopPropagation() {} });
    assert.equal(selected, scheme.id);
    assert.equal(removed, scheme.id);
});
