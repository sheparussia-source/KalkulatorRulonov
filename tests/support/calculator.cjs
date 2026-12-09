'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadCalculator(root = path.join(__dirname, '../..')) {
    const nodes