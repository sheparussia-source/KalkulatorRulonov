'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadCalculator } = require('./support/calculator.cjs');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('external page actions bind click, change and input exactly once', () => {
    const html = read('index.html');
    assert.doesNotMatch(html, /\son(?:click|input|change)=|<script\s*>/i);
    const ids = new Set([...html.matchAll(/data-sx-action="(\d+)"/g)].map(match=>match[1]));
    const handlers = {};
    let selected;
    const document = {querySelector(selector) {
        const id = selector.match(/"(\d+)"/)[1];
        return ids.has(id) && { addEventListener(event, callback) {
            assert.equal(handlers[id], undefined);
            handlers[id] = {event, callback};
        }};
    }};
    vm.runInNewContext(read('js/page-actions.js'), {document, selectPallet: value=>{ selected=value; }});
    assert.equal(Object.keys(handlers).length, 90);
    for (const [event, n] of [['click',81], ['change',5], ['input',4]]) {
        assert.equal(Object.values(handlers).filter(x=>x.event===event).length,n);
    }
    handlers['42'].callback();
    assert.equal(selected, '1200x800');
});

test('generated diameter ticks use click listeners after creation', () => {
    const {calc, element}=loadCalculator();
    const tick=element('diamScaleTicks').children[0];
    let selected;
    calc.setQuickDiam = diameter => { selected=diameter; };
    assert.equal(tick.handlers.click.length,1);
    tick.handlers.click[0]();
    assert.equal(selected, Number(tick.dataset.tickValue));
});
