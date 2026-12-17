/* Сравнение упаковки партии. Считает расход из уже готовой партии
   и стоимость по общему прайсу. Геометрию паллеты не меняет. */
const SAVED_CALCS_KEY = 'rollcalc_saved_calcs_v1';
const PACK_PRICES_KEY = 'rollcalc_pack_prices_v1';

let savedCalcs = [];

function rollsForBatch(calc) {
    const targetVal = Math.max(0, state.batchOrderValue);
    const unit = state.batchOrderUnit;
    if (!(calc.netWeightKg > 0 && calc.lengthMeters > 0 && calc.areaSqM > 0)) return 0;
    if (unit === 'kg') return orderRollCount(targetVal, calc.netWeightKg);
    if (unit === 'rolls') return targetVal > 0 ? Math.ceil(targetVal) : 0;
    if (unit === 'm') return orderRollCount(targetVal, calc.lengthMeters);
    if (unit === 'sqm') return orderRollCount(targetVal, calc.areaSqM);
    if (unit === 'impr') return orderRollCount(targetVal, calc.impPerRoll.wholeCount);
    return 0;
}

function loadSavedCalcs() {
    try {
        const raw = localStorage.getItem(SAVED_CALCS_KEY);
        if (!raw) {
            savedCalcs = [];
            return;
        }
        const list = JSON.parse(raw);
        if (!Array.isArray(list)) {
            savedCalcs = [];
            try { localStorage.removeItem(SAVED_CALCS_KEY); } catch (_) {}
            return;
        }
        savedCalcs = list.filter(isSavedCalc);
    } catch (e) {
        savedCalcs = [];
        try { localStorage.removeItem(SAVED_CALCS_KEY); } catch (_) {}
    }
}

function persistSavedCalcs() {
    try {
        localStorage.setItem(SAVED_CALCS_KEY, JSON.stringify(savedCalcs));
    } catch (e) {
        console.warn('Не удалось сохранить расчёты', e);
    }
}

function isSavedCalc(row) {
    return row && typeof row.id === 'string' && Array.isArray(row.params) && Number.isFinite(Number(row.rolls));
}

function priceOr(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function loadPackPrices() {
    const base = { pallet: 120, sheet: 3, stretch: 10, core: 1.1 };
    try {
        const raw = localStorage.getItem(PACK_PRICES_KEY);
        if (!raw) {
            state.packPrices = base;
            return;
        }
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            state.packPrices = base;
            try { localStorage.removeItem(PACK_PRICES_KEY); } catch (_) {}
            return;
        }
        state.packPrices = {
            pallet: priceOr(parsed.pallet, base.pallet),
            sheet: priceOr(parsed.sheet, base.sheet),
            stretch: priceOr(parsed.stretch, base.stretch),
            core: priceOr(parsed.core, base.core)
        };
    } catch (e) {
        state.packPrices = base;
        try { localStorage.removeItem(PACK_PRICES_KEY); } catch (_) {}
    }
}

function persistPackPrices() {
    try {
        localStorage.setItem(PACK_PRICES_KEY, JSON.stringify(state.packPrices));
    } catch (e) {
        console.warn('Не удалось сохранить прайс', e);
    }
}

const NO_VALID_TIERS = 'Нет допустимых ярусов при текущих ограничениях.';

function computeBatch(calc, maxAllowedTiers = computeMaxAllowedTiers(calc)) {
    const totalRollsNeeded = rollsForBatch(calc);
    const canPack = maxAllowedTiers > 0 && calc.effectiveTiers <= maxAllowedTiers && calc.totalRollsOnPallet > 0;
    const reason = canPack ? '' : calc.geometry.error || (maxAllowedTiers === 0 ? NO_VALID_TIERS
        : `Выбранное число ярусов превышает допустимое (${maxAllowedTiers}).`);
    const rollsPerPallet = canPack ? calc.totalRollsOnPallet : 0;
    const totalPallets = canPack ? Math.ceil(totalRollsNeeded / rollsPerPallet) : 0;
    const fullPallets = canPack ? Math.floor(totalRollsNeeded / rollsPerPallet) : 0;
    const remainderRolls = canPack ? totalRollsNeeded % rollsPerPallet : 0;

    const actualNetKg = totalRollsNeeded * calc.netWeightKg;
    const actualLengthM = totalRollsNeeded * calc.lengthMeters;
    const actualImpressionsWhole = totalRollsNeeded * calc.impPerRoll.wholeCount;

    const lastPalletRolls = remainderRolls || (totalPallets > 0 ? rollsPerPallet : 0);
    let lastPalletTiers = 0;
    let lastPalletSheets = 0;
    let lastPalletHeightMm = 0;

    if (lastPalletRolls > 0) {
        let low = 1;
        let high = calc.effectiveTiers;
        const structure = t => calculatePalletStructureForTiers(t, calc.rawD, calc.B, state.rollGap, calc.geometry);
        while (low < high) {
            const middle = Math.floor((low + high) / 2);
            if (structure(middle).totalRollsOnPallet >= lastPalletRolls) high = middle;
            else low = middle + 1;
        }
        const st = structure(low);
        lastPalletTiers = low;
        lastPalletSheets = st.sheetsPerPallet;
        lastPalletHeightMm = st.totalHeightMm;
    }

    const lastPalletGrossKg = palletGrossKg(lastPalletRolls, calc.grossWeightKg, lastPalletSheets);

    const totalSheetsAllPallets = state.useInterlayer
        ? (fullPallets * calc.sheetsPerPallet + (remainderRolls > 0 ? lastPalletSheets : 0))
        : 0;
    const totalWrapAllPallets = totalPallets * state.stretchWrapWeightKg;
    const totalBatchGrossKg = (canPack ? totalRollsNeeded * calc.grossWeightKg : 0)
        + totalPallets * state.palletWoodWeight
        + totalSheetsAllPallets * state.interlayerWeightKg
        + totalWrapAllPallets;

    return {
        canPack,
        reason,
        totalRollsNeeded,
        rollsPerPallet,
        totalPallets,
        fullPallets,
        remainderRolls,
        actualNetKg,
        actualLengthM,
        actualImpressionsWhole,
        lastPalletRolls,
        lastPalletTiers,
        lastPalletSheets,
        lastPalletHeightMm,
        lastPalletGrossKg,
        totalSheetsAllPallets,
        totalWrapAllPallets,
        totalBatchGrossKg
    };
}

function formatPackCount(n) {
    return Math.round(Number(n) || 0).toLocaleString('ru-RU');
}

function formatMeasure(n) {
    const rounded = Math.round(Number(n) * 10) / 10;
    if (!Number.isFinite(rounded)) return '0';
    if (Math.abs(rounded - Math.round(rounded)) < 1e-9) return Math.round(rounded).toLocaleString('ru-RU');
    return rounded.toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function orderLabel() {
    const text = Math.max(0, state.batchOrderValue).toLocaleString('ru-RU');
    if (state.batchOrderUnit === 'rolls') return 'заказ ' + text + ' рул.';
    if (state.batchOrderUnit === 'm') return 'заказ ' + text + ' пог. м';
    if (state.batchOrderUnit === 'sqm') return 'заказ ' + text + ' м²';
    if (state.batchOrderUnit === 'impr') return 'заказ ' + text + ' отт.';
    return 'заказ ' + text + ' кг нетто';
}

function parameterLines(calc) {
    const pallet = PALLET_DIMENSIONS[state.palletType];
    const size = pallet ? pallet.w + '×' + pallet.h : '';
    let orient = 'на торец';
    if (state.orientation === 'horizontal') {
        orient = state.horizStackType === 'pyramid' ? 'горизонтально, пирамида' : 'горизонтально';
    }
    const packNote = state.useInterlayer ? 'с прокладками' : 'без прокладок';
    const scheme = state.schemes.find(s => s.id === state.activeSchemeId);
    const schemeLine = (state.orientation === 'vertical' && scheme) ? scheme.title : 'Горизонтальная укладка';
    const coats = typeof activeCoats === 'function' ? activeCoats() : [];
    const coatingLine = coats.length
        ? coatingStructureLabel() + ': ' + coatingCompositionText()
            + (state.weighCoats ? ' · +' + coatNumber(dryCoatMass()) + ' г/м²' : ' · без массы покрытий')
        : '';
    return [
        'Ø ' + formatMeasure(calc.D) + ' мм · ' + formatMeasure(state.rollWidth) + ' мм · ' + formatMeasure(calc.h_um) + ' мкм',
        ...(coatingLine ? [coatingLine] : []),
        size + ' · ' + orient + ' · ' + calc.effectiveTiers + ' яр. · ' + packNote,
        schemeLine,
        orderLabel() + ' · выс. ' + Math.round(calc.totalHeightMm).toLocaleString('ru-RU') + ' мм',
        ...palletGeometryMessages(calc.geometry)
    ];
}

function comparisonCounts(batch) {
    return {
        canPack: batch.canPack,
        reason: batch.reason,
        rolls: batch.totalRollsNeeded,
        pallets: batch.totalPallets,
        grossKg: Math.round(batch.totalBatchGrossKg || 0),
        cores: batch.canPack ? batch.totalRollsNeeded : 0,
        sheets: batch.totalSheetsAllPallets,
        stretch: batch.totalPallets,
        netKg: batch.actualNetKg
    };
}

function comparisonCost(counts) {
    const prices = state.packPrices || { pallet: 120, sheet: 3, stretch: 10, core: 1.1 };
    const rub = counts.cores * prices.core
        + counts.sheets * prices.sheet
        + counts.stretch * prices.stretch
        + counts.pallets * prices.pallet;
    return {
        rub,
        perKg: counts.netKg > 0 ? rub / counts.netKg : 0
    };
}

function formatRub(rub) {
    return Math.round(rub).toLocaleString('ru-RU') + ' ₽';
}

function formatPerKg(perKg) {
    return (Number(perKg) || 0).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₽/кг';
}

function partyLines(counts) {
    if (counts.canPack === false) return [formatPackCount(counts.rolls) + ' рул.', counts.reason];
    return [
        formatPackCount(counts.rolls) + ' рул.',
        formatPackCount(counts.pallets) + ' палл.',
        formatPackCount(counts.grossKg) + ' кг брутто'
    ];
}

function packCountLines(counts) {
    if (counts.canPack === false) return ['—'];
    return [
        formatPackCount(counts.cores) + ' шпуль',
        formatPackCount(counts.sheets) + ' прокладка',
        formatPackCount(counts.stretch) + ' стрейч',
        formatPackCount(counts.pallets) + ' поддонов'
    ];
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[ch]));
}

function linesHtml(lines) {
    return lines.map(line => '<div>' + escapeHtml(line) + '</div>').join('');
}

function liveComparisonRow(calc, batch) {
    const counts = comparisonCounts(batch);
    return {
        live: true,
        title: 'Сейчас на экране',
        note: 'меняется вместе с полями',
        params: parameterLines(calc),
        counts
    };
}

function savedComparisonRow(row) {
    return {
        live: false,
        id: row.id,
        title: row.comment || 'Без комментария',
        note: '',
        params: row.params,
        counts: {
            rolls: Number(row.rolls) || 0,
            pallets: Number(row.pallets) || 0,
            grossKg: Math.round(Number(row.grossKg) || 0),
            cores: Number(row.cores) || 0,
            sheets: Number(row.sheets) || 0,
            stretch: Number(row.stretch) || 0,
            netKg: Number(row.netKg) || 0
        }
    };
}

function comparisonRows(calc, batch) {
    const rows = [liveComparisonRow(calc, batch)];
    savedCalcs.forEach(row => rows.push(savedComparisonRow(row)));
    return rows;
}

function syncPriceInput(id, value) {
    const el = document.getElementById(id);
    if (!el || document.activeElement === el) return;
    const shown = Math.abs(value - Math.round(value)) < 1e-9
        ? String(Math.round(value))
        : String(Math.round(value * 100) / 100);
    el.value = shown;
}

function renderComparison(calc, batch) {
    const body = document.getElementById('compareTableBody');
    if (!body) return;
    if (!batch) batch = computeBatch(calc);
    const prices = state.packPrices || { pallet: 120, sheet: 3, stretch: 10, core: 1.1 };
    syncPriceInput('pricePallet', prices.pallet);
    syncPriceInput('priceSheet', prices.sheet);
    syncPriceInput('priceStretch', prices.stretch);
    syncPriceInput('priceCore', prices.core);

    const hint = document.getElementById('compareEmptyHint');
    if (hint) hint.hidden = savedCalcs.length > 0;

    body.innerHTML = comparisonRows(calc, batch).map(row => {
        const cost = comparisonCost(row.counts);
        const badge = row.live
            ? '<span class="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">текущий</span>'
            : '<button type="button" class="text-slate-400 hover:text-rose-600 text-base leading-none px-1" data-delete-calc="' + escapeHtml(row.id) + '" title="Удалить">×</button>';
        const note = row.note ? '<div class="text-[11px] text-slate-400 font-normal">' + escapeHtml(row.note) + '</div>' : '';
        return '<tr>'
            + '<td class="align-top py-3 pr-3"><div class="font-semibold text-slate-800">' + escapeHtml(row.title) + '</div>' + note + '</td>'
            + '<td class="align-top py-3 pr-3 text-xs text-slate-600 leading-5">' + linesHtml(row.params) + '</td>'
            + '<td class="align-top py-3 pr-3 text-xs text-slate-700 leading-5">' + linesHtml(partyLines(row.counts)) + '</td>'
            + '<td class="align-top py-3 pr-3 text-xs text-slate-700 leading-5">' + linesHtml(packCountLines(row.counts)) + '</td>'
            + '<td class="align-top py-3 pr-3">' + (row.counts.canPack === false ? '—'
                : '<div class="font-semibold text-slate-900">' + escapeHtml(formatRub(cost.rub)) + '</div><div class="text-xs text-slate-500">' + escapeHtml(formatPerKg(cost.perKg)) + '</div>') + '</td>'
            + '<td class="align-top py-3 text-right">' + badge + '</td>'
            + '</tr>';
    }).join('');
}

function comparisonPrintHtml(calc, batch = computeBatch(calc)) {
    const prices = state.packPrices || { pallet: 120, sheet: 3, stretch: 10, core: 1.1 };
    const priceLine = 'Поддон ' + formatMeasure(prices.pallet) + ' ₽/шт · прокладка ' + formatMeasure(prices.sheet)
        + ' ₽/лист · стрейч и уголки ' + formatMeasure(prices.stretch) + ' ₽/палл. · шпуля ' + formatMeasure(prices.core) + ' ₽/шт';
    const rows = comparisonRows(calc, batch).map(row => {
        const cost = comparisonCost(row.counts);
        const title = row.live ? 'Сейчас на экране' : row.title;
        return '<tr>'
            + '<td>' + escapeHtml(title) + '</td>'
            + '<td>' + linesHtml(row.params) + '</td>'
            + '<td>' + linesHtml(partyLines(row.counts)) + '</td>'
            + '<td>' + linesHtml(packCountLines(row.counts)) + '</td>'
            + '<td>' + (row.counts.canPack === false ? '—'
                : escapeHtml(formatRub(cost.rub)) + '<br>' + escapeHtml(formatPerKg(cost.perKg))) + '</td>'
            + '</tr>';
    }).join('');
    return '<p class="print-price-line">' + escapeHtml(priceLine) + '</p>'
        + '<table class="print-compare"><thead><tr>'
        + '<th>Вариант</th><th>Параметры</th><th>Партия</th><th>Упаковка, шт</th><th>Стоимость</th>'
        + '</tr></thead><tbody>' + rows + '</tbody></table>';
}

function saveCurrentCalc() {
    const commentEl = document.getElementById('inputCompareComment');
    const calc = calculateAll();
    const batch = computeBatch(calc);
    if (!batch.canPack) return;
    const counts = comparisonCounts(batch);
    savedCalcs.push({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        comment: commentEl ? commentEl.value.trim() : '',
        params: parameterLines(calc),
        rolls: counts.rolls,
        pallets: counts.pallets,
        grossKg: counts.grossKg,
        cores: counts.cores,
        sheets: counts.sheets,
        stretch: counts.stretch,
        netKg: counts.netKg
    });
    persistSavedCalcs();
    if (commentEl) commentEl.value = '';
    updateUI();
}

function deleteSavedCalc(id) {
    savedCalcs = savedCalcs.filter(row => row.id !== id);
    persistSavedCalcs();
    updateUI();
}
