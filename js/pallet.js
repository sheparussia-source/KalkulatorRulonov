/* Паллета: размеры, схемы укладки, ряды и высота. Эти формулы не менялись. */
/***********************************************************************
 * 1. ПРЕДУСТАНОВЛЕННЫЕ СХЕМЫ УКЛАДКИ (9 ТИПОВЫХ + ДЛЯ 1100/1200)
 ***********************************************************************/
function generatePreloadedSchemes() {
    const s3 = Math.sqrt(3) / 2;

    function buildCenteredNormalized(pointsMm, maxD, palletW = 1200, palletH = 800) {
        if (!pointsMm.length) return [];
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of pointsMm) {
            if (p.x - maxD / 2 < minX) minX = p.x - maxD / 2;
            if (p.x + maxD / 2 > maxX) maxX = p.x + maxD / 2;
            if (p.y - maxD / 2 < minY) minY = p.y - maxD / 2;
            if (p.y + maxD / 2 > maxY) maxY = p.y + maxD / 2;
        }
        const offsetX = (palletW - (maxX - minX)) / 2 - minX;
        const offsetY = (palletH - (maxY - minY)) / 2 - minY;

        return pointsMm.map(p => ({
            nx: (p.x + offsetX) / palletW,
            ny: (p.y + offsetY) / palletH
        }));
    }

    const pts24 = [];
    for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 6; c++) pts24.push({ x: c * 200, y: r * 200 });
    }

    const pts18 = [];
    const d18 = 240;
    for (let r = 0; r < 4; r++) {
        const count = (r % 2 === 0) ? 5 : 4;
        const xStart = (r % 2 === 0) ? 0 : d18 / 2;
        for (let c = 0; c < count; c++) pts18.push({ x: xStart + c * d18, y: r * d18 * s3 });
    }

    const pts11 = [];
    const d11 = 295;
    for (let r = 0; r < 3; r++) {
        const count = (r % 2 === 0) ? 4 : 3;
        const xStart = (r % 2 === 0) ? 0 : d11 / 2;
        for (let c = 0; c < count; c++) pts11.push({ x: xStart + c * d11, y: r * d11 * s3 });
    }

    const pts8 = [];
    const d8 = 310;
    const dx8 = d8 * 0.92;
    for (let c = 0; c < 4; c++) {
        const yShift = (c % 2 === 1) ? (d8 * 0.32) : 0;
        pts8.push({ x: c * dx8, y: yShift });
        pts8.push({ x: c * dx8, y: d8 + yShift });
    }

    const pts7 = [];
    const d7 = 325;
    for (let c = 0; c < 3; c++) {
        pts7.push({ x: c * d7, y: 0 });
        pts7.push({ x: c * d7, y: d7 });
    }
    pts7.push({ x: 2 * d7 + d7 * s3, y: d7 / 2 });

    const pts6 = [];
    for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) pts6.push({ x: c * 400, y: r * 400 });
    }

    const pts4 = [
        { x: 0, y: 0 },
        { x: 430, y: 0 },
        { x: 215, y: 430 * s3 },
        { x: 645, y: 430 * s3 }
    ];

    const pts3 = [
        { x: 0, y: 0 },
        { x: 720, y: 0 },
        { x: 360, y: Math.sqrt(460 * 460 - 360 * 360) }
    ];

    const pts2 = [
        { x: 0, y: 0 },
        { x: 600, y: 0 }
    ];

    const pts1 = [{ x: 0, y: 0 }];

    const pts25_sq = [];
    for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) pts25_sq.push({ x: c * 240, y: r * 240 });
    }
    const pts16_sq = [];
    for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) pts16_sq.push({ x: c * 300, y: r * 300 });
    }
    const pts12_ind = [];
    for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) pts12_ind.push({ x: c * 300, y: r * 360 });
    }
    const pts9_sq = [];
    for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) pts9_sq.push({ x: c * 400, y: r * 400 });
    }
    const pts6_ind = [];
    for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) pts6_ind.push({ x: c * 400, y: r * 550 });
    }
    const pts4_sq = [
        { x: 0, y: 0 },
        { x: 550, y: 0 },
        { x: 0, y: 550 },
        { x: 550, y: 550 }
    ];

    return [
        { id: 'std_24', title: 'Диаметр рулона до 200 мм', subtitle: '24 рулона без смещения', maxDiam: 200, rollsCount: 24, shifted: false, pallet: '1200x800', isStandard: true, points: buildCenteredNormalized(pts24, 200, 1200, 800) },
        { id: 'std_18', title: 'Диаметр рулона до 240 мм', subtitle: '18 рулонов со смещением', maxDiam: 240, rollsCount: 18, shifted: true, pallet: '1200x800', isStandard: true, points: buildCenteredNormalized(pts18, 240, 1200, 800) },
        { id: 'std_11', title: 'Диаметр рулона до 295 мм', subtitle: '11 рулонов со смещением', maxDiam: 295, rollsCount: 11, shifted: true, pallet: '1200x800', isStandard: true, points: buildCenteredNormalized(pts11, 295, 1200, 800) },
        { id: 'std_8',  title: 'Диаметр рулона до 310 мм', subtitle: '8 рулонов со смещением',  maxDiam: 310, rollsCount: 8,  shifted: true,  pallet: '1200x800', isStandard: true, points: buildCenteredNormalized(pts8, 310, 1200, 800) },
        { id: 'std_7',  title: 'Диаметр рулона до 325 мм', subtitle: '7 рулонов со смещением',  maxDiam: 325, rollsCount: 7,  shifted: true,  pallet: '1200x800', isStandard: true, points: buildCenteredNormalized(pts7, 325, 1200, 800) },
        { id: 'std_6',  title: 'Диаметр рулона до 400 мм', subtitle: '6 рулонов без смещения',  maxDiam: 400, rollsCount: 6,  shifted: false, pallet: '1200x800', isStandard: true, points: buildCenteredNormalized(pts6, 400, 1200, 800) },
        { id: 'std_4',  title: 'Диаметр рулона до 430 мм', subtitle: '4 рулона со смещением',   maxDiam: 430, rollsCount: 4,  shifted: true,  pallet: '1200x800', isStandard: true, points: buildCenteredNormalized(pts4, 430, 1200, 800) },
        { id: 'std_3',  title: 'Диаметр рулона до 460 мм', subtitle: '3 рулона со смещением',   maxDiam: 460, rollsCount: 3,  shifted: true,  pallet: '1200x800', isStandard: true, points: buildCenteredNormalized(pts3, 460, 1200, 800) },
        { id: 'std_2',  title: 'Диаметр рулона до 600 мм', subtitle: '2 рулона без смещения',   maxDiam: 600, rollsCount: 2,  shifted: false, pallet: '1200x800', isStandard: true, points: buildCenteredNormalized(pts2, 600, 1200, 800) },
        { id: 'std_1',  title: 'Диаметр рулона до 800 мм', subtitle: '1 рулон по центру',       maxDiam: 800, rollsCount: 1,  shifted: false, pallet: '1200x800', isStandard: false, points: buildCenteredNormalized(pts1, 800, 1200, 800) },
        { id: 'sq_25',  title: 'До 240 мм (1200×1200)',    subtitle: '25 рулонов (5×5)',        maxDiam: 240, rollsCount: 25, shifted: false, pallet: '1200x1200', isStandard: false, points: buildCenteredNormalized(pts25_sq, 240, 1200, 1200) },
        { id: 'sq_16',  title: 'До 300 мм (1200×1200)',    subtitle: '16 рулонов (4×4)',        maxDiam: 300, rollsCount: 16, shifted: false, pallet: '1200x1200', isStandard: false, points: buildCenteredNormalized(pts16_sq, 300, 1200, 1200) },
        { id: 'ind_12', title: 'До 300 мм (1100×1200)',    subtitle: '12 рулонов (4×3)',        maxDiam: 300, rollsCount: 12, shifted: false, pallet: '1100x1200', isStandard: false, points: buildCenteredNormalized(pts12_ind, 300, 1100, 1200) },
        { id: 'sq_9',   title: 'До 365 мм (1100/1200)',    subtitle: '9 рулонов (3×3)',         maxDiam: 365, rollsCount: 9,  shifted: false, pallet: '1100x1200', isStandard: false, points: buildCenteredNormalized(pts9_sq, 365, 1100, 1200) },
        { id: 'ind_6',  title: 'До 400 мм (1100×1200)',    subtitle: '6 рулонов (3×2)',         maxDiam: 400, rollsCount: 6,  shifted: false, pallet: '1100x1200', isStandard: false, points: buildCenteredNormalized(pts6_ind, 400, 1100, 1200) },
        { id: 'sq_4',   title: 'До 550 мм (1100/1200)',    subtitle: '4 рулона (2×2)',         maxDiam: 550, rollsCount: 4,  shifted: false, pallet: '1100x1200', isStandard: false, points: buildCenteredNormalized(pts4_sq, 550, 1100, 1200) }
    ];
}

const PALLET_DIMENSIONS = {
    '1200x800':  { w: 1200, h: 800,  name: '1200 × 800 мм (EUR)', defaultWeight: 22 },
    '1100x1200': { w: 1100, h: 1200, name: '1100 × 1200 мм (FIN/IND)', defaultWeight: 25 },
    '1200x1200': { w: 1200, h: 1200, name: '1200 × 1200 мм (Квадрат)', defaultWeight: 27 }
};

function validateSavedScheme(scheme, ids) {
    if (!scheme || typeof scheme !== 'object' || typeof scheme.id !== 'string'
        || !/^custom_\d+$/.test(scheme.id) || ids.has(scheme.id)
        || typeof scheme.pallet !== 'string' || !Object.hasOwn(PALLET_DIMENSIONS, scheme.pallet)
        || !Number.isFinite(scheme.maxDiam) || scheme.maxDiam <= 0
        || !Array.isArray(scheme.points) || !scheme.points.length
        || !scheme.points.every(p => p && Number.isFinite(p.nx) && Number.isFinite(p.ny))) {
        return null;
    }
    const { id, pallet, maxDiam, points } = scheme;
    return {
        id, pallet, maxDiam,
        title: typeof scheme.title === 'string' ? scheme.title : '',
        subtitle: typeof scheme.subtitle === 'string' ? scheme.subtitle : '',
        rollsCount: points.length,
        shifted: scheme.shifted === true,
        isStandard: false,
        isCustom: true,
        points: points.map(({ nx, ny }) => ({ nx, ny }))
    };
}

function initSchemes() {
    const base = generatePreloadedSchemes();
    state.schemes = base;
    try {
        const raw = localStorage.getItem('rollcalc_custom_schemes_v1');
        if (!raw) return;
        const rows = JSON.parse(raw);
        if (!Array.isArray(rows)) throw new TypeError('Expected an array of saved schemes');
        const ids = new Set(base.map(scheme => scheme.id));
        let skipped = 0;
        for (const row of rows) {
            const scheme = validateSavedScheme(row, ids);
            if (!scheme) {
                skipped++;
                continue;
            }
            ids.add(scheme.id);
            state.schemes.push(scheme);
        }
        if (skipped) console.warn('Пропущены повреждённые схемы паллетирования:', skipped);
    } catch {
        console.warn('Сохранённые схемы паллетирования не удалось прочитать.');
        try { localStorage.removeItem('rollcalc_custom_schemes_v1'); } catch (_) {}
    }
}

function saveCustomSchemesToStorage() {
    try {
        const customOnly = state.schemes.filter(s => s.isCustom);
        localStorage.setItem('rollcalc_custom_schemes_v1', JSON.stringify(customOnly));
    } catch (e) {
        console.warn('Не удалось сохранить в localStorage:', e);
    }
}

function getActualRollPositionsMm(scheme, palletW, palletH, currentDiam, gapMm = 0) {
    if (!scheme || !scheme.points || !scheme.points.length) return [];

    const refPallet = PALLET_DIMENSIONS[scheme.pallet || '1200x800'] || { w: 1200, h: 800 };
    const effectivePitch = currentDiam + Math.max(0, gapMm);
    const rMm = currentDiam / 2;

    if (scheme.id === 'std_3' && scheme.points.length === 3) {
        const maxAllowedSpanX = Math.max(effectivePitch, palletW - currentDiam);
        let halfSpanX = Math.min(
            maxAllowedSpanX / 2,
            Math.max(
                effectivePitch * 0.72,
                Math.sqrt(Math.max(0, effectivePitch * effectivePitch - Math.pow(Math.max(0, palletH - currentDiam), 2)))
            )
        );
        if (halfSpanX >= effectivePitch) halfSpanX = effectivePitch * 0.98;

        const triangleHeightY = Math.sqrt(Math.max(0, effectivePitch * effectivePitch - halfSpanX * halfSpanX));
        const rawPts = [
            { x: -halfSpanX, y: 0 },
            { x:  halfSpanX, y: 0 },
            { x:  0,         y: triangleHeightY }
        ];

        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of rawPts) {
            if (p.x - rMm < minX) minX = p.x - rMm;
            if (p.x + rMm > maxX) maxX = p.x + rMm;
            if (p.y - rMm < minY) minY = p.y - rMm;
            if (p.y + rMm > maxY) maxY = p.y + rMm;
        }
        const offsetX = (palletW - (maxX - minX)) / 2 - minX;
        const offsetY = (palletH - (maxY - minY)) / 2 - minY;

        return rawPts.map(p => ({ x: p.x + offsetX, y: p.y + offsetY }));
    }

    const refPts = scheme.points.map(p => ({ x: p.nx * refPallet.w, y: p.ny * refPallet.h }));
    let cxRef = 0, cyRef = 0;
    for (const p of refPts) {
        cxRef += p.x;
        cyRef += p.y;
    }
    cxRef /= refPts.length;
    cyRef /= refPts.length;

    const scaleRatio = scheme.maxDiam > 0 ? (effectivePitch / scheme.maxDiam) : 1;
    const scaledPts = refPts.map(p => ({
        x: cxRef + (p.x - cxRef) * scaleRatio,
        y: cyRef + (p.y - cyRef) * scaleRatio
    }));

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of scaledPts) {
        if (p.x - rMm < minX) minX = p.x - rMm;
        if (p.x + rMm > maxX) maxX = p.x + rMm;
        if (p.y - rMm < minY) minY = p.y - rMm;
        if (p.y + rMm > maxY) maxY = p.y + rMm;
    }

    const offsetX = (palletW - (maxX - minX)) / 2 - minX;
    const offsetY = (palletH - (maxY - minY)) / 2 - minY;

    return scaledPts.map(p => ({ x: p.x + offsetX, y: p.y + offsetY }));
}

function calculateHorizontalLayout(palletW, palletH, rollDiam, rollWidth, axisMode, gapMm = 0) {
    if (![palletW, palletH, rollDiam, rollWidth].every(n => Number.isFinite(n) && n > 0) || !Number.isFinite(gapMm)) {
        return { cols: 0, rows: 0, rects: [], rollsPerBottomTier: 0, rollsAlongDiamSide: 0 };
    }
    const dimX = (axisMode === 'along_length') ? rollWidth : rollDiam;
    const dimY = (axisMode === 'along_length') ? rollDiam : rollWidth;
    const g = Math.max(0, gapMm);

    const cols = Math.max(1, Math.floor((palletW + g) / (dimX + g)));
    const rows = Math.max(1, Math.floor((palletH + g) / (dimY + g)));

    const rects = [];
    const totalW = cols * dimX + (cols - 1) * g;
    const totalH = rows * dimY + (rows - 1) * g;
    const startX = (palletW - totalW) / 2 + dimX / 2;
    const startY = (palletH - totalH) / 2 + dimY / 2;

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            rects.push({
                x: startX + c * (dimX + g),
                y: startY + r * (dimY + g),
                w: dimX,
                h: dimY
            });
        }
    }
    return {
        cols,
        rows,
        rects,
        rollsPerBottomTier: cols * rows,
        rollsAlongDiamSide: (axisMode === 'along_length') ? rows : cols
    };
}

const PALLET_HEIGHT_MM = 145;

function palletFootprint(pallet, shapes) {
    const overhang = { left: 0, right: 0, front: 0, back: 0 };
    for (const { x, y, w, h } of shapes) {
        overhang.left = Math.max(overhang.left, w / 2 - x);
        overhang.right = Math.max(overhang.right, x + w / 2 - pallet.w);
        overhang.front = Math.max(overhang.front, h / 2 - y);
        overhang.back = Math.max(overhang.back, y + h / 2 - pallet.h);
    }
    const roundoff = 32 * Number.EPSILON * Math.max(pallet.w, pallet.h);
    for (const side of Object.keys(overhang)) if (overhang[side] <= roundoff) overhang[side] = 0;
    return overhang;
}

// Ignore only binary floating-point noise around exact tangency.
function belowContact(distance, diameter) {
    return distance < diameter - 32 * Number.EPSILON * Math.max(1, diameter, distance);
}

function inspectPointCollisions(points, diameter) {
    const collisions = [];
    let maxOverlap = 0;
    for (let i = 0; i < points.length; i++) {
        for (let j = i + 1; j < points.length; j++) {
            const dx = points[i].x - points[j].x;
            const dy = points[i].y - points[j].y;
            if (Math.abs(dx) >= diameter || Math.abs(dy) >= diameter) continue;
            const distance = Math.hypot(dx, dy);
            if (!belowContact(distance, diameter)) continue;
            collisions.push({ i, j });
            maxOverlap = Math.max(maxOverlap, diameter - distance);
        }
    }
    return { collisions, maxOverlap };
}

function inspectVerticalLayout(scheme, pallet, diameter, gap) {
    const points = getActualRollPositionsMm(scheme, pallet.w, pallet.h, diameter, gap);
    const { collisions, maxOverlap } = inspectPointCollisions(points, diameter);
    const overhang = palletFootprint(pallet, points.map(p => ({ ...p, w: diameter, h: diameter })));
    return { points, collisions, maxOverlap, overhang };
}

function getPalletGeometry(D, B, gap) {
    const pallet = PALLET_DIMENSIONS[state.palletType];
    const sheetHeight = state.useInterlayer ? state.interlayerThickMm : 0;
    const validDimensions = Number.isFinite(D) && Number.isFinite(B) && Number.isFinite(gap) && D > 0 && B > 0;
    if (!validDimensions) return { error: 'Укажите положительные размеры рулона.', capacity: 0 };
    if (state.orientation === 'vertical') {
        const scheme = state.schemes.find(s => s.id === state.activeSchemeId) || state.schemes[0];
        const geometry = inspectVerticalLayout(scheme, pallet, D, gap);
        const error = !geometry.points.length ? 'Схема укладки пуста.'
            : geometry.points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y)) ? 'Координаты схемы недопустимы.'
            : geometry.collisions.length ? 'Рулоны пересекаются. Схема пригодна только как черновик.' : '';
        return { ...geometry, error, capacity: geometry.points.length, rollHeight: B, sheetHeight, rise: B + sheetHeight };
    }

    const layout = calculateHorizontalLayout(pallet.w, pallet.h, D, B, state.horizAxis, gap);
    const pyramid = state.horizStackType === 'pyramid';
    const pitch = D + Math.max(0, gap);
    const across = layout.rollsAlongDiamSide;
    const axial = layout.rollsPerBottomTier / across;
    const alongLength = state.horizAxis === 'along_length';
    const canSupport = pitch < 2 * D;
    const rise = pyramid ? (canSupport ? Math.sqrt((D - pitch / 2) * (D + pitch / 2)) : 0) : D + sheetHeight;
    // At tier t+2 every interior center has a vertically aligned center at tier t.
    const interTierOverlap = pyramid && canSupport && across >= 3 && belowContact(2 * rise, D);
    const maxTiers = pyramid ? (canSupport ? (interTierOverlap ? 2 : across) : 0) : Infinity;
    return {
        layout, alongLength, pyramid, pitch, across, axial, gap, rise, maxTiers, rollHeight: D, sheetHeight,
        capacity: layout.rollsPerBottomTier, interTierOverlap,
        overhang: palletFootprint(pallet, layout.rects),
        error: pyramid && !canSupport ? 'Пирамида недопустима: зазор не меньше диаметра, двух опор нет.' : ''
    };
}

function horizontalTierCenter(geometry, tier, acrossIndex, axialIndex) {
    const { alongLength, layout, pitch, gap, pyramid, rollHeight, rise, sheetHeight } = geometry;
    const origin = layout.rects[0];
    const offset = (acrossIndex + (pyramid ? tier / 2 : 0)) * pitch;
    const axialOffset = axialIndex * ((alongLength ? origin.w : origin.h) + gap);
    return {
        x: origin.x + (alongLength ? axialOffset : offset),
        y: origin.y + (alongLength ? offset : axialOffset),
        z: PALLET_HEIGHT_MM + sheetHeight + rollHeight / 2 + tier * rise
    };
}

function calculatePalletStructureForTiers(tiersCount, D, B, gap, geometry = getPalletGeometry(D, B, gap)) {
    const rollsPerTier = geometry.error ? 0 : geometry.capacity;
    const maxPyramidTiers = geometry.pyramid ? geometry.maxTiers : null;
    const effectiveTiers = rollsPerTier > 0 ? Math.min(tiersCount, maxPyramidTiers ?? Infinity) : 0;
    const totalRollsOnPallet = geometry.pyramid
        ? geometry.axial * effectiveTiers * (2 * geometry.across - effectiveTiers + 1) / 2
        : rollsPerTier * effectiveTiers;
    const sheetsPerPallet = state.useInterlayer && effectiveTiers > 0
        ? (geometry.pyramid ? 1 : effectiveTiers) : 0;
    const height = effectiveTiers > 0
        ? PALLET_HEIGHT_MM + geometry.sheetHeight + geometry.rollHeight + (effectiveTiers - 1) * geometry.rise
        : PALLET_HEIGHT_MM;
    return { rollsPerTier, totalRollsOnPallet, sheetsPerPallet, maxPyramidTiers, effectiveTiers,
        totalHeightMm: Math.round(height) };
}

function palletGeometryMessages(geometry) {
    const messages = geometry.error ? [geometry.error] : [];
    if (geometry.maxOverlap > 0) messages.push('Глубина пересечения: ' + formatLayoutMm(geometry.maxOverlap) + '.');
    if (geometry.interTierOverlap) messages.push('Пирамида ограничена двумя ярусами: третий пересекается с первым.');
    if (geometry.overhang) {
        const sides = Object.entries({ left: 'слева', right: 'справа', front: 'спереди', back: 'сзади' })
            .filter(([key]) => belowContact(0, geometry.overhang[key]))
            .map(([key, title]) => title + ' ' + formatLayoutMm(geometry.overhang[key]));
        if (sides.length) messages.push('Свес: ' + sides.join(', ') + '.'
            + (geometry.error ? '' : ' Вместимость условная; устойчивость груза не подтверждена.'));
    }
    return messages;
}

function hasPalletOverhang(geometry) {
    return Object.values(geometry.overhang || {}).some(mm => belowContact(0, mm));
}

function formatLayoutMm(value) {
    return (value < 0.001 ? 'менее 0,001' : value.toLocaleString('ru-RU', { maximumFractionDigits: 3 })) + ' мм';
}

function doesSchemeFitPallet(scheme, palletW, palletH, rollDiam, gapMm) {
    const layout = inspectVerticalLayout(scheme, { w: palletW, h: palletH }, rollDiam, gapMm);
    return layout.points.length > 0 && layout.points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))
        && layout.collisions.length === 0 && !hasPalletOverhang(layout);
}

function palletGrossKg(rollCount, grossRollKg, sheets) {
    return rollCount > 0
        ? rollCount * grossRollKg + state.palletWoodWeight + sheets * state.interlayerWeightKg + state.stretchWrapWeightKg
        : 0;
}

function computeMaxAllowedTiers(calc) {
    const geometry = calc.geometry;
    if (geometry.error || !geometry.capacity || !(geometry.rollHeight > 0)) return 0;
    // A height-derived upper bound keeps the search finite, even when the roll mass is tiny.
    let low = 0;
    let high = geometry.pyramid ? geometry.maxTiers
        : Math.max(0, Math.ceil((state.maxHeightLimitMm + 0.5 - PALLET_HEIGHT_MM) / geometry.rise));
    while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        const st = calculatePalletStructureForTiers(middle, calc.rawD, calc.B, state.rollGap, geometry);
        const gross = palletGrossKg(st.totalRollsOnPallet, calc.grossWeightKg, st.sheetsPerPallet);
        if (st.totalHeightMm <= state.maxHeightLimitMm && gross <= state.maxWeightLimitKg) low = middle;
        else high = middle - 1;
    }
    return low;
}
