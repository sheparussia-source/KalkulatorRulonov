/* Формулы рулона. Площадь, вес, длина и диаметр считаются прежними выражениями.
   Штуки в рулоне: floor(длина мм / шаг мм), ручьи умножают только это число. */
function positiveOr(value, fallback) {
    const n = Number(value);
    return n > 0 ? n : fallback;
}

function nonNegativeOr(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function coatingDefaults() {
    return {
        glueCount: 0,
        hasVarnish: false,
        weighCoats: false,
        coatUm0: 1,
        coatUm1: 1,
        coatUm2: 1,
        coatGsm0: 2,
        coatGsm1: 2,
        coatGsm2: 1.5
    };
}

function activeCoats(s = state) {
    const glue = Math.max(0, Math.min(2, Math.floor(Number(s && s.glueCount) || 0)));
    const varnish = Boolean(s && s.hasVarnish);
    return [0, 1, 2].filter(i => (i === 2 ? varnish : i < glue));
}

function webThickness(s = state) {
    return activeCoats(s).reduce(
        (sum, i) => sum + positiveOr(s['coatUm' + i], 0),
        positiveOr(s && s.thicknessMicrons, 0)
    );
}

function dryCoatMass(s = state) {
    if (!s || !s.weighCoats) return 0;
    return activeCoats(s).reduce((sum, i) => sum + nonNegativeOr(s['coatGsm' + i], 0), 0);
}

function coatNumber(n) {
    const num = Number(n);
    if (!Number.isFinite(num)) return '0';
    return Number(num.toFixed(8)).toString().replace('.', ',');
}

function formatCoatMassKg(kg) {
    const v = Number(kg);
    if (!Number.isFinite(v) || v <= 0) return '0,00';
    if (v < 0.01) return v.toLocaleString('ru-RU', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
    return v.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function coatingStructureLabel(s = state) {
    const glue = Math.max(0, Math.min(2, Math.floor(Number(s && s.glueCount) || 0)));
    const base = glue === 2 ? 'Триплекс' : (glue === 1 ? 'Дуплекс' : 'Моноплёнка');
    return s && s.hasVarnish ? base + ' + лак' : base;
}

function coatingCompositionText(s = state) {
    const coats = activeCoats(s);
    if (!coats.length) return '';
    const parts = coats.map(i => (i === 2 ? 'лак: ' : 'клей ' + (i + 1) + ': ') + coatNumber(s['coatUm' + i]));
    return [coatNumber(positiveOr(s.thicknessMicrons, 0)), ...parts].join(' + ') + ' = ' + coatNumber(webThickness(s)) + ' мкм';
}

function filmLengthMeters(D, dCore, effectiveH) {
    if (!(D > dCore) || !(effectiveH > 0)) return 0;
    return (Math.PI * (D * D - dCore * dCore)) / (4 * effectiveH);
}

function formatRollMeters(meters) {
    const shown = Math.round(Number(meters) * 1000) / 1000;
    if (!Number.isFinite(shown)) return '0,000';
    return shown.toLocaleString('ru-RU', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
}

function orderRollCount(target, perUnit) {
    if (!(target > 0) || !(perUnit > 0)) return 0;
    const n = Math.ceil(target / perUnit - 1e-9);
    return n > 0 ? n : 0;
}

function calculateImpressions(lengthMeters, printStepMm, streams) {
    if (!printStepMm || printStepMm <= 0 || lengthMeters <= 0) {
        return { wholeCount: 0, exactCount: 0 };
    }
    const k = Math.max(1, streams || 1);
    const exactSteps = (lengthMeters * 1000) / printStepMm;
    const wholeSteps = Math.floor(exactSteps + 1e-9);
    return {
        wholeCount: wholeSteps * k,
        exactCount: exactSteps * k
    };
}

function formatRemainderMm(mm) {
    const rounded = Math.round(mm * 10) / 10;
    if (Math.abs(rounded - Math.round(rounded)) < 1e-9) {
        return Math.round(rounded).toLocaleString('ru-RU');
    }
    return rounded.toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function piecesInRoll(lengthMeters, stepMm, streams) {
    if (!stepMm || stepMm <= 0 || !(lengthMeters > 0)) return null;
    const lengthMm = lengthMeters * 1000;
    const perLane = Math.floor(lengthMm / stepMm + 1e-9);
    let remainderMm = lengthMm - perLane * stepMm;
    if (!isFinite(remainderMm) || remainderMm < 0.05) remainderMm = 0;
    const lanes = Math.max(1, streams || 1);
    return { count: perLane * lanes, remainderMm };
}

function piecesLine(lengthMeters, stepMm, streams) {
    const fit = piecesInRoll(lengthMeters, stepMm, streams);
    if (!fit) return '';
    const countText = fit.count.toLocaleString('ru-RU') + ' шт';
    if (fit.remainderMm > 0) {
        return 'В рулоне ' + countText + ', остаток ' + formatRemainderMm(fit.remainderMm) + ' мм';
    }
    return 'В рулоне ' + countText;
}

function piecesFitText(lengthMeters, stepMm, streams) {
    const fit = piecesInRoll(lengthMeters, stepMm, streams);
    if (!fit) return '';
    const countText = fit.count.toLocaleString('ru-RU') + ' шт';
    if (fit.remainderMm > 0) {
        return countText + ', остаток ' + formatRemainderMm(fit.remainderMm) + ' мм';
    }
    return countText;
}
