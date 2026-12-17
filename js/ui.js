/* Интерфейс: ввод, чертежи, 3D, конструктор схем и обновление экрана. */
/***********************************************************************
 * 0. ТОЧНАЯ ЛИНЕЙНАЯ ШКАЛА ВНЕШНЕГО ДИАМЕТРА РУЛОНА (D)
 ***********************************************************************/
const MAX_ROLL_DIAMETER = 1200;
const MAX_PREVIEW_ROLLS = 1200;
const DIAM_SCALE_TICKS = [
    { value: 200, label: '200' },
    { value: 240, label: '240' },
    { value: 295, label: '295' },
    { value: 400, label: '400' },
    { value: 600, label: '600' },
    { value: 800, label: '800' },
    { value: MAX_ROLL_DIAMETER, label: '1200 мм' }
];

function layoutDiameterScaleTicks() {
    const container = document.getElementById('diamScaleTicks');
    if (!container || typeof container.getBoundingClientRect !== 'function') return;
    const items = [...container.querySelectorAll('.diam-tick-item')];
    if (items.length < 2) return;

    items.forEach(item => {
        item.classList.remove('is-staggered', 'is-tick-compact');
    });

    const firstLabel = items[0].querySelector('.diam-tick-label');
    const lastLabel = items[items.length - 1].querySelector('.diam-tick-label');
    if (!firstLabel || !lastLabel) return;

    const firstRect = firstLabel.getBoundingClientRect();
    const lastRect = lastLabel.getBoundingClientRect();
    if (firstRect.width === 0 && lastRect.width === 0) return;

    const minGap = 4;
    let row0Right = firstRect.right;
    let row1Right = -Infinity;
    const lastLeft = lastRect.left;

    for (let i = 1; i < items.length - 1; i++) {
        const item = items[i];
        const lbl = item.querySelector('.diam-tick-label');
        if (!lbl) continue;
        const r = lbl.getBoundingClientRect();
        const fitsRow0 = r.left >= row0Right + minGap && r.right <= lastLeft - minGap;
        if (fitsRow0) {
            row0Right = r.right;
        } else {
            const fitsRow1 = r.left >= row1Right + minGap;
            if (fitsRow1) {
                item.classList.add('is-staggered');
                row1Right = r.right;
            } else {
                item.classList.add('is-tick-compact');
            }
        }
    }
}

function buildDiameterScaleTicks() {
    const container = document.getElementById('diamScaleTicks');
    if (!container) return;

    const min = minRollDiameter();
    const curWidth = container.clientWidth || 0;
    if (container.dataset.diameterMin === String(min)) {
        if (container.dataset.layoutWidth !== String(curWidth)) {
            container.dataset.layoutWidth = String(curWidth);
            layoutDiameterScaleTicks();
        }
        return;
    }
    container.dataset.diameterMin = String(min);
    container.dataset.layoutWidth = String(curWidth);
    const span = MAX_ROLL_DIAMETER - min;
    const ticks = [{ value: min, label: min + ' мм' }, ...DIAM_SCALE_TICKS.filter(tick => tick.value - min >= 50)];
    const elements = [];
    for (const tick of ticks) {
        const item = document.createElement('div');
        item.className = 'diam-tick-item';
        item.dataset.tickValue = tick.value;
        item.style.left = ((tick.value - min) / span * 100).toFixed(4) + '%';
        item.title = 'Установить диаметр ' + tick.value + ' мм';
        item.addEventListener('click', () => setQuickDiam(tick.value));

        const mark = document.createElement('span');
        mark.className = 'diam-tick-mark';
        const label = document.createElement('span');
        label.className = 'diam-tick-label mono';
        label.textContent = tick.label;
        item.append(mark, label);
        elements.push(item);
    }
    container.replaceChildren(...elements);
    layoutDiameterScaleTicks();
}

function updateDiameterSliderVisual(currentDiam) {
    const slider = document.getElementById('sliderRollDiam');
    const ticksContainer = document.getElementById('diamScaleTicks');
    if (!slider) return;

    const min = minRollDiameter();
    const clamped = clampRollDiameter(currentDiam);
    const pct = (clamped - min) / (MAX_ROLL_DIAMETER - min) * 100;

    const isDark = typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark';
    const fillCol = isDark ? '#38bdf8' : '#0284c7';
    const trackCol = isDark ? '#1e293b' : '#cbd5e1';
    slider.style.background = `linear-gradient(to right, ${fillCol} 0%, ${fillCol} ${pct.toFixed(3)}%, ${trackCol} ${pct.toFixed(3)}%, ${trackCol} 100%)`;

    if (ticksContainer) {
        const items = ticksContainer.querySelectorAll('.diam-tick-item');
        items.forEach(item => {
            const tv = parseFloat(item.getAttribute('data-tick-value'));
            if (Math.abs(currentDiam - tv) <= 1.5) {
                item.classList.add('is-active');
            } else {
                item.classList.remove('is-active');
            }
        });
    }
}

/***********************************************************************
 * 2. ГЛОБАЛЬНОЕ СОСТОЯНИЕ ПРИЛОЖЕНИЯ
 ***********************************************************************/
const state = {
    rollDiam: 235,
    rollLength: 734.15,
    exactLockedLength: null,
    lockMode: 'length',
    coreInnerDiam: 76,
    coreWall: 8,
    coreDensity: 0.72,
    ...coatingDefaults(),
    thicknessMicrons: 50,
    windingLayers: 1,
    rollWidth: 500,
    printStepMm: 250,
    printStreams: 1,
    density: 0.92,
    rollGap: 0,
    palletType: '1200x800',
    orientation: 'vertical',
    horizAxis: 'along_length',
    horizStackType: 'straight',
    tiers: 3,
    palletWoodWeight: 22,
    maxHeightLimitMm: 1800,
    maxWeightLimitKg: 1000,
    useInterlayer: true,
    interlayerThickMm: 4,
    interlayerWeightKg: 0.8,
    stretchWrapWeightKg: 1.5,
    packPrices: { pallet: 120, sheet: 3, stretch: 10, core: 1.1 },
    batchOrderValue: 3000,
    batchOrderUnit: 'kg',
    activeSchemeId: 'std_18',
    autoSelectScheme: true,
    schemeFilter: 'all',
    schemes: []
};

let lengthLimitWarning = '';

function minRollDiameter() {
    return state.coreInnerDiam + 2 * Math.max(0, state.coreWall) + 1;
}

function clampRollDiameter(diameter) {
    return Math.min(MAX_ROLL_DIAMETER, Math.max(minRollDiameter(), diameter));
}

function parseUserNumber(raw) {
    const text = String(raw ?? '').trim();
    if (!/^[+-]?(?:(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d+)?|[.,]\d+)$/.test(text)) return NaN;
    const number = Number(text.replace(/[ \u00a0\u202f]/g, '').replace(',', '.'));
    return Number.isFinite(number) ? number : NaN;
}

function acceptRollDiameter(diameter) {
    state.exactLockedLength = null;
    lengthLimitWarning = '';
    state.rollDiam = clampRollDiameter(diameter);
}

function syncCoatingPanel(reset = false) {
    const active = activeCoats();
    const detailsEl = document.getElementById('coatDetails');
    const structEl = document.getElementById('filmStructure');
    const varnishEl = document.getElementById('hasVarnish');
    const weighEl = document.getElementById('weighCoats');
    if (structEl) structEl.value = String(state.glueCount);
    if (varnishEl) varnishEl.checked = state.hasVarnish;
    if (weighEl) weighEl.checked = state.weighCoats;
    if (detailsEl) {
        detailsEl.hidden = !active.length;
        if (detailsEl.classList) detailsEl.classList.toggle('has-mass', Boolean(state.weighCoats));
    }
    document.querySelectorAll('[data-coat-mass]').forEach(el => { el.hidden = !state.weighCoats; });
    for (const i of [0, 1, 2]) {
        const rowEl = document.getElementById('coatRow' + i);
        if (rowEl) rowEl.hidden = !active.includes(i);
        if (reset) for (const key of ['coatUm' + i, 'coatGsm' + i]) {
            const inputEl = document.getElementById(key);
            if (inputEl) inputEl.value = coatNumber(state[key]);
        }
    }
}

function calculateAll() {
    const d_inner = state.coreInnerDiam;
    const wall = state.coreWall > 0 ? state.coreWall : 0;
    const d_core = d_inner + 2 * wall;
    const D = state.rollDiam;
    const h_um = webThickness();
    const layers = Math.max(1, state.windingLayers);
    const effective_h_um = h_um * layers;
    const B = positiveOr(state.rollWidth, 0);
    const rho = positiveOr(state.density, 0);
    const coreRho = positiveOr(state.coreDensity, 0);
    const gap = state.rollGap > 0 ? state.rollGap : 0;

    let lengthMeters = 0;
    let turnsCount = 0;
    if (state.exactLockedLength !== null && state.exactLockedLength > 0) {
        lengthMeters = state.exactLockedLength;
        turnsCount = effective_h_um > 0 ? Math.round(((D - d_core) / 2 * 1000) / effective_h_um) : 0;
    } else if (D > d_core && effective_h_um > 0) {
        lengthMeters = filmLengthMeters(D, d_core, effective_h_um);
        turnsCount = Math.round(((D - d_core) / 2 * 1000) / effective_h_um);
    }
    state.rollLength = lengthMeters;

    const areaSqM = lengthMeters * (B / 1000) * layers;
    const filmThicknessUm = positiveOr(state.thicknessMicrons, 0);
    const netWeightKg = (areaSqM * filmThicknessUm * rho + areaSqM * dryCoatMass()) / 1000;

    const coreCrossSectionMm2 = (Math.PI / 4) * (d_core * d_core - d_inner * d_inner);
    const coreVolumeCm3 = (coreCrossSectionMm2 * B) / 1000;
    const coreWeightKg = (coreVolumeCm3 * coreRho) / 1000;
    const grossWeightKg = netWeightKg + coreWeightKg;

    const geometry = getPalletGeometry(D, B, gap);
    const structure = calculatePalletStructureForTiers(state.tiers, D, B, gap, geometry);
    const rollsPerTier = structure.rollsPerTier;
    const totalRollsOnPallet = structure.totalRollsOnPallet;
    const sheetsPerPallet = structure.sheetsPerPallet;
    const totalHeightMm = structure.totalHeightMm;

    const packagingAddWeightKg = totalRollsOnPallet > 0
        ? sheetsPerPallet * state.interlayerWeightKg + state.stretchWrapWeightKg : 0;

    const totalPalletArea = areaSqM * totalRollsOnPallet;
    const totalPalletLength = lengthMeters * totalRollsOnPallet;
    const totalPalletNetWeight = netWeightKg * totalRollsOnPallet;
    const totalTareWeight = coreWeightKg * totalRollsOnPallet
        + (totalRollsOnPallet > 0 ? state.palletWoodWeight : 0) + packagingAddWeightKg;
    const totalPalletGrossWeight = palletGrossKg(totalRollsOnPallet, grossWeightKg, sheetsPerPallet);

    const impPerRoll = calculateImpressions(lengthMeters, state.printStepMm, state.printStreams);
    const totalPalletImpressionsWhole = impPerRoll.wholeCount * totalRollsOnPallet;
    const totalPalletImpressionsExact = impPerRoll.exactCount * totalRollsOnPallet;

    return {
        D: Math.round(D * 10) / 10,
        rawD: D,
        d_inner,
        d_core,
        h_um,
        layers,
        effective_h_um,
        B,
        rho,
        lengthMeters,
        turnsCount,
        areaSqM,
        netWeightKg,
        coreWeightKg,
        grossWeightKg,
        rollsPerTier,
        totalRollsOnPallet,
        sheetsPerPallet,
        maxPyramidTiers: structure.maxPyramidTiers,
        effectiveTiers: structure.effectiveTiers,
        geometry,
        packagingAddWeightKg,
        totalHeightMm,
        totalPalletArea,
        totalPalletLength,
        totalPalletNetWeight,
        totalTareWeight,
        totalPalletGrossWeight,
        impPerRoll,
        totalPalletImpressionsWhole,
        totalPalletImpressionsExact
    };
}

/***********************************************************************
 * 4. ОТРИСОВКА 2D-ЧЕРТЕЖА ВИДА СВЕРХУ
 ***********************************************************************/
function strokeCollisionLinks(ctx, points, pairs, ox, oy, scale, color, width) {
    if (!pairs.length) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    for (const { i, j } of pairs) {
        ctx.moveTo(ox + points[i].x * scale, oy + points[i].y * scale);
        ctx.lineTo(ox + points[j].x * scale, oy + points[j].y * scale);
    }
    ctx.stroke();
    ctx.restore();
}

function frameDraw(draw) {
    let frame = null;
    return {
        request() {
            if (frame !== null) return;
            frame = window.requestAnimationFrame(() => { frame = null; draw(); });
        },
        cancel() {
            if (frame === null) return;
            window.cancelAnimationFrame(frame);
            frame = null;
        }
    };
}

function drawTopViewCanvas(calc) {
    const canvas = document.getElementById('canvasTopView');
    if (!canvas) return;
    const parent = canvas.parentElement;
    const cw = parent.clientWidth || 480;
    const ch = parent.clientHeight || 320;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = cw * dpr;
    canvas.height = ch * dpr;
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';

    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cw, ch);

    const palletDim = PALLET_DIMENSIONS[state.palletType];
    const pad = 34;
    const scale = Math.min((cw - pad * 2) / palletDim.w, (ch - pad * 2) / palletDim.h);
    const pw = palletDim.w * scale;
    const ph = palletDim.h * scale;
    const ox = (cw - pw) / 2;
    const oy = (ch - ph) / 2;

    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 2.5;
    ctx.fillRect(ox, oy, pw, ph);
    ctx.strokeRect(ox, oy, pw, ph);

    ctx.fillStyle = 'rgba(203, 213, 225, 0.28)';
    const boards = 5;
    const boardH = ph / (boards * 2 - 1);
    for (let i = 0; i < boards; i++) {
        ctx.fillRect(ox + 2, oy + i * 2 * boardH, pw - 4, boardH);
    }

    ctx.fillStyle = '#475569';
    ctx.font = '600 11px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${palletDim.w} мм`, ox + pw / 2, oy - 10);

    ctx.save();
    ctx.translate(ox - 12, oy + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(`${palletDim.h} мм`, 0, 0);
    ctx.restore();

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let occupiedAreaMm2 = 0;

    if (state.orientation === 'vertical') {
        const pts = calc.geometry.points || [];
        const rMm = calc.rawD / 2;
        const rPx = rMm * scale;
        const coreRPx = (calc.d_core / 2) * scale;
        const overlapPairs = calc.geometry.collisions || [];
        const overlappingIndices = new Set();
        for (const { i, j } of overlapPairs) {
            overlappingIndices.add(i);
            overlappingIndices.add(j);
        }

        pts.forEach((pt, idx) => {
            const left = pt.x - rMm;
            const right = pt.x + rMm;
            const top = pt.y - rMm;
            const bottom = pt.y + rMm;

            if (left < minX) minX = left;
            if (right > maxX) maxX = right;
            if (top < minY) minY = top;
            if (bottom > maxY) maxY = bottom;

            const isOut = [ -left, right - palletDim.w, -top, bottom - palletDim.h ].some(mm => belowContact(0, mm));
            const isColliding = overlappingIndices.has(idx);

            const cx = ox + pt.x * scale;
            const cy = oy + pt.y * scale;

            ctx.beginPath();
            ctx.arc(cx, cy, Math.max(2, rPx), 0, Math.PI * 2);
            if (isColliding) {
                ctx.fillStyle = 'rgba(225, 29, 72, 0.86)';
                ctx.strokeStyle = '#881337';
            } else if (isOut) {
                ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
                ctx.strokeStyle = '#b45309';
            } else {
                ctx.fillStyle = '#3b6fc4';
                ctx.strokeStyle = '#1e3a8a';
            }
            ctx.fill();
            ctx.lineWidth = isColliding ? 2.2 : 1.5;
            ctx.stroke();

            if (coreRPx > 2.5) {
                ctx.beginPath();
                ctx.arc(cx, cy, coreRPx, 0, Math.PI * 2);
                ctx.fillStyle = '#e2e8f0';
                ctx.fill();
                ctx.lineWidth = 1;
                ctx.strokeStyle = '#475569';
                ctx.stroke();
            }

            if (rPx > 14) {
                ctx.fillStyle = '#ffffff';
                ctx.font = '700 10px Inter, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(idx + 1, cx, cy - (coreRPx > 4 ? coreRPx + (rPx - coreRPx) / 2 : 0));
            }
        });

        strokeCollisionLinks(ctx, pts, overlapPairs, ox, oy, scale, '#fecdd3', 1.5);

        occupiedAreaMm2 = pts.length * Math.PI * rMm * rMm;

    } else {
        const horiz = calc.geometry.error ? null : calc.geometry.layout;
        const rects = horiz?.rects || [];

        rects.slice(0, MAX_PREVIEW_ROLLS).forEach((rc, idx) => {
            const left = rc.x - rc.w / 2;
            const right = rc.x + rc.w / 2;
            const top = rc.y - rc.h / 2;
            const bottom = rc.y + rc.h / 2;
            if (left < minX) minX = left;
            if (right > maxX) maxX = right;
            if (top < minY) minY = top;
            if (bottom > maxY) maxY = bottom;

            const isOut = [ -left, right - palletDim.w, -top, bottom - palletDim.h ].some(mm => belowContact(0, mm));

            const rx = ox + left * scale;
            const ry = oy + top * scale;
            const rw = rc.w * scale;
            const rh = rc.h * scale;

            ctx.fillStyle = isOut ? 'rgba(245, 158, 11, 0.85)' : '#3b6fc4';
            ctx.strokeStyle = isOut ? '#b45309' : '#1e3a8a';
            ctx.lineWidth = 1.5;
            ctx.fillRect(rx + 1, ry + 1, Math.max(2, rw - 2), Math.max(2, rh - 2));
            ctx.strokeRect(rx + 1, ry + 1, Math.max(2, rw - 2), Math.max(2, rh - 2));

            ctx.fillStyle = '#ffffff';
            ctx.font = '600 10px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            if (rw > 24 && rh > 16) {
                ctx.fillText(`#${idx + 1}`, rx + rw / 2, ry + rh / 2);
            }
        });

        if (horiz?.rects.length) {
            minX = horiz.rects[0].x - horiz.rects[0].w / 2;
            minY = horiz.rects[0].y - horiz.rects[0].h / 2;
            const last = horiz.rects.at(-1);
            maxX = last.x + last.w / 2;
            maxY = last.y + last.h / 2;
        }

        if (calc.geometry.pyramid && calc.effectiveTiers > 1) {
            // Dashed outlines are the topmost tier, projected onto the same base plan.
            const tier = calc.effectiveTiers - 1;
            const { across, axial } = calc.geometry;
            const { w, h } = rects[0];
            ctx.save();
            ctx.strokeStyle = '#7c3aed';
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 3]);
            let drawn = 0;
            for (let d = 0; d < across - tier && drawn < MAX_PREVIEW_ROLLS; d++) {
                for (let a = 0; a < axial && drawn < MAX_PREVIEW_ROLLS; a++, drawn++) {
                    const { x, y } = horizontalTierCenter(calc.geometry, tier, d, a);
                    ctx.strokeRect(ox + (x - w / 2) * scale, oy + (y - h / 2) * scale, w * scale, h * scale);
                }
            }
            ctx.restore();
        }
        occupiedAreaMm2 = rects.length * calc.rawD * state.rollWidth;
    }

    ctx.restore();

    const palletAreaMm2 = palletDim.w * palletDim.h;
    const fillPct = Math.min(100, (occupiedAreaMm2 / palletAreaMm2) * 100);
    document.getElementById('lblPackingDensity').textContent = `Заполнение площади: ${fillPct.toFixed(1)}%`;

    const boxW = isFinite(minX) ? Math.round(maxX - minX) : 0;
    const boxH = isFinite(minY) ? Math.round(maxY - minY) : 0;
    document.getElementById('detBoundingBox').textContent = `${boxW} × ${boxH} мм`;
}

/***********************************************************************
 * 4B. ИНТЕРАКТИВНАЯ 3D-МОДЕЛЬ ПАЛЛЕТЫ С РУЛОНАМИ (THREE.JS)
 ***********************************************************************/
let threeCtx = {
    initialized: false,
    scene: null,
    camera: null,
    renderer: null,
    palletGroup: null,
    isDragging: false,
    prevX: 0,
    prevY: 0,
    theta: Math.PI / 4,
    phi: Math.PI / 3.1,
    zoomFactor: 1,
    bounds: null
};

function init3DViewer() {
    if (threeCtx.initialized || threeCtx.unavailable || typeof THREE === 'undefined') return;
    const container = document.getElementById('container3DView');
    if (!container) return;

    const w = container.clientWidth || 320;
    const h = container.clientHeight || 230;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, w / h, 10, 15000);
    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
        threeCtx.unavailable = true;
        const notice = document.createElement('p');
        notice.setAttribute('role', 'status');
        notice.className = 'p-4 text-slate-700';
        notice.textContent = '3D недоступно: браузер не смог запустить WebGL. Расчёты и чертёж 2D работают.';
        container.replaceChildren(notice);
        return;
    }
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.72));
    const dirLight1 = new THREE.DirectionalLight(0xffffff, 0.65);
    dirLight1.position.set(1800, 3200, 2200);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0x93c5fd, 0.3);
    dirLight2.position.set(-1800, 1200, -1600);
    scene.add(dirLight2);

    const palletGroup = new THREE.Group();
    scene.add(palletGroup);

    const gridHelper = new THREE.GridHelper(2400, 12, 0xcbd5e1, 0xe2e8f0);
    gridHelper.position.y = -2;
    scene.add(gridHelper);

    threeCtx.scene = scene;
    threeCtx.camera = camera;
    threeCtx.renderer = renderer;
    threeCtx.palletGroup = palletGroup;
    threeCtx.initialized = true;

    const domEl = renderer.domElement;

    domEl.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        threeCtx.isDragging = true;
        threeCtx.prevX = e.clientX;
        threeCtx.prevY = e.clientY;
    });

    const cameraDraw = frameDraw(() => {
        update3DCameraPosition();
        render3DScene();
    });

    window.addEventListener('mousemove', (e) => {
        if (!threeCtx.isDragging) return;
        const dx = e.clientX - threeCtx.prevX;
        const dy = e.clientY - threeCtx.prevY;
        threeCtx.prevX = e.clientX;
        threeCtx.prevY = e.clientY;

        threeCtx.theta -= dx * 0.011;
        threeCtx.phi = Math.max(0.08, Math.min(Math.PI / 2 - 0.02, threeCtx.phi - dy * 0.011));
        cameraDraw.request();
    });

    window.addEventListener('mouseup', () => {
        if (threeCtx.isDragging) {
            threeCtx.isDragging = false;
            cameraDraw.cancel();
            update3DCameraPosition();
            render3DScene();
        }
    });

    const touchCameraDraw = cameraDraw;

    domEl.addEventListener('touchstart', (e) => {
        if (e.touches.length === 1) {
            threeCtx.isDragging = true;
            threeCtx.prevX = e.touches[0].clientX;
            threeCtx.prevY = e.touches[0].clientY;
        }
    }, { passive: true });

    domEl.addEventListener('touchmove', (e) => {
        if (!threeCtx.isDragging || e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - threeCtx.prevX;
        const dy = e.touches[0].clientY - threeCtx.prevY;
        threeCtx.prevX = e.touches[0].clientX;
        threeCtx.prevY = e.touches[0].clientY;

        threeCtx.theta -= dx * 0.012;
        threeCtx.phi = Math.max(0.08, Math.min(Math.PI / 2 - 0.02, threeCtx.phi - dy * 0.012));
        touchCameraDraw.request();
    }, { passive: true });

    const stopTouchRotation = () => { threeCtx.isDragging = false; };
    domEl.addEventListener('touchend', stopTouchRotation);
    domEl.addEventListener('touchcancel', stopTouchRotation);

    domEl.addEventListener('wheel', (e) => {
        e.preventDefault();
        threeCtx.zoomFactor = Math.max(0.25, Math.min(4, threeCtx.zoomFactor * Math.exp(e.deltaY * 0.0008)));
        cameraDraw.request();
    }, { passive: false });

    update3DCameraPosition();
}

// Three r128 does not include instance transforms in Box3.setFromObject.
// Cache the model bounds when geometry changes, excluding the floor grid.
function palletBounds(group) {
    const bounds = new THREE.Box3();
    const box = new THREE.Box3();
    const matrix = new THREE.Matrix4();
    group.updateMatrixWorld(true);
    group.traverse(mesh => {
        if (!mesh.geometry) return;
        const geometry = mesh.geometry;
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        if (!mesh.isInstancedMesh) {
            bounds.union(box.copy(geometry.boundingBox).applyMatrix4(mesh.matrixWorld));
            return;
        }
        for (let i = 0; i < mesh.count; i++) {
            mesh.getMatrixAt(i, matrix);
            matrix.premultiply(mesh.matrixWorld);
            bounds.union(box.copy(geometry.boundingBox).applyMatrix4(matrix));
        }
    });
    return bounds;
}

function update3DCameraPosition() {
    const { camera, bounds, theta, phi, zoomFactor } = threeCtx;
    if (!threeCtx.initialized || !bounds || bounds.isEmpty()) return;
    const center = bounds.getCenter(new THREE.Vector3());
    const back = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
    const right = new THREE.Vector3().crossVectors(camera.up, back).normalize();
    const up = new THREE.Vector3().crossVectors(back, right);
    const tan = Math.tan(camera.fov * Math.PI / 360);
    const offset = new THREE.Vector3();
    let distance = 0;
    let depth = 0;
    // Keep room for the view buttons above and the mouse hint below.
    for (let i = 0; i < 8; i++) {
        offset.set((i & 1 ? bounds.max : bounds.min).x,
                   (i & 2 ? bounds.max : bounds.min).y,
                   (i & 4 ? bounds.max : bounds.min).z).sub(center);
        const z = offset.dot(back);
        depth = Math.max(depth, z);
        distance = Math.max(distance, z + Math.max(
            Math.abs(offset.dot(right)) / (tan * camera.aspect * 0.9),
            Math.abs(offset.dot(up)) / (tan * 0.65)));
    }
    const radius = Math.max(depth + camera.near * 2, distance * zoomFactor);
    camera.far = Math.max(15000, radius + depth + 1000);
    camera.updateProjectionMatrix();
    camera.position.copy(center).addScaledVector(back, radius);
    camera.lookAt(center);
}

function set3DCameraPreset(preset) {
    if (!threeCtx.initialized) return;
    if (preset === 'iso') {
        threeCtx.theta = Math.PI / 4;
        threeCtx.phi = Math.PI / 3.1;
    } else if (preset === 'front') {
        threeCtx.theta = 0;
        threeCtx.phi = Math.PI / 2.15;
    } else if (preset === 'side') {
        threeCtx.theta = Math.PI / 2;
        threeCtx.phi = Math.PI / 2.15;
    } else if (preset === 'top') {
        threeCtx.theta = 0;
        threeCtx.phi = 0.09;
    }
    threeCtx.zoomFactor = 1;
    update3DCameraPosition();
    render3DScene();
}

function render3DScene() {
    if (!threeCtx.initialized) return;
    threeCtx.renderer.render(threeCtx.scene, threeCtx.camera);
}

function create3DRollMesh(outerDiam, coreDiam, rollLength, isOverhang, tierIdx, isOverlap = false) {
    const group = new THREE.Group();
    const rOuter = Math.max(20, outerDiam / 2);
    const rCore = Math.min(rOuter - 4, Math.max(10, coreDiam / 2));

    const bodyGeo = new THREE.CylinderGeometry(rOuter, rOuter, rollLength, 32);
    const baseColor = isOverlap
        ? 0xe11d48
        : (isOverhang ? 0xf59e0b : (tierIdx % 2 === 0 ? 0x3b6fc4 : 0x2563eb));
    const bodyMat = new THREE.MeshLambertMaterial({ color: baseColor });
    group.add(new THREE.Mesh(bodyGeo, bodyMat));

    const coreGeo = new THREE.CylinderGeometry(rCore, rCore, rollLength + 3, 24);
    const coreMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    group.add(new THREE.Mesh(coreGeo, coreMat));

    const holeGeo = new THREE.CylinderGeometry(rCore * 0.78, rCore * 0.78, rollLength + 5, 20);
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
    group.add(new THREE.Mesh(holeGeo, holeMat));

    const edgesGeo = new THREE.EdgesGeometry(bodyGeo, 25);
    const edgesMat = new THREE.LineBasicMaterial({
        color: isOverlap ? 0x881337 : (isOverhang ? 0x92400e : 0x1e3a8a),
        transparent: true,
        opacity: 0.55
    });
    group.add(new THREE.LineSegments(edgesGeo, edgesMat));

    return group;
}

const defaultCreate3DRollMesh = create3DRollMesh;

function disposeObject3D(obj, seenGeos = new Set(), seenMats = new Set()) {
    if (!obj) return;
    if (obj.children && obj.children.length > 0) {
        for (let i = obj.children.length - 1; i >= 0; i--) {
            disposeObject3D(obj.children[i], seenGeos, seenMats);
        }
    }
    if (obj.geometry && typeof obj.geometry.dispose === 'function' && !seenGeos.has(obj.geometry)) {
        seenGeos.add(obj.geometry);
        obj.geometry.dispose();
    }
    if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(m => {
            if (m && typeof m.dispose === 'function' && !seenMats.has(m)) {
                seenMats.add(m);
                m.dispose();
            }
        });
    }
}

function drawSideViewCanvas(calc) {
    init3DViewer();
    if (!threeCtx.initialized) return;

    const container = document.getElementById('container3DView');
    if (container) {
        const cw = container.clientWidth || 320;
        const ch = container.clientHeight || 230;
        threeCtx.renderer.setSize(cw, ch);
        threeCtx.camera.aspect = cw / ch;
        threeCtx.camera.updateProjectionMatrix();
    }

    const group = threeCtx.palletGroup;
    const disposedGeos = new Set();
    const disposedMats = new Set();
    while (group.children.length > 0) {
        const child = group.children[0];
        group.remove(child);
        disposeObject3D(child, disposedGeos, disposedMats);
    }

    const palletDim = PALLET_DIMENSIONS[state.palletType];
    const pW = palletDim.w;
    const pH = palletDim.h;
    const palletWoodH = 145;
    const useInstanced = typeof THREE !== 'undefined'
        && typeof THREE.InstancedMesh === 'function'
        && create3DRollMesh === defaultCreate3DRollMesh;

    const woodMat = new THREE.MeshLambertMaterial({ color: 0xd97706 });
    const woodDarkMat = new THREE.MeshLambertMaterial({ color: 0xb45309 });

    const topBoardH = 22;
    const numBoards = 5;
    const boardDepth = (pH * 0.72) / numBoards;
    const boardStep = (pH - boardDepth) / (numBoards - 1);
    const blockH = palletWoodH - topBoardH;
    const skiPositionsZ = [-pH / 2 + 50, 0, pH / 2 - 50];

    if (useInstanced) {
        const dummy = new THREE.Object3D();
        const boardGeo = new THREE.BoxGeometry(pW, topBoardH, boardDepth);
        const boardsMesh = new THREE.InstancedMesh(boardGeo, woodMat, numBoards);
        for (let i = 0; i < numBoards; i++) {
            const zPos = -pH / 2 + boardDepth / 2 + i * boardStep;
            dummy.position.set(0, palletWoodH - topBoardH / 2, zPos);
            dummy.rotation.set(0, 0, 0);
            dummy.updateMatrix();
            boardsMesh.setMatrixAt(i, dummy.matrix);
        }
        boardsMesh.instanceMatrix.needsUpdate = true;
        group.add(boardsMesh);

        const skiGeo = new THREE.BoxGeometry(pW, blockH, 90);
        const skisMesh = new THREE.InstancedMesh(skiGeo, woodDarkMat, skiPositionsZ.length);
        skiPositionsZ.forEach((zPos, i) => {
            dummy.position.set(0, blockH / 2, zPos);
            dummy.rotation.set(0, 0, 0);
            dummy.updateMatrix();
            skisMesh.setMatrixAt(i, dummy.matrix);
        });
        skisMesh.instanceMatrix.needsUpdate = true;
        group.add(skisMesh);
    } else {
        const woodEdgeMat = new THREE.LineBasicMaterial({ color: 0x78350f, transparent: true, opacity: 0.4 });
        for (let i = 0; i < numBoards; i++) {
            const zPos = -pH / 2 + boardDepth / 2 + i * boardStep;
            const bGeo = new THREE.BoxGeometry(pW, topBoardH, boardDepth);
            const bMesh = new THREE.Mesh(bGeo, woodMat);
            bMesh.position.set(0, palletWoodH - topBoardH / 2, zPos);
            group.add(bMesh);

            const bEdges = new THREE.LineSegments(new THREE.EdgesGeometry(bGeo), woodEdgeMat);
            bEdges.position.copy(bMesh.position);
            group.add(bEdges);
        }
        skiPositionsZ.forEach(zPos => {
            const skiGeo = new THREE.BoxGeometry(pW, blockH, 90);
            const skiMesh = new THREE.Mesh(skiGeo, woodDarkMat);
            skiMesh.position.set(0, blockH / 2, zPos);
            group.add(skiMesh);
        });
    }

    const collidingIndices = new Set();
    if (calc.geometry && Array.isArray(calc.geometry.collisions)) {
        calc.geometry.collisions.forEach(pair => {
            collidingIndices.add(pair.i);
            collidingIndices.add(pair.j);
        });
    }

    const sheetPositionsY = [];
    const rollInstances = [];
    let sheetH = 0;


    if (state.orientation === 'vertical') {
        const pts = (calc.geometry.points || []).filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
        const rMm = calc.rawD / 2;
        const rollH = state.rollWidth;
        sheetH = calc.geometry.sheetHeight || 0;
        const previewTiers = calc.geometry.error ? (pts.length ? 1 : 0) : calc.effectiveTiers;
        let drawn = 0;
        for (let t = 0; t < previewTiers && drawn < MAX_PREVIEW_ROLLS; t++) {
            if (sheetH > 0) {
                sheetPositionsY.push(palletWoodH + t * (rollH + sheetH) + sheetH / 2);
            }
            const centerY = palletWoodH + t * (rollH + sheetH) + sheetH + rollH / 2;
            for (let idx = 0; idx < pts.length; idx++) {
                if (drawn >= MAX_PREVIEW_ROLLS) break;
                const pt = pts[idx];
                const isOverlap = collidingIndices.has(idx);
                const isOut = [rMm - pt.x, pt.x + rMm - pW, rMm - pt.y, pt.y + rMm - pH]
                    .some(mm => belowContact(0, mm));
                rollInstances.push({
                    x: pt.x - pW / 2,
                    y: centerY,
                    z: pt.y - pH / 2,
                    rotZ: 0,
                    rotX: 0,
                    isOut,
                    isOverlap,
                    tier: t
                });
                drawn++;
            }
        }
    } else if (!calc.geometry.error) {
        const { alongLength, pyramid, across, axial, sheetHeight, rise, layout } = calc.geometry;
        sheetH = sheetHeight || 0;
        const { w, h } = layout.rects[0];
        let drawn = 0;

        for (let t = 0; t < calc.effectiveTiers && drawn < MAX_PREVIEW_ROLLS; t++) {
            if (sheetH > 0 && (!pyramid || t === 0)) {
                sheetPositionsY.push(palletWoodH + (pyramid ? 0 : t * rise) + sheetH / 2);
            }
            const countAlongD = pyramid ? across - t : across;
            for (let d = 0; d < countAlongD && drawn < MAX_PREVIEW_ROLLS; d++) {
                for (let a = 0; a < axial && drawn < MAX_PREVIEW_ROLLS; a++, drawn++) {
                    const { x, y, z } = horizontalTierCenter(calc.geometry, t, d, a);
                    const isOut = [w / 2 - x, x + w / 2 - pW, h / 2 - y, y + h / 2 - pH]
                        .some(mm => belowContact(0, mm));
                    rollInstances.push({
                        x: x - pW / 2,
                        y: z,
                        z: y - pH / 2,
                        rotZ: alongLength ? Math.PI / 2 : 0,
                        rotX: alongLength ? 0 : Math.PI / 2,
                        isOut,
                        isOverlap: false,
                        tier: t
                    });
                }
            }
        }
    }

    if (useInstanced) {
        const dummy = new THREE.Object3D();
        if (sheetH > 0 && sheetPositionsY.length > 0) {
            const sGeo = new THREE.BoxGeometry(pW - 10, sheetH, pH - 10);
            const sMat = new THREE.MeshLambertMaterial({ color: 0xc29b61 });
            const sheetsMesh = new THREE.InstancedMesh(sGeo, sMat, sheetPositionsY.length);
            sheetPositionsY.forEach((sy, i) => {
                dummy.position.set(0, sy, 0);
                dummy.rotation.set(0, 0, 0);
                dummy.updateMatrix();
                sheetsMesh.setMatrixAt(i, dummy.matrix);
            });
            sheetsMesh.instanceMatrix.needsUpdate = true;
            group.add(sheetsMesh);
        }

        const n = rollInstances.length;
        if (n > 0) {
            const rOuter = Math.max(20, calc.rawD / 2);
            const rCore = Math.min(rOuter - 4, Math.max(10, calc.d_core / 2));
            const rollLen = state.rollWidth;
            const segOuter = n > 120 ? 14 : 28;
            const segCore = n > 120 ? 10 : 18;
            const segHole = n > 120 ? 8 : 14;

            const bodyGeo = new THREE.CylinderGeometry(rOuter, rOuter, rollLen, segOuter);
            const coreGeo = new THREE.CylinderGeometry(rCore, rCore, rollLen + 3, segCore);
            const holeGeo = new THREE.CylinderGeometry(rCore * 0.78, rCore * 0.78, rollLen + 5, segHole);

            const bodyMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
            const coreMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
            const holeMat = new THREE.MeshBasicMaterial({ color: 0x334155 });

            const bodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, n);
            const coreInst = new THREE.InstancedMesh(coreGeo, coreMat, n);
            const holeInst = new THREE.InstancedMesh(holeGeo, holeMat, n);

            const tmpColor = new THREE.Color();
            let overlapCount = 0;
            let overhangCount = 0;
            for (let i = 0; i < n; i++) {
                const inst = rollInstances[i];
                dummy.position.set(inst.x, inst.y, inst.z);
                dummy.rotation.set(inst.rotX, 0, inst.rotZ);
                dummy.updateMatrix();
                bodyInst.setMatrixAt(i, dummy.matrix);
                coreInst.setMatrixAt(i, dummy.matrix);
                holeInst.setMatrixAt(i, dummy.matrix);

                if (inst.isOverlap) {
                    tmpColor.setHex(0xe11d48);
                    overlapCount++;
                } else if (inst.isOut) {
                    tmpColor.setHex(0xf59e0b);
                    overhangCount++;
                } else {
                    tmpColor.setHex(inst.tier % 2 === 0 ? 0x3b6fc4 : 0x2563eb);
                }
                bodyInst.setColorAt(i, tmpColor);
            }
            bodyInst.instanceMatrix.needsUpdate = true;
            coreInst.instanceMatrix.needsUpdate = true;
            holeInst.instanceMatrix.needsUpdate = true;
            if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
            bodyInst.userData = { isRollBodies: true, rollCount: n, overlapCount, overhangCount };

            group.add(bodyInst);
            group.add(coreInst);
            group.add(holeInst);
        }
    } else {
        if (sheetH > 0 && sheetPositionsY.length > 0) {
            const sheetMat = new THREE.MeshLambertMaterial({ color: 0xc29b61 });
            sheetPositionsY.forEach(sy => {
                const sGeo = new THREE.BoxGeometry(pW - 10, sheetH, pH - 10);
                const sMesh = new THREE.Mesh(sGeo, sheetMat);
                sMesh.position.set(0, sy, 0);
                group.add(sMesh);
            });
        }
        rollInstances.forEach(inst => {
            const mesh = create3DRollMesh(calc.rawD, calc.d_core, state.rollWidth, inst.isOut, inst.tier, inst.isOverlap);
            if (inst.rotZ) mesh.rotation.z = inst.rotZ;
            if (inst.rotX) mesh.rotation.x = inst.rotX;
            mesh.position.set(inst.x, inst.y, inst.z);
            group.add(mesh);
        });
    }

    if (group.children.length) threeCtx.bounds = palletBounds(group);
    update3DCameraPosition();
    render3DScene();
}

function generateSchemeCardSVG(scheme) {
    const refPallet = PALLET_DIMENSIONS[scheme.pallet || '1200x800'] || { w: 1200, h: 800 };
    const vw = 210;
    const vh = 140;
    const pad = 10;
    const scale = Math.min((vw - pad * 2) / refPallet.w, (vh - pad * 2) / refPallet.h);
    const pw = refPallet.w * scale;
    const ph = refPallet.h * scale;
    const ox = (vw - pw) / 2;
    const oy = (vh - ph) / 2;
    const rPx = (scheme.maxDiam / 2) * scale;

    function svgNode(name, attributes) {
        const node = document.createElementNS('http://www.w3.org/2000/svg', name);
        for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
        return node;
    }
    const svg = svgNode('svg', { viewBox: '0 0 210 140', class: 'w-full h-28 mx-auto block' });
    svg.append(svgNode('rect', {
        x: ox.toFixed(1), y: oy.toFixed(1), width: pw.toFixed(1), height: ph.toFixed(1),
        fill: '#ffffff', stroke: '#1f4e79', 'stroke-width': '2.2'
    }));
    for (const pt of scheme.points) {
        svg.append(svgNode('circle', {
            cx: (ox + pt.nx * pw).toFixed(1), cy: (oy + pt.ny * ph).toFixed(1),
            r: Math.max(4, rPx - 0.6).toFixed(1), fill: '#4472c4', stroke: '#2f5597', 'stroke-width': '1.2'
        }));
    }
    return svg;
}

let lastSchemeCardsKey = '';

function buildSchemeCardsSignature() {
    return state.schemes.map(s => {
        const pts = s.isCustom && Array.isArray(s.points)
            ? s.points.map(p => `${Math.round(p.nx * 10000)}:${Math.round(p.ny * 10000)}`).join(';')
            : s.points.length;
        return `${s.id}:${s.title || ''}:${s.pallet || ''}:${s.shifted ? 1 : 0}:${s.maxDiam}:${pts}`;
    }).join(',');
}

function renderSchemeCards(force = false) {
    const container = document.getElementById('schemesGridContainer');
    if (!container) return;

    const schemesSig = buildSchemeCardsSignature();
    const renderKey = `${state.schemeFilter}|${state.palletType}|${state.orientation}|${state.activeSchemeId}|${state.rollDiam}|${state.rollGap}|${schemesSig}`;
    if (!force && renderKey === lastSchemeCardsKey && container.childElementCount > 0) {
        return;
    }
    lastSchemeCardsKey = renderKey;

    function element(tag, classes, text = '') {
        const node = document.createElement(tag);
        node.className = classes;
        node.textContent = text;
        return node;
    }

    const palletDim = PALLET_DIMENSIONS[state.palletType];
    const cards = document.createDocumentFragment();
    for (const scheme of state.schemes) {
        if (state.schemeFilter === 'standard' && !scheme.isStandard) continue;
        if (state.schemeFilter === 'custom' && !scheme.isCustom && scheme.isStandard) continue;
        const isActive = state.orientation === 'vertical' && state.activeSchemeId === scheme.id;
        const layout = inspectVerticalLayout(scheme, palletDim, state.rollDiam, state.rollGap);
        const overlaps = layout.collisions.length > 0;
        const overhang = hasPalletOverhang(layout);
        const isFit = layout.points.length > 0 && !overlaps && !overhang;
        const fitLabel = overlaps ? 'пересечение / зазоры' : overhang ? 'свес' : isFit ? 'в норме' : 'нет схемы';

        const card = element('div', 'scheme-card cursor-pointer rounded-xl border-2 p-3 flex flex-col justify-between bg-white relative '
            + (isActive ? 'active' : 'border-slate-200 hover:border-blue-300'));
        card.addEventListener('click', () => manualSelectScheme(scheme.id));
        if (scheme.isCustom) {
            const remove = element('button', 'absolute top-2 right-2 w-6 h-6 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center text-xs font-bold', '×');
            remove.type = 'button';
            remove.title = 'Удалить схему';
            remove.addEventListener('click', event => deleteCustomScheme(event, scheme.id));
            card.append(remove);
        }
        const heading = element('div', 'text-center mb-1.5');
        const diameter = element('div', 'text-xs text-slate-700 font-medium leading-tight', 'Диаметр до ');
        diameter.append(element('strong', 'font-extrabold text-slate-900', `${scheme.maxDiam} мм`));
        const count = scheme.points.length;
        const rolls = element('div', 'text-xs font-extrabold text-slate-900 leading-tight mt-0.5', `${count} ${pluralizeRolls(count)} `);
        rolls.append(element('span', 'font-normal text-slate-600', scheme.shifted ? 'с смещением' : 'без смещения'));
        heading.append(diameter, rolls);
        const preview = element('div', 'my-1 bg-slate-50/70 rounded-lg py-1');
        preview.append(generateSchemeCardSVG(scheme));
        const footer = element('div', 'mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px]');
        footer.append(
            element('span', 'mono font-medium text-slate-500', scheme.pallet || '1200×800'),
            element('span', 'px-1.5 py-0.5 rounded font-semibold ' + (isFit ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'), fitLabel)
        );
        card.append(heading, preview, footer);
        cards.append(card);
    }
    container.replaceChildren(cards);
}

function pluralizeRolls(n) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return 'рулон';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'рулона';
    return 'рулонов';
}

/***********************************************************************
 * 5. ОБНОВЛЕНИЕ ИНТЕРФЕЙСА И АВТОПОДБОР СХЕМЫ
 ***********************************************************************/
function autoSelectBestScheme() {
    const palletDim = PALLET_DIMENSIONS[state.palletType];
    const grossRollKg = calculateAll().grossWeightKg;
    const sheets = Number(state.useInterlayer);
    const oneTierHeight = Math.round(PALLET_HEIGHT_MM + state.rollWidth + sheets * state.interlayerThickMm);
    const candidates = state.schemes.map(scheme => ({
        scheme, layout: inspectVerticalLayout(scheme, palletDim, state.rollDiam, state.rollGap)
    })).filter(({ layout }) => layout.points.length && !layout.collisions.length
        && layout.points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)));
    const feasible = candidates.filter(({ layout }) => oneTierHeight <= state.maxHeightLimitMm
        && palletGrossKg(layout.points.length, grossRollKg, sheets) <= state.maxWeightLimitKg);
    const ranked = feasible.length ? feasible : candidates;
    ranked.sort((a, b) => Number(hasPalletOverhang(a.layout)) - Number(hasPalletOverhang(b.layout))
        || b.layout.points.length - a.layout.points.length
        || Number(b.scheme.pallet === state.palletType) - Number(a.scheme.pallet === state.palletType)
        || a.scheme.maxDiam - b.scheme.maxDiam);
    if (ranked.length) state.activeSchemeId = ranked[0].scheme.id;

    state.autoSelectScheme = true;
    const chk = document.getElementById('chkAutoScheme');
    if (chk) chk.checked = true;
}

function triggerOptimalScheme() {
    if (state.orientation !== 'vertical') {
        selectOrientation('vertical');
    }
    autoSelectBestScheme();
    updateUI();
}

function autoFitTiersToLimits() {
    const calc = calculateAll();
    const bestTiers = computeMaxAllowedTiers(calc);
    if (bestTiers > 0) {
        state.tiers = bestTiers;
        document.getElementById('inputTiers').value = bestTiers;
    }
    updateUI();
}

function renderPiecesInRoll(lengthMeters) {
    const el = document.getElementById('resPiecesInRoll');
    if (!el) return;
    const text = piecesLine(lengthMeters, state.printStepMm, state.printStreams);
    el.textContent = text;
    el.hidden = !text;
}

let pendingVisualCalc = null;
let last3DGeometryKey = '';
function build3DGeometryKey(calc) {
    const geom = calc && calc.geometry ? calc.geometry : {};
    const pts = Array.isArray(geom.points)
        ? geom.points.map(p => `${Math.round(p.x * 10)}:${Math.round(p.y * 10)}`).join(';')
        : '';
    const cols = Array.isArray(geom.collisions)
        ? geom.collisions.map(c => `${c.i}-${c.j}`).join(';')
        : '';
    const tierCounts = Array.isArray(geom.tierCounts) ? geom.tierCounts.join(',') : '';
    const c3d = typeof document !== 'undefined' ? document.getElementById('container3DView') : null;
    const cw = c3d ? (c3d.clientWidth || 0) : 0;
    const ch = c3d ? (c3d.clientHeight || 0) : 0;
    return [
        state.palletType,
        state.orientation,
        state.horizStackType,
        state.activeSchemeId,
        calc.rawD,
        calc.d_core,
        state.rollWidth,
        state.rollGap,
        calc.effectiveTiers,
        state.useInterlayer,
        state.interlayerThickMm,
        geom.alongLength ? 1 : 0,
        geom.pyramid ? 1 : 0,
        calc.totalHeightMm,
        geom.error || '',
        tierCounts,
        cw,
        ch,
        pts,
        cols
    ].join('|');
}
function flushHeavyVisuals() {
    const calc = pendingVisualCalc;
    if (!calc) return;
    pendingVisualCalc = null;
    drawTopViewCanvas(calc);
    const geomKey = build3DGeometryKey(calc);
    if (geomKey !== last3DGeometryKey || !threeCtx.initialized) {
        last3DGeometryKey = geomKey;
        drawSideViewCanvas(calc);
    }
    renderSchemeCards();
    fillPrintCard(calc);
}
const heavyVisualDraw = frameDraw(flushHeavyVisuals);

function scheduleHeavyVisuals(calc) {
    pendingVisualCalc = calc;
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        heavyVisualDraw.request();
    } else {
        flushHeavyVisuals();
    }
}

function updateBatchCalculationUI(calc, maxAllowedTiers) {
    const batch = computeBatch(calc, maxAllowedTiers);
    const totalRollsNeeded = batch.totalRollsNeeded;
    const rollsPerPallet = batch.rollsPerPallet;
    const totalPallets = batch.totalPallets;
    const fullPallets = batch.fullPallets;
    const remainderRolls = batch.remainderRolls;

    document.getElementById('batchActualNetKg').textContent = `${batch.actualNetKg.toFixed(1)} кг нетто (${Math.round(batch.actualLengthM * calc.layers * (state.rollWidth / 1000)).toLocaleString('ru-RU')} м²)`;
    document.getElementById('batchTotalRolls').textContent = totalRollsNeeded.toLocaleString('ru-RU');
    document.getElementById('batchTotalLengthSub').textContent = `${Math.round(batch.actualLengthM).toLocaleString('ru-RU')} пог. м`;

    document.getElementById('batchTotalPallets').textContent = batch.canPack ? totalPallets.toLocaleString('ru-RU') : '—';
    if (!batch.canPack) {
        document.getElementById('batchFullPalletsBreakdown').textContent = batch.reason;
    } else if (remainderRolls > 0 && fullPallets > 0) {
        document.getElementById('batchFullPalletsBreakdown').textContent = `${fullPallets} полн. + 1 неполн.`;
    } else if (remainderRolls > 0 && fullPallets === 0) {
        document.getElementById('batchFullPalletsBreakdown').textContent = `1 неполная паллета`;
    } else {
        document.getElementById('batchFullPalletsBreakdown').textContent = `${fullPallets} полных (по ${rollsPerPallet} шт)`;
    }

    if (remainderRolls === 0 && totalPallets > 0) {
        document.getElementById('batchLastPalletRolls').textContent = `Полная (${rollsPerPallet} шт)`;
    } else if (remainderRolls > 0) {
        document.getElementById('batchLastPalletRolls').textContent = `${remainderRolls} из ${rollsPerPallet} рул. (${batch.lastPalletTiers} яр.)`;
    } else {
        document.getElementById('batchLastPalletRolls').textContent = `—`;
    }
    document.getElementById('batchLastPalletSpecs').textContent = batch.canPack
        ? `Вес: ${Math.round(batch.lastPalletGrossKg)} кг | Выс: ${batch.lastPalletHeightMm} мм` : '—';

    document.getElementById('batchTotalGrossKg').textContent = batch.canPack
        ? Math.round(batch.totalBatchGrossKg).toLocaleString('ru-RU') : '—';
    const imprSuffix = state.printStepMm > 0 ? ` | Отт: ${batch.actualImpressionsWhole.toLocaleString('ru-RU')}` : '';
    document.getElementById('batchConsumablesSub').textContent = batch.canPack
        ? `Шпуль: ${totalRollsNeeded} шт | Листов: ${batch.totalSheetsAllPallets} л.${imprSuffix}` : '—';
    document.getElementById('btnSaveComparison').disabled = !batch.canPack;
    renderComparison(calc, batch);
}

function updateUI(skipLengthInputSync = false, skipWeightInputSync = false) {
    if (state.autoSelectScheme && state.orientation === 'vertical') {
        autoSelectBestScheme();
    }

    let calc = calculateAll();

    const pyramidHintEl = document.getElementById('pyramidLimitHint');
    if (state.orientation === 'horizontal' && state.horizStackType === 'pyramid') {
        if (pyramidHintEl) {
            pyramidHintEl.classList.remove('hidden');
            document.getElementById('lblMaxPyramidTiers').textContent = calc.maxPyramidTiers;
        }
        if (calc.maxPyramidTiers > 0 && state.tiers > calc.maxPyramidTiers) {
            state.tiers = calc.maxPyramidTiers;
            document.getElementById('inputTiers').value = state.tiers;
            calc = calculateAll();
        }
    } else if (pyramidHintEl) {
        pyramidHintEl.classList.add('hidden');
    }

    const inputRollLengthEl = document.getElementById('inputRollLength');
    if (!skipLengthInputSync && inputRollLengthEl && document.activeElement !== inputRollLengthEl) {
        inputRollLengthEl.value = Math.round(calc.lengthMeters * 1000) / 1000;
    }

    const inputTargetNetWeightEl = document.getElementById('inputTargetNetWeight');
    if (!skipWeightInputSync && inputTargetNetWeightEl && document.activeElement !== inputTargetNetWeightEl) {
        inputTargetNetWeightEl.value = calc.netWeightKg.toFixed(2);
    }

    const inputRollDiamEl = document.getElementById('inputRollDiam');
    if (inputRollDiamEl) {
        inputRollDiamEl.min = minRollDiameter();
        inputRollDiamEl.max = MAX_ROLL_DIAMETER;
        if (document.activeElement !== inputRollDiamEl) inputRollDiamEl.value = calc.rawD;
    }

    const sliderRollDiamEl = document.getElementById('sliderRollDiam');
    if (sliderRollDiamEl) {
        sliderRollDiamEl.min = minRollDiameter();
        sliderRollDiamEl.max = MAX_ROLL_DIAMETER;
        sliderRollDiamEl.value = calc.rawD;
    }
    buildDiameterScaleTicks();
    updateDiameterSliderVisual(calc.rawD);
    const lengthWarning = document.getElementById('rollLengthLimitWarning');
    if (lengthWarning) {
        lengthWarning.textContent = lengthLimitWarning;
        lengthWarning.hidden = !lengthLimitWarning;
    }

    document.getElementById('lblCoreOuterDiam').textContent = `${calc.d_core} мм`;
    const singleCoreEl = document.getElementById('lblSingleCoreWeight');
    if (singleCoreEl) singleCoreEl.textContent = `${calc.coreWeightKg.toFixed(2)} кг`;

    const coatTotalEl = document.getElementById('coatTotal');
    if (coatTotalEl) {
        const extraGsm = dryCoatMass();
        const addedKg = (extraGsm * calc.areaSqM) / 1000;
        let increment = 0;
        const terms = [coatNumber(state.thicknessMicrons)];
        for (const i of activeCoats()) {
            const um = state['coatUm' + i];
            increment += um;
            terms.push(coatNumber(um));
            const delta = document.getElementById('coatDelta' + i);
            if (delta) delta.textContent = '+' + coatNumber(increment) + ' мкм';
        }
        coatTotalEl.textContent = 'Полотно: ' + terms.join(' + ') + ' = ' + coatNumber(calc.h_um) + ' мкм' +
            (state.weighCoats
                ? '\nМасса покрытий: +' + formatCoatMassKg(addedKg) + ' кг (+' + coatNumber(extraGsm) + ' г/м²)'
                : '');
    }
    const effThickEl = document.getElementById('lblEffectiveThickness');
    if (effThickEl) {
        effThickEl.textContent = calc.layers > 1
            ? `В витке: ${coatNumber(calc.effective_h_um)} мкм (${calc.layers}×${coatNumber(calc.h_um)})`
            : `В витке: ${coatNumber(calc.h_um)} мкм`;
    }

    document.getElementById('resRollArea').textContent = calc.areaSqM.toFixed(1);
    const layerBadge = calc.layers > 1 ? ` ×${calc.layers}сл` : '';
    document.getElementById('resRollSpecSub').textContent = `${state.rollWidth}мм × ${coatNumber(calc.h_um)}мкм${layerBadge}`;

    document.getElementById('resRollLength').textContent = formatRollMeters(calc.lengthMeters);

    const impLabelEl = document.getElementById('resRollImpressionsLabel');
    const impValEl = document.getElementById('resRollImpressions');
    const detImpEl = document.getElementById('detPalletImpressions');

    if (state.printStepMm > 0) {
        const streamTag = state.printStreams > 1 ? ` ×${state.printStreams}р` : '';
        if (impLabelEl) impLabelEl.textContent = `Оттисков (${state.printStepMm}мм${streamTag}):`;
        if (impValEl) {
            const exact = calc.impPerRoll.exactCount.toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
            impValEl.textContent = `${calc.impPerRoll.wholeCount.toLocaleString('ru-RU')} шт (${exact})`;
        }
        if (detImpEl) {
            detImpEl.textContent = `${calc.totalPalletImpressionsWhole.toLocaleString('ru-RU')} шт (${Math.round(calc.totalPalletImpressionsExact).toLocaleString('ru-RU')} точн.)`;
        }
    } else {
        if (impLabelEl) impLabelEl.textContent = `Витков намотки:`;
        if (impValEl) impValEl.textContent = `${calc.turnsCount.toLocaleString('ru-RU')} вит.`;
        if (detImpEl) detImpEl.textContent = `Шаг печати не задан`;
    }

    renderPiecesInRoll(calc.lengthMeters);

    document.getElementById('resRollNetWeightMain').textContent = calc.netWeightKg.toFixed(2);
    document.getElementById('resRollGrossWeight').textContent = calc.grossWeightKg.toFixed(2);
    document.getElementById('resRollCoreSub').textContent = `${calc.coreWeightKg.toFixed(2)} кг`;

    document.getElementById('resTotalRolls').textContent = calc.totalRollsOnPallet;
    const rollBreakdown = calc.geometry.pyramid ? `пирамида ${calc.effectiveTiers} яр.`
        : `${calc.rollsPerTier} шт × ${calc.effectiveTiers} яр.`;
    document.getElementById('resRollsBreakdown').textContent = rollBreakdown
        + (!calc.geometry.error && hasPalletOverhang(calc.geometry) ? ' · условная вместимость, свес' : '');

    document.getElementById('resPalletGrossWeight').textContent = Math.round(calc.totalPalletGrossWeight).toLocaleString('ru-RU');
    document.getElementById('resPalletTotalArea').textContent = `${Math.round(calc.totalPalletArea).toLocaleString('ru-RU')} м²`;

    document.getElementById('lblSheetsPerPallet').textContent = `${calc.sheetsPerPallet} шт`;
    document.getElementById('lblPackagingTotalAdd').textContent = `+${calc.packagingAddWeightKg.toFixed(1)} кг`;

    const isHeightOver = calc.totalHeightMm > state.maxHeightLimitMm;
    const isWeightOver = calc.totalPalletGrossWeight > state.maxWeightLimitKg;
    const maxAllowedTiers = computeMaxAllowedTiers(calc);
    const inputTiers = document.getElementById('inputTiers');
    inputTiers.max = Math.max(1, maxAllowedTiers);
    const limitsBox = document.getElementById('palletLimitsStatusBox');
    const limitsText = document.getElementById('palletLimitsStatusText');
    const limitsHint = document.getElementById('palletLimitsMaxTiersHint');

    if (isHeightOver || isWeightOver || maxAllowedTiers === 0 || calc.effectiveTiers > maxAllowedTiers) {
        limitsBox.className = 'text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-800 border border-rose-300 flex items-center justify-between';
        const reasons = [];
        if (isHeightOver) reasons.push(`Высота ${calc.totalHeightMm} > ${state.maxHeightLimitMm} мм`);
        if (isWeightOver) reasons.push(`Вес ${Math.round(calc.totalPalletGrossWeight)} > ${state.maxWeightLimitKg} кг`);
        limitsText.textContent = [
            reasons.length ? `⚠ Превышение: ${reasons.join(', ')}` : '',
            maxAllowedTiers === 0 ? calc.geometry.error || NO_VALID_TIERS : ''
        ].filter(Boolean).join(' ');
    } else {
        limitsBox.className = 'text-[11px] font-medium px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center justify-between';
        limitsText.textContent = `✓ Высота (${calc.totalHeightMm} мм) и вес (${Math.round(calc.totalPalletGrossWeight)} кг) в норме`;
    }
    limitsHint.textContent = maxAllowedTiers > 0 ? `Макс: ${maxAllowedTiers} яр.` : 'Макс: —';

    document.getElementById('detTotalArea').textContent = `${calc.totalPalletArea.toFixed(1)} м²`;
    document.getElementById('detTotalLength').textContent = `${Math.round(calc.totalPalletLength).toLocaleString('ru-RU')} пог. м`;
    document.getElementById('detPalletNetWeight').textContent = `${calc.totalPalletNetWeight.toFixed(1)} кг`;
    document.getElementById('detTareWeight').textContent = `${calc.totalTareWeight.toFixed(1)} кг`;

    const palletDim = PALLET_DIMENSIONS[state.palletType];
    document.getElementById('lblCanvasPalletDim').textContent = palletDim.name;

    // B-05 + 3 visually distinct palletizing status states (valid / conditional / blocked)
    const batchStatus = computeBatch(calc);
    const hasOverlapDraft = state.orientation === 'vertical'
        && Boolean(calc.geometry.collisions && calc.geometry.collisions.length > 0);
    const hasOverhang = !calc.geometry.error && hasPalletOverhang(calc.geometry);
    const palletStatus = !batchStatus.canPack ? 'blocked' : (hasOverhang ? 'conditional' : 'valid');

    const kpiCard = document.getElementById('kpiPalletCard');
    const kpiBadge = document.getElementById('badgePalletKpiStatus');
    const kpiReason = document.getElementById('resPalletBlockReason');
    if (kpiCard) kpiCard.setAttribute('data-pallet-status', palletStatus);
    if (kpiBadge) {
        kpiBadge.setAttribute('data-status', palletStatus);
        kpiBadge.textContent = palletStatus === 'blocked'
            ? 'Заблокировано'
            : (palletStatus === 'conditional' ? 'Условно · свес' : 'Допустимо');
    }
    if (kpiReason) {
        if (palletStatus === 'blocked') {
            const shortReasons = [];
            if (hasOverlapDraft) shortReasons.push('Пересечение рулонов · черновик');
            else if (calc.geometry.error) shortReasons.push(calc.geometry.error);
            if (isHeightOver) shortReasons.push(`Высота ${calc.totalHeightMm} > ${state.maxHeightLimitMm} мм`);
            if (isWeightOver) shortReasons.push(`Вес ${Math.round(calc.totalPalletGrossWeight)} > ${state.maxWeightLimitKg} кг`);
            if (!shortReasons.length && batchStatus.reason) shortReasons.push(batchStatus.reason);
            kpiReason.setAttribute('data-status', 'blocked');
            kpiReason.textContent = shortReasons.join(' · ');
            kpiReason.hidden = false;
        } else if (palletStatus === 'conditional') {
            kpiReason.setAttribute('data-status', 'conditional');
            kpiReason.textContent = 'Условная вместимость со свесом';
            kpiReason.hidden = false;
        } else {
            kpiReason.textContent = '';
            kpiReason.hidden = true;
        }
    }

    // B-04: Explicit 3D draft status and height label separation (never mix empty pallet 145 mm with drawn draft)
    const badge3D = document.getElementById('badge3DStatus');
    const dot3D = document.getElementById('dot3DStatus');
    const heightLbl = document.getElementById('lblTotalPalletHeight');
    if (hasOverlapDraft) {
        const draftHeightMm = Math.round(145 + (calc.geometry.sheetHeight || 0) + state.rollWidth);
        if (heightLbl) heightLbl.textContent = `Черновик (1 яр.): ${draftHeightMm} мм`;
        if (badge3D) {
            badge3D.textContent = 'Недопустимый черновик';
            badge3D.setAttribute('data-status', 'blocked');
            badge3D.hidden = false;
        }
        if (dot3D) dot3D.className = 'inline-block w-2 h-2 rounded-full bg-rose-600';
    } else if (calc.geometry.error) {
        if (heightLbl) heightLbl.textContent = 'Пустой поддон: 145 мм';
        if (badge3D) {
            badge3D.textContent = 'Укладка недопустима';
            badge3D.setAttribute('data-status', 'blocked');
            badge3D.hidden = false;
        }
        if (dot3D) dot3D.className = 'inline-block w-2 h-2 rounded-full bg-rose-600';
    } else if (palletStatus === 'blocked') {
        if (heightLbl) heightLbl.textContent = `Высота: ${calc.totalHeightMm} мм`;
        if (badge3D) {
            badge3D.textContent = 'Превышен лимит';
            badge3D.setAttribute('data-status', 'blocked');
            badge3D.hidden = false;
        }
        if (dot3D) dot3D.className = 'inline-block w-2 h-2 rounded-full bg-rose-600';
    } else if (palletStatus === 'conditional') {
        if (heightLbl) heightLbl.textContent = `Высота: ${calc.totalHeightMm} мм`;
        if (badge3D) {
            badge3D.textContent = 'Условно · свес';
            badge3D.setAttribute('data-status', 'conditional');
            badge3D.hidden = false;
        }
        if (dot3D) dot3D.className = 'inline-block w-2 h-2 rounded-full bg-amber-500';
    } else {
        if (heightLbl) heightLbl.textContent = `Высота: ${calc.totalHeightMm} мм`;
        if (badge3D) {
            badge3D.textContent = '';
            badge3D.hidden = true;
        }
        if (dot3D) dot3D.className = 'inline-block w-2 h-2 rounded-full bg-blue-600';
    }

    // B-02: Keep informational pyramid legend directly on the 2D drawing, NOT in warning banner / summary warnings
    const pyramidLegend = document.getElementById('legendPyramidTopTier');
    if (pyramidLegend) {
        pyramidLegend.classList.toggle('hidden', !(calc.geometry.pyramid && calc.effectiveTiers > 1));
    }

    const layoutMessages = palletGeometryMessages(calc.geometry);
    if (calc.totalRollsOnPallet > MAX_PREVIEW_ROLLS) {
        layoutMessages.push(`Предпросмотр ограничен ${MAX_PREVIEW_ROLLS} рулонами. Расчёт показан для полной паллеты.`);
    }
    const banner = document.getElementById('overhangWarningBanner');
    banner.classList.toggle('hidden', !layoutMessages.length);
    document.getElementById('overhangWarningText').textContent = layoutMessages.join(' ');
    const pickOptimalBtn = document.getElementById('btnPickOptimalScheme');
    if (pickOptimalBtn) {
        pickOptimalBtn.classList.toggle('hidden', state.orientation !== 'vertical');
    }

    const activeScheme = state.schemes.find(s => s.id === state.activeSchemeId) || state.schemes[0];
    if (state.orientation === 'vertical' && activeScheme) {
        document.getElementById('badgeActiveSchemeName').textContent = `${activeScheme.title} (${activeScheme.points.length} шт/ярус)`;
    } else {
        document.getElementById('badgeActiveSchemeName').textContent = `Горизонтальная укладка (${calc.rollsPerTier} шт в нижнем ярусе)`;
    }

    updateBatchCalculationUI(calc, maxAllowedTiers);
    scheduleHeavyVisuals(calc);
    if (typeof window !== 'undefined' && window.SHEPAX_ROLLS_UI && typeof window.SHEPAX_ROLLS_UI.syncQuickBar === 'function') {
        window.SHEPAX_ROLLS_UI.syncQuickBar();
    }
}

/***********************************************************************
 * 6. ОБРАБОТЧИКИ СОБЫТИЙ И ПЕРЕКЛЮЧАТЕЛИ
 ***********************************************************************/
function setLengthAndRecalcDiam(lengthMetersVal, skipLengthInputSync = false, skipWeightInputSync = false, deferLimitAdjustment = false) {
    let L = Number(lengthMetersVal);
    if (!(L > 0)) L = 0;
    const d_core = state.coreInnerDiam + 2 * (state.coreWall > 0 ? state.coreWall : 0);
    const effective_h_um = webThickness() * Math.max(1, state.windingLayers);
    const minD = minRollDiameter();
    let preciseD = clampRollDiameter(state.rollDiam || minD);
    let capped = false;
    let warning = '';
    if (L > 0 && effective_h_um > 0) {
        const newD = Math.sqrt((4 * effective_h_um * L) / Math.PI + d_core * d_core);
        if (deferLimitAdjustment && (newD < minD || newD > MAX_ROLL_DIAMETER)) return;
        const roundedD = Math.round(newD * 10) / 10;
        preciseD = clampRollDiameter(roundedD);
        capped = newD < minD || newD > MAX_ROLL_DIAMETER;
        if (capped) {
            preciseD = clampRollDiameter(newD);
            L = filmLengthMeters(preciseD, d_core, effective_h_um);
            const boundary = newD < minD ? 'минимальном' : 'максимальном';
            warning = `Заданный метраж невозможно сохранить. При ${boundary} диаметре ${preciseD} мм метраж составляет ${formatRollMeters(L)} пог. м.`;
        }
    }
    state.exactLockedLength = L > 0 ? L : null;
    lengthLimitWarning = warning;
    state.rollLength = L;
    state.rollDiam = preciseD;
    document.getElementById('inputRollDiam').value = preciseD;
    const lenEl = document.getElementById('inputRollLength');
    if (lenEl && (!skipLengthInputSync || capped)) {
        lenEl.value = Math.round(L * 1000) / 1000;
    }
    if (capped) document.getElementById('inputTargetNetWeight').value = calculateAll().netWeightKg.toFixed(2);
    updateUI(skipLengthInputSync && !capped, skipWeightInputSync && !capped);
}

function setNetWeightAndRecalc(targetNetKg) {
    const m_net = Number(targetNetKg);
    const h_um = positiveOr(state.thicknessMicrons, 0);
    const layers = Math.max(1, state.windingLayers);
    const B = positiveOr(state.rollWidth, 0);
    const rho = positiveOr(state.density, 0);
    if (!(m_net > 0) || !(h_um > 0) || !(B > 0) || !(rho > 0)) return;
    const requiredLengthM = (m_net * 1000000) / (B * layers * (h_um * rho + dryCoatMass()));
    setLengthAndRecalcDiam(requiredLengthM, false, true);
}

function setPrintStep(stepVal) {
    const step = parseUserNumber(stepVal);
    if (!Number.isFinite(step)) return;
    state.printStepMm = Math.max(0, step);
    const el = document.getElementById('inputPrintStepMm');
    if (el) el.value = state.printStepMm;
    updateUI();
}

function selectPrintStreams(streamsCount) {
    const streams = parseUserNumber(streamsCount);
    if (!Number.isSafeInteger(streams)) return;
    state.printStreams = Math.max(1, Math.min(12, streams));
    for (let n = 1; n <= 12; n++) {
        const btn = document.getElementById('btnStreams_' + n);
        if (!btn) continue;
        btn.className = n === state.printStreams
            ? 'py-0.5 rounded font-semibold bg-sky-600 text-white text-[11px] cursor-pointer'
            : 'py-0.5 rounded font-medium text-slate-600 hover:text-slate-900 text-[11px] cursor-pointer';
    }
    updateUI();
}

function selectWindingLayers(layersCount) {
    state.windingLayers = layersCount;
    [1, 2, 4].forEach(n => {
        const btn = document.getElementById('btnLayers_' + n);
        if (!btn) return;
        if (n === layersCount) {
            btn.className = 'p-2 rounded-lg border-2 border-blue-600 bg-blue-50/70 text-center transition cursor-pointer';
        } else {
            btn.className = 'p-2 rounded-lg border-2 border-slate-200 bg-white hover:bg-slate-50 text-center transition cursor-pointer';
        }
    });

    if (state.lockMode === 'length') {
        const targetLen = state.exactLockedLength || state.rollLength;
        setLengthAndRecalcDiam(targetLen, true);
    } else {
        state.exactLockedLength = null;
        updateUI();
    }
}

function setQuickBatchOrder(val, unit) {
    state.batchOrderValue = val;
    state.batchOrderUnit = unit;
    document.getElementById('inputBatchValue').value = val;
    document.getElementById('selectBatchUnit').value = unit;
    updateUI();
}

function setQuickLength(meters) {
    setLengthAndRecalcDiam(meters, false);
}

function setCalcLockMode(mode) {
    state.lockMode = mode;
    if (mode === 'length' && state.exactLockedLength === null) {
        state.exactLockedLength = state.rollLength;
    }
    const btnLen = document.getElementById('btnLockLength');
    const btnDiam = document.getElementById('btnLockDiam');
    if (mode === 'length') {
        btnLen.className = 'px-2 py-0.5 rounded-md font-semibold bg-blue-600 text-white transition cursor-pointer';
        btnDiam.className = 'px-2 py-0.5 rounded-md font-medium text-slate-600 hover:text-slate-900 transition cursor-pointer';
    } else {
        btnDiam.className = 'px-2 py-0.5 rounded-md font-semibold bg-blue-600 text-white transition cursor-pointer';
        btnLen.className = 'px-2 py-0.5 rounded-md font-medium text-slate-600 hover:text-slate-900 transition cursor-pointer';
    }
}

function setRollGap(gapVal) {
    state.rollGap = Math.max(0, gapVal);
    document.getElementById('inputRollGap').value = state.rollGap;
    updateUI();
}

function setQuickDiam(val) {
    acceptRollDiameter(val);
    document.getElementById('inputRollDiam').value = state.rollDiam;
    updateUI();
}

function setThickness(val) {
    state.thicknessMicrons = val;
    document.getElementById('inputThickness').value = val;
    if (state.lockMode === 'length') {
        const targetLen = state.exactLockedLength || state.rollLength;
        setLengthAndRecalcDiam(targetLen, true);
    } else {
        acceptRollDiameter(state.rollDiam);
        updateUI();
    }
}

function setWidth(val) {
    state.rollWidth = val;
    document.getElementById('inputWidth').value = val;
    updateUI();
}

function selectCore(innerMm) {
    state.coreInnerDiam = innerMm;
    if (innerMm === 152 && state.coreWall === 8) {
        state.coreWall = 12;
        document.getElementById('inputCoreWall').value = 12;
    } else if (innerMm === 76 && state.coreWall === 12) {
        state.coreWall = 8;
        document.getElementById('inputCoreWall').value = 8;
    }

    const btn76 = document.getElementById('btnCore76');
    const btn152 = document.getElementById('btnCore152');
    if (innerMm === 76) {
        btn76.className = 'flex items-center justify-between p-3 rounded-xl border-2 border-blue-600 bg-blue-50/70 text-left transition cursor-pointer';
        btn152.className = 'flex items-center justify-between p-3 rounded-xl border-2 border-slate-200 bg-white hover:bg-slate-50 text-left transition cursor-pointer';
    } else {
        btn152.className = 'flex items-center justify-between p-3 rounded-xl border-2 border-blue-600 bg-blue-50/70 text-left transition cursor-pointer';
        btn76.className = 'flex items-center justify-between p-3 rounded-xl border-2 border-slate-200 bg-white hover:bg-slate-50 text-left transition cursor-pointer';
    }

    if (state.lockMode === 'length') {
        const targetLen = state.exactLockedLength || state.rollLength;
        setLengthAndRecalcDiam(targetLen, true);
    } else {
        acceptRollDiameter(state.rollDiam);
        updateUI();
    }
}

function selectPallet(palletKey) {
    state.palletType = palletKey;
    const pInfo = PALLET_DIMENSIONS[palletKey];
    if (pInfo && pInfo.defaultWeight) {
        state.palletWoodWeight = pInfo.defaultWeight;
        document.getElementById('inputPalletWeight').value = pInfo.defaultWeight;
    }
    ['1200x800', '1100x1200', '1200x1200'].forEach(k => {
        const btn = document.getElementById('btnPallet_' + k);
        if (k === palletKey) {
            btn.className = 'pallet-btn p-2.5 rounded-xl border-2 border-blue-600 bg-blue-50/70 text-center transition cursor-pointer';
        } else {
            btn.className = 'pallet-btn p-2.5 rounded-xl border-2 border-slate-200 bg-white hover:bg-slate-50 text-center transition cursor-pointer';
        }
    });
    updateUI();
}

function selectOrientation(orient) {
    state.orientation = orient;
    const btnV = document.getElementById('btnOrient_vertical');
    const btnH = document.getElementById('btnOrient_horizontal');
    const horizPanel = document.getElementById('horizOptionsPanel');

    if (orient === 'vertical') {
        btnV.className = 'p-3 rounded-xl border-2 border-blue-600 bg-blue-50/70 text-left flex items-center gap-2.5 transition cursor-pointer';
        btnH.className = 'p-3 rounded-xl border-2 border-slate-200 bg-white hover:bg-slate-50 text-left flex items-center gap-2.5 transition cursor-pointer';
        horizPanel.classList.add('hidden');
    } else {
        btnH.className = 'p-3 rounded-xl border-2 border-blue-600 bg-blue-50/70 text-left flex items-center gap-2.5 transition cursor-pointer';
        btnV.className = 'p-3 rounded-xl border-2 border-slate-200 bg-white hover:bg-slate-50 text-left flex items-center gap-2.5 transition cursor-pointer';
        horizPanel.classList.remove('hidden');
    }
    updateUI();
}

function changeTiers(delta) {
    const allowed = computeMaxAllowedTiers(calculateAll());
    if (!allowed) return;
    const next = Math.max(1, Math.min(allowed, state.tiers + delta));
    state.tiers = next;
    document.getElementById('inputTiers').value = next;
    updateUI();
}

function manualSelectScheme(schemeId) {
    state.activeSchemeId = schemeId;
    state.autoSelectScheme = false;
    document.getElementById('chkAutoScheme').checked = false;
    if (state.orientation !== 'vertical') {
        selectOrientation('vertical');
    } else {
        updateUI();
    }
}

function setSchemeFilter(filterKey) {
    state.schemeFilter = filterKey;
    ['all', 'standard', 'custom'].forEach(k => {
        const btn = document.getElementById('tabFilter' + k.charAt(0).toUpperCase() + k.slice(1));
        if (k === filterKey) {
            btn.className = 'px-2.5 py-1 rounded-md bg-white text-slate-800 shadow-sm cursor-pointer';
        } else {
            btn.className = 'px-2.5 py-1 rounded-md text-slate-600 hover:text-slate-900 cursor-pointer';
        }
    });
    renderSchemeCards();
}

function deleteCustomScheme(ev, schemeId) {
    ev.stopPropagation();
    state.schemes = state.schemes.filter(s => s.id !== schemeId);
    saveCustomSchemesToStorage();
    if (state.activeSchemeId === schemeId) {
        state.activeSchemeId = state.schemes[0].id;
    }
    updateUI();
}

/***********************************************************************
 * 7. ИНТЕРАКТИВНЫЙ КОНСТРУКТОР СВОИХ СХЕМ УКЛАДКИ
 ***********************************************************************/
const MAX_CUSTOM_SCHEME_POINTS = 128;

function allowCustomPointCount(count) {
    if (count <= MAX_CUSTOM_SCHEME_POINTS) return true;
    const message = document.getElementById('modalValidationMsg');
    message.textContent = 'Для сохранения пользовательской схемы допустимо не более 128 точек.';
    message.className = 'text-xs text-rose-600 font-semibold';
    return false;
}

let modalPointsMm = [];
let draggingPointIdx = -1;
const modalTouchDraw = frameDraw(() => {
    syncSelectedRollInputs();
    drawModalEditorCanvas();
});
let selectedModalPointIdx = 0;
let activeSnapGuides = [];

const modalSnapSettings = {
    snapToEdges: true,
    snapToRolls: true,
    clampInside: false
};

function updateModalSnapSettings() {
    const chkEdges = document.getElementById('chkModalSnapEdges');
    const chkRolls = document.getElementById('chkModalSnapRolls');
    const chkClamp = document.getElementById('chkModalClampInside');
    if (chkEdges) modalSnapSettings.snapToEdges = chkEdges.checked;
    if (chkRolls) modalSnapSettings.snapToRolls = chkRolls.checked;
    if (chkClamp) modalSnapSettings.clampInside = chkClamp.checked;

    if (modalSnapSettings.clampInside) {
        clampAllModalRollsInside();
    }
    drawModalEditorCanvas();
}

function clampAllModalRollsInside() {
    const palletKey = document.getElementById('modalPalletType').value;
    const pDim = PALLET_DIMENSIONS[palletKey];
    const maxD = Math.max(80, parseUserNumber(document.getElementById('modalMaxDiam').value) || 250);
    const r = maxD / 2;
    modalPointsMm = modalPointsMm.map(p => ({
        x: Math.max(r, Math.min(pDim.w - r, p.x)),
        y: Math.max(r, Math.min(pDim.h - r, p.y))
    }));
}

function setModalFormulaPreset(formulaStr, patternType) {
    document.getElementById('modalRowsInput').value = formulaStr;
    if (patternType) {
        document.getElementById('modalPatternType').value = patternType;
    }
    generateModalPointsFromFormula();
}

function openCustomModalFromCurrent() {
    const modal = document.getElementById('customSchemeModal');
    modal.classList.remove('hidden');

    const currentScheme = state.schemes.find(s => s.id === state.activeSchemeId) || state.schemes[0];
    document.getElementById('modalPalletType').value = state.palletType;
    document.getElementById('modalMaxDiam').value = Math.round(state.rollDiam);
    document.getElementById('modalSchemeTitle').value = `До ${Math.round(state.rollDiam)} мм — своя схема`;

    const pDim = PALLET_DIMENSIONS[state.palletType];
    if (currentScheme) {
        modalPointsMm = getActualRollPositionsMm(currentScheme, pDim.w, pDim.h, state.rollDiam, state.rollGap);
    } else {
        generateModalPointsFromFormula();
    }
    selectedModalPointIdx = modalPointsMm.length ? 0 : -1;
    syncSelectedRollInputs();
    drawModalEditorCanvas();
}

function closeCustomModal() {
    modalTouchDraw.cancel();
    draggingPointIdx = -1;
    activeSnapGuides = [];
    document.getElementById('customSchemeModal').classList.add('hidden');
}

function handleModalPatternChange() {
    const pattern = document.getElementById('modalPatternType').value;
    const formulaBox = document.getElementById('modalRowFormulaBox');
    if (pattern === 'freeform') {
        formulaBox.classList.add('opacity-50');
    } else {
        formulaBox.classList.remove('opacity-50');
        generateModalPointsFromFormula();
    }
}

function generateModalPointsFromFormula() {
    const palletKey = document.getElementById('modalPalletType').value;
    const pDim = PALLET_DIMENSIONS[palletKey];
    const maxD = Math.max(80, parseUserNumber(document.getElementById('modalMaxDiam').value) || 250);
    const r = maxD / 2;
    const pattern = document.getElementById('modalPatternType').value;

    if (pattern === 'corners_center') {
        modalPointsMm = [
            { x: r, y: r },
            { x: pDim.w - r, y: r },
            { x: r, y: pDim.h - r },
            { x: pDim.w - r, y: pDim.h - r },
            { x: pDim.w / 2, y: pDim.h / 2 }
        ];
        selectedModalPointIdx = modalPointsMm.length - 1;
        syncSelectedRollInputs();
        drawModalEditorCanvas();
        return;
    }

    if (pattern === 'perimeter') {
        const cols = Math.max(2, Math.floor(pDim.w / maxD));
        const rows = Math.max(2, Math.floor(pDim.h / maxD));
        if (!allowCustomPointCount(2 * cols + 2 * (rows - 2))) return;
        const pts = [];
        const stepX = cols > 1 ? (pDim.w - maxD) / (cols - 1) : 0;
        const stepY = rows > 1 ? (pDim.h - maxD) / (rows - 1) : 0;
        for (let c = 0; c < cols; c++) pts.push({ x: r + c * stepX, y: r });
        for (let c = 0; c < cols; c++) pts.push({ x: r + c * stepX, y: pDim.h - r });
        for (let rw = 1; rw < rows - 1; rw++) {
            pts.push({ x: r, y: r + rw * stepY });
            pts.push({ x: pDim.w - r, y: r + rw * stepY });
        }
        modalPointsMm = pts;
        selectedModalPointIdx = 0;
        syncSelectedRollInputs();
        drawModalEditorCanvas();
        return;
    }

    const rawStr = document.getElementById('modalRowsInput').value;
    const rowCounts = rawStr.trim().split(/[,;\s]+/).map(token => /^\d+$/.test(token) ? Number(token) : NaN);
    if (rowCounts.some(n => !Number.isSafeInteger(n) || n < 1 || n > 20)) return;

    const requested = pattern === 'wave' ? (rowCounts[0] || 4) * rowCounts.length
        : rowCounts.reduce((sum, count) => sum + count, 0);
    if (!allowCustomPointCount(requested)) return;
    const s3 = Math.sqrt(3) / 2;
    const pts = [];

    if (pattern === 'grid') {
        rowCounts.forEach((cnt, rIdx) => {
            for (let c = 0; c < cnt; c++) pts.push({ x: c * maxD, y: rIdx * maxD });
        });
    } else if (pattern === 'staggered') {
        const maxCols = Math.max(...rowCounts);
        rowCounts.forEach((cnt, rIdx) => {
            const xOffset = ((maxCols - cnt) * maxD) / 2;
            for (let c = 0; c < cnt; c++) pts.push({ x: xOffset + c * maxD, y: rIdx * maxD * s3 });
        });
    } else if (pattern === 'wave') {
        const cols = rowCounts[0] || 4;
        const rows = rowCounts.length;
        for (let c = 0; c < cols; c++) {
            const yShift = (c % 2 === 1) ? maxD * 0.32 : 0;
            for (let rw = 0; rw < rows; rw++) pts.push({ x: c * (maxD * 0.92), y: rw * maxD + yShift });
        }
    } else {
        return;
    }

    modalPointsMm = pts;
    centerModalRolls();
}

function handleModalPalletTypeChange() {
    centerModalRolls();
}

function centerModalRolls() {
    if (!modalPointsMm.length) {
        drawModalEditorCanvas();
        return;
    }
    const palletKey = document.getElementById('modalPalletType').value;
    const pDim = PALLET_DIMENSIONS[palletKey];
    const maxD = Math.max(80, parseUserNumber(document.getElementById('modalMaxDiam').value) || 250);

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    modalPointsMm.forEach(p => {
        if (p.x - maxD / 2 < minX) minX = p.x - maxD / 2;
        if (p.x + maxD / 2 > maxX) maxX = p.x + maxD / 2;
        if (p.y - maxD / 2 < minY) minY = p.y - maxD / 2;
        if (p.y + maxD / 2 > maxY) maxY = p.y + maxD / 2;
    });

    const dx = (pDim.w - (maxX - minX)) / 2 - minX;
    const dy = (pDim.h - (maxY - minY)) / 2 - minY;
    modalPointsMm = modalPointsMm.map(p => ({ x: p.x + dx, y: p.y + dy }));
    syncSelectedRollInputs();
    drawModalEditorCanvas();
}

function snapAllModalRollsToEdges() {
    if (!modalPointsMm.length) return;
    const palletKey = document.getElementById('modalPalletType').value;
    const pDim = PALLET_DIMENSIONS[palletKey];
    const maxD = Math.max(80, parseUserNumber(document.getElementById('modalMaxDiam').value) || 250);
    const r = maxD / 2;

    if (modalPointsMm.length === 1) {
        modalPointsMm[0] = { x: r, y: r };
    } else {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        modalPointsMm.forEach(p => {
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.y > maxY) maxY = p.y;
        });
        const spanX = maxX - minX;
        const spanY = maxY - minY;
        const targetSpanX = Math.max(0, pDim.w - maxD);
        const targetSpanY = Math.max(0, pDim.h - maxD);

        modalPointsMm = modalPointsMm.map(p => ({
            x: spanX > 10 ? r + ((p.x - minX) / spanX) * targetSpanX : p.x,
            y: spanY > 10 ? r + ((p.y - minY) / spanY) * targetSpanY : p.y
        }));
    }
    document.getElementById('modalPatternType').value = 'freeform';
    syncSelectedRollInputs();
    drawModalEditorCanvas();
}

function resolveModalCollisions() {
    if (modalPointsMm.length < 2) return;
    const palletKey = document.getElementById('modalPalletType').value;
    const pDim = PALLET_DIMENSIONS[palletKey];
    const maxD = Math.max(80, parseUserNumber(document.getElementById('modalMaxDiam').value) || 250);
    const r = maxD / 2;

    for (let iter = 0; iter < 80; iter++) {
        let moved = false;
        for (let i = 0; i < modalPointsMm.length; i++) {
            for (let j = i + 1; j < modalPointsMm.length; j++) {
                let dx = modalPointsMm[j].x - modalPointsMm[i].x;
                let dy = modalPointsMm[j].y - modalPointsMm[i].y;
                let dist = Math.hypot(dx, dy);
                if (dist < 0.1) {
                    dx = (Math.random() - 0.5) * 2;
                    dy = (Math.random() - 0.5) * 2;
                    dist = Math.hypot(dx, dy);
                }
                if (dist < maxD) {
                    const push = (maxD - dist) / 2 + 0.2;
                    const nx = dx / dist;
                    const ny = dy / dist;
                    modalPointsMm[i].x -= nx * push;
                    modalPointsMm[i].y -= ny * push;
                    modalPointsMm[j].x += nx * push;
                    modalPointsMm[j].y += ny * push;
                    moved = true;
                }
            }
        }
        if (modalSnapSettings.clampInside || modalSnapSettings.snapToEdges) {
            modalPointsMm.forEach(p => {
                p.x = Math.max(r, Math.min(pDim.w - r, p.x));
                p.y = Math.max(r, Math.min(pDim.h - r, p.y));
            });
        }
        if (!moved) break;
    }
    syncSelectedRollInputs();
    drawModalEditorCanvas();
}

function addRollToModalCanvas() {
    if (!allowCustomPointCount(modalPointsMm.length + 1)) return;
    const palletKey = document.getElementById('modalPalletType').value;
    const pDim = PALLET_DIMENSIONS[palletKey];
    const maxD = Math.max(80, parseUserNumber(document.getElementById('modalMaxDiam').value) || 250);
    const r = maxD / 2;

    const candidateSpots = [
        { x: pDim.w / 2, y: pDim.h / 2 },
        { x: r, y: r },
        { x: pDim.w - r, y: r },
        { x: r, y: pDim.h - r },
        { x: pDim.w - r, y: pDim.h - r }
    ];
    let chosen = {
        x: pDim.w / 2 + (Math.random() - 0.5) * 80,
        y: pDim.h / 2 + (Math.random() - 0.5) * 80
    };
    for (const spot of candidateSpots) {
        const isOccupied = modalPointsMm.some(p => Math.hypot(p.x - spot.x, p.y - spot.y) < maxD * 0.85);
        if (!isOccupied) {
            chosen = spot;
            break;
        }
    }

    modalPointsMm.push(chosen);
    selectedModalPointIdx = modalPointsMm.length - 1;
    syncSelectedRollInputs();
    drawModalEditorCanvas();
}

function deleteSelectedModalRoll() {
    if (selectedModalPointIdx >= 0 && selectedModalPointIdx < modalPointsMm.length) {
        modalPointsMm.splice(selectedModalPointIdx, 1);
        selectedModalPointIdx = modalPointsMm.length ? Math.min(selectedModalPointIdx, modalPointsMm.length - 1) : -1;
        syncSelectedRollInputs();
        drawModalEditorCanvas();
    }
}

function syncSelectedRollInputs() {
    const panel = document.getElementById('selectedRollCoordsPanel');
    if (!panel) return;
    if (selectedModalPointIdx < 0 || selectedModalPointIdx >= modalPointsMm.length) {
        panel.classList.add('opacity-50');
        document.getElementById('lblSelectedRollNum').textContent = 'нет';
        document.getElementById('inputSelectedRollX').value = '';
        document.getElementById('inputSelectedRollY').value = '';
        return;
    }
    panel.classList.remove('opacity-50');
    const pt = modalPointsMm[selectedModalPointIdx];
    document.getElementById('lblSelectedRollNum').textContent = `#${selectedModalPointIdx + 1}`;
    document.getElementById('inputSelectedRollX').value = Math.round(pt.x);
    document.getElementById('inputSelectedRollY').value = Math.round(pt.y);
}

function updateSelectedRollFromInputs() {
    if (selectedModalPointIdx < 0 || selectedModalPointIdx >= modalPointsMm.length) return;
    const vx = parseUserNumber(document.getElementById('inputSelectedRollX').value);
    const vy = parseUserNumber(document.getElementById('inputSelectedRollY').value);
    if (!isNaN(vx)) modalPointsMm[selectedModalPointIdx].x = vx;
    if (!isNaN(vy)) modalPointsMm[selectedModalPointIdx].y = vy;
    drawModalEditorCanvas();
}

function clearModalRolls() {
    modalPointsMm = [];
    selectedModalPointIdx = -1;
    syncSelectedRollInputs();
    drawModalEditorCanvas();
}

function updateModalPreview() {
    if (modalSnapSettings.clampInside) {
        clampAllModalRollsInside();
    }
    syncSelectedRollInputs();
    drawModalEditorCanvas();
}

function applyModalSnapping(rawX, rawY, movingIdx) {
    const palletKey = document.getElementById('modalPalletType').value;
    const pDim = PALLET_DIMENSIONS[palletKey];
    const maxD = Math.max(80, parseUserNumber(document.getElementById('modalMaxDiam').value) || 250);
    const r = maxD / 2;
    const snapThresholdMm = 26;

    let x = rawX;
    let y = rawY;
    activeSnapGuides = [];

    if (modalSnapSettings.snapToEdges) {
        const snapCandidatesX = [r, pDim.w - r, pDim.w / 2];
        const snapCandidatesY = [r, pDim.h - r, pDim.h / 2];

        for (const val of snapCandidatesX) {
            if (Math.abs(x - val) <= snapThresholdMm) {
                x = val;
                activeSnapGuides.push({ type: 'x', val });
                break;
            }
        }
        for (const val of snapCandidatesY) {
            if (Math.abs(y - val) <= snapThresholdMm) {
                y = val;
                activeSnapGuides.push({ type: 'y', val });
                break;
            }
        }
    }

    if (modalSnapSettings.snapToRolls) {
        for (let i = 0; i < modalPointsMm.length; i++) {
            if (i === movingIdx) continue;
            const other = modalPointsMm[i];

            if (Math.abs(x - other.x) <= 18) {
                x = other.x;
                activeSnapGuides.push({ type: 'x', val: other.x });
            }
            if (Math.abs(y - other.y) <= 18) {
                y = other.y;
                activeSnapGuides.push({ type: 'y', val: other.y });
            }

            const dx = x - other.x;
            const dy = y - other.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 10 && Math.abs(dist - maxD) <= snapThresholdMm) {
                const angle = Math.atan2(dy, dx);
                x = other.x + Math.cos(angle) * maxD;
                y = other.y + Math.sin(angle) * maxD;
                activeSnapGuides.push({ type: 'roll', x1: other.x, y1: other.y, x2: x, y2: y });
            }
        }
    }

    if (modalSnapSettings.clampInside) {
        x = Math.max(r, Math.min(pDim.w - r, x));
        y = Math.max(r, Math.min(pDim.h - r, y));
    }

    return { x, y };
}

function getModalCanvasTransform() {
    const canvas = document.getElementById('canvasModalEditor');
    const palletKey = document.getElementById('modalPalletType').value;
    const pDim = PALLET_DIMENSIONS[palletKey];
    const cw = canvas.width;
    const ch = canvas.height;
    const pad = 28;
    const scale = Math.min((cw - pad * 2) / pDim.w, (ch - pad * 2) / pDim.h);
    const pw = pDim.w * scale;
    const ph = pDim.h * scale;
    const ox = (cw - pw) / 2;
    const oy = (ch - ph) / 2;
    return { canvas, pDim, cw, ch, scale, pw, ph, ox, oy };
}

function drawModalEditorCanvas() {
    const { canvas, pDim, scale, pw, ph, ox, oy } = getModalCanvasTransform();
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const maxD = Math.max(80, parseUserNumber(document.getElementById('modalMaxDiam').value) || 250);
    const rMm = maxD / 2;
    const rPx = rMm * scale;

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 2.5;
    ctx.fillRect(ox, oy, pw, ph);
    ctx.strokeRect(ox, oy, pw, ph);

    ctx.fillStyle = '#64748b';
    ctx.font = '600 11px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${pDim.w} мм`, ox + pw / 2, oy - 8);
    ctx.save();
    ctx.translate(ox - 10, oy + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(`${pDim.h} мм`, 0, 0);
    ctx.restore();

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ox + pw / 2, oy);
    ctx.lineTo(ox + pw / 2, oy + ph);
    ctx.moveTo(ox, oy + ph / 2);
    ctx.lineTo(ox + pw, oy + ph / 2);
    ctx.stroke();

    if (draggingPointIdx !== -1 && activeSnapGuides.length > 0) {
        ctx.save();
        ctx.strokeStyle = '#4f46e5';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        activeSnapGuides.forEach(g => {
            ctx.beginPath();
            if (g.type === 'x') {
                const gx = ox + g.val * scale;
                ctx.moveTo(gx, oy);
                ctx.lineTo(gx, oy + ph);
            } else if (g.type === 'y') {
                const gy = oy + g.val * scale;
                ctx.moveTo(ox, gy);
                ctx.lineTo(ox + pw, gy);
            } else if (g.type === 'roll') {
                ctx.moveTo(ox + g.x1 * scale, oy + g.y1 * scale);
                ctx.lineTo(ox + g.x2 * scale, oy + g.y2 * scale);
            }
            ctx.stroke();
        });
        ctx.restore();
    }

    const overlappingSet = new Set();
    const overlapPairs = [];
    let maxOverlapMm = 0;

    for (let i = 0; i < modalPointsMm.length; i++) {
        for (let j = i + 1; j < modalPointsMm.length; j++) {
            const dx = modalPointsMm[i].x - modalPointsMm[j].x;
            const dy = modalPointsMm[i].y - modalPointsMm[j].y;
            if (Math.abs(dx) >= maxD || Math.abs(dy) >= maxD) continue;
            const dist = Math.hypot(dx, dy);
            const overlap = maxD - dist;
            if (belowContact(dist, maxD)) {
                overlappingSet.add(i);
                overlappingSet.add(j);
                if (overlap > maxOverlapMm) maxOverlapMm = overlap;
                overlapPairs.push({ i, j, overlap: Math.round(overlap) });
            }
        }
    }

    let overhangCount = 0;
    let maxOverhangMm = 0;

    modalPointsMm.forEach((pt, idx) => {
        const overL = Math.max(0, rMm - pt.x);
        const overR = Math.max(0, (pt.x + rMm) - pDim.w);
        const overT = Math.max(0, rMm - pt.y);
        const overB = Math.max(0, (pt.y + rMm) - pDim.h);
        const overMax = Math.max(overL, overR, overT, overB);
        const isOut = belowContact(0, overMax);
        if (isOut) {
            overhangCount++;
            if (overMax > maxOverhangMm) maxOverhangMm = overMax;
        }

        const isColliding = overlappingSet.has(idx);
        const isSelected = (idx === selectedModalPointIdx);

        const cx = ox + pt.x * scale;
        const cy = oy + pt.y * scale;

        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(4, rPx), 0, Math.PI * 2);

        if (isColliding) {
            ctx.fillStyle = 'rgba(225, 29, 72, 0.85)';
            ctx.strokeStyle = '#881337';
        } else if (isOut) {
            ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
            ctx.strokeStyle = '#b45309';
        } else {
            ctx.fillStyle = (idx === draggingPointIdx) ? '#2563eb' : '#3b6fc4';
            ctx.strokeStyle = '#1e3a8a';
        }
        ctx.fill();
        ctx.lineWidth = isSelected ? 3 : 1.5;
        ctx.stroke();

        if (isSelected) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, Math.max(2, rPx - 4), 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([3, 3]);
            ctx.stroke();
            ctx.restore();
        }

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(idx + 1, cx, cy);
    });

    strokeCollisionLinks(ctx, modalPointsMm, overlapPairs, ox, oy, scale, '#ffffff', 1.8);
    if (overlapPairs.length) {
        ctx.save();
        ctx.font = '700 10px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const widths = new Map();
        for (const { i, j, overlap } of overlapPairs) {
            const mx = ox + (modalPointsMm[i].x + modalPointsMm[j].x) * scale / 2;
            const my = oy + (modalPointsMm[i].y + modalPointsMm[j].y) * scale / 2;
            const label = `-${overlap} мм`;
            if (!widths.has(overlap)) widths.set(overlap, ctx.measureText(label).width + 8);
            const width = widths.get(overlap);
            ctx.fillStyle = '#881337';
            ctx.fillRect(mx - width / 2, my - 8, width, 16);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(label, mx, my);
        }
        ctx.restore();
    }

    document.getElementById('modalRollCountBadge').textContent = modalPointsMm.length;

    const banner = document.getElementById('modalCollisionBanner');
    const bannerTxt = document.getElementById('modalCollisionText');
    const diagGapMm = Math.round(Math.hypot(pDim.w - maxD, pDim.h - maxD) - maxD);

    if (overlapPairs.length > 0) {
        banner.className = 'mb-2 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between bg-rose-50 text-rose-800 border border-rose-300';
        bannerTxt.textContent = `⚠ Обнаружен нахлест рулонов (${overlapPairs.length} пересеч., до ${formatLayoutMm(maxOverlapMm)}). С пересечением схема сохранится как черновик.`;
    } else if (overhangCount > 0) {
        banner.className = 'mb-2 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between bg-amber-50 text-amber-900 border border-amber-300';
        bannerTxt.textContent = `⚠ Выход за край паллеты у ${overhangCount} рул. (свес до ${formatLayoutMm(maxOverhangMm)}).`;
    } else {
        banner.className = 'mb-2 px-3 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between bg-emerald-50 text-emerald-800 border border-emerald-200';
        bannerTxt.textContent = '✓ Все рулоны размещены без нахлестов и свесов.';
    }
    const freeSpaceEl = document.getElementById('modalFreeSpaceInfo');
    if (freeSpaceEl) {
        freeSpaceEl.textContent = `Окно в центре: ${diagGapMm} мм`;
    }
}

function saveCustomScheme() {
    if (!allowCustomPointCount(modalPointsMm.length)) return;
    if (!modalPointsMm.length) {
        document.getElementById('modalValidationMsg').textContent = 'Добавьте хотя бы 1 рулон на схему!';
        document.getElementById('modalValidationMsg').className = 'text-xs text-rose-600 font-semibold';
        return;
    }

    const maxD = Math.max(80, parseUserNumber(document.getElementById('modalMaxDiam').value) || 250);
    const palletKey = document.getElementById('modalPalletType').value;
    const pDim = PALLET_DIMENSIONS[palletKey];
    const pattern = document.getElementById('modalPatternType').value;
    const customTitle = document.getElementById('modalSchemeTitle').value.trim() || `До ${maxD} мм`;

    const newScheme = {
        id: 'custom_' + Date.now(),
        title: customTitle,
        subtitle: `${modalPointsMm.length} ${pluralizeRolls(modalPointsMm.length)} (своя схема)`,
        maxDiam: maxD,
        rollsCount: modalPointsMm.length,
        shifted: pattern !== 'grid',
        pallet: palletKey,
        isStandard: false,
        isCustom: true,
        points: modalPointsMm.map(p => ({
            nx: p.x / pDim.w,
            ny: p.y / pDim.h
        }))
    };

    state.schemes.push(newScheme);
    saveCustomSchemesToStorage();

    state.palletType = palletKey;
    acceptRollDiameter(maxD);
    document.getElementById('inputRollDiam').value = state.rollDiam;
    selectPallet(palletKey);

    manualSelectScheme(newScheme.id);
    closeCustomModal();
}

/***********************************************************************
 * 8. ИНИЦИАЛИЗАЦИЯ ПРИ ЗАГРУЗКЕ СТРАНИЦЫ
 ***********************************************************************/
window.addEventListener('DOMContentLoaded', () => {
    buildDiameterScaleTicks();
    initSchemes();
    loadSavedCalcs();
    loadPackPrices();

    const inputRollDiam = document.getElementById('inputRollDiam');
    const sliderRollDiam = document.getElementById('sliderRollDiam');

    function numberStillTyping(raw) {
        const s = String(raw).trim().replace(',', '.');
        return s === '' || s === '-' || s === '+' || s === '.' || s === '-.' || s.endsWith('.');
    }

    function writeInputValue(el, next, caret) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(el, next);
        if (caret != null) {
            try { el.setSelectionRange(caret, caret); } catch (err) { /* курсор недоступен */ }
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function bindDecimalComma(el) {
        if (!el || el.dataset.decimalComma === '1') return;
        el.dataset.decimalComma = '1';
        el.addEventListener('keydown', (e) => {
            if (e.key !== ',' && e.key !== 'Decimal') return;
            e.preventDefault();
            const start = el.selectionStart == null ? el.value.length : el.selectionStart;
            const end = el.selectionEnd == null ? el.value.length : el.selectionEnd;
            const next = el.value.slice(0, start) + '.' + el.value.slice(end);
            if ((next.match(/[.,]/g) || []).length > 1) return;
            writeInputValue(el, next, start + 1);
        });
        el.addEventListener('beforeinput', (e) => {
            if (!e.data || !String(e.data).includes(',')) return;
            e.preventDefault();
            if (e.data === ',') return;
            const start = el.selectionStart == null ? el.value.length : el.selectionStart;
            const end = el.selectionEnd == null ? el.value.length : el.selectionEnd;
            const chunk = String(e.data).replace(/,/g, '.');
            writeInputValue(el, el.value.slice(0, start) + chunk + el.value.slice(end), start + chunk.length);
        });
    }

    document.querySelectorAll('input[inputmode="decimal"]').forEach(bindDecimalComma);

    function bindCheckedNumber(el, opts) {
        if (!el) return;
        bindDecimalComma(el);
        const minOf = () => (typeof opts.min === 'function' ? opts.min() : opts.min);
        const maxOf = () => (opts.max == null ? null : (typeof opts.max === 'function' ? opts.max() : opts.max));
        const read = () => {
            const value = parseUserNumber(el.value);
            return opts.integer && !Number.isSafeInteger(value) ? NaN : value;
        };
        const inRange = (v) => {
            if (!Number.isFinite(v)) return false;
            if (v < minOf()) return false;
            const max = maxOf();
            if (max != null && v > max) return false;
            if (!opts.allowZero && v === 0) return false;
            return true;
        };
        const revert = () => {
            const shown = opts.display();
            el.value = shown === '' || shown == null ? '' : shown;
        };
        const accept = (v, kind) => {
            const max = maxOf();
            if (opts.capHigh && max != null && v > max) v = max;
            opts.onValid(v, kind);
        };
        const handle = (kind) => {
            const raw = String(el.value).trim();
            if (raw === '' && opts.emptyIsZero) {
                opts.onValid(0);
                if (kind === 'change') el.value = '0';
                return;
            }
            if (kind === 'input' && numberStillTyping(el.value)) return;
            const v = read();
            if (inRange(v)) {
                accept(v, kind);
                return;
            }
            const negative = Number.isFinite(v) && v < 0;
            const bareZero = Number.isFinite(v) && v === 0 && minOf() >= 1;
            if (kind === 'change' || negative || bareZero) {
                if (opts.capHigh && Number.isFinite(v) && maxOf() != null && v > maxOf()) {
                    accept(v, kind);
                    const shown = opts.display();
                    if (shown !== '' && shown != null) el.value = shown;
                    return;
                }
                revert();
            }
        };
        el.addEventListener('input', () => handle('input'));
        el.addEventListener('change', () => handle('change'));
    }

    function applyThicknessLike(key) {
        return (v) => {
            if (state[key] === v) return;
            state[key] = v;
            if (state.lockMode === 'length') {
                const targetLen = state.exactLockedLength || state.rollLength;
                setLengthAndRecalcDiam(targetLen, true);
            } else {
                acceptRollDiameter(state.rollDiam);
                updateUI();
            }
        };
    }

    bindCheckedNumber(inputRollDiam, {
        min: minRollDiameter,
        max: MAX_ROLL_DIAMETER,
        capHigh: true,
        display: () => state.rollDiam,
        onValid: (v) => {
            acceptRollDiameter(v);
            updateUI();
        }
    });

    sliderRollDiam.addEventListener('input', (e) => {
        const v = parseUserNumber(e.target.value);
        if (!Number.isFinite(v)) return;
        acceptRollDiameter(v);
        inputRollDiam.value = state.rollDiam;
        updateUI();
    });

    const inputRollLength = document.getElementById('inputRollLength');
    bindCheckedNumber(inputRollLength, {
        min: 0.001,
        max: 100000,
        capHigh: true,
        display: () => Math.round((state.exactLockedLength || state.rollLength || 0) * 1000) / 1000,
        onValid: (v, kind) => setLengthAndRecalcDiam(v, kind === 'input', false, kind === 'input')
    });

    const inputTargetNetWeight = document.getElementById('inputTargetNetWeight');
    bindCheckedNumber(inputTargetNetWeight, {
        min: 0.01,
        max: 2000,
        capHigh: true,
        display: () => document.getElementById('resRollNetWeightMain').textContent,
        onValid: (v) => setNetWeightAndRecalc(v)
    });

    bindCheckedNumber(document.getElementById('inputPrintStepMm'), {
        min: 0,
        max: 5000,
        allowZero: true,
        emptyIsZero: true,
        capHigh: true,
        display: () => state.printStepMm,
        onValid: (v) => {
            state.printStepMm = v > 0 ? v : 0;
            updateUI();
        }
    });

    bindCheckedNumber(document.getElementById('inputCoreWall'), {
        min: 0,
        max: 35,
        allowZero: true,
        capHigh: true,
        display: () => state.coreWall,
        onValid: applyThicknessLike('coreWall')
    });

    bindCheckedNumber(document.getElementById('inputCoreDensity'), {
        min: 0.01,
        max: 2,
        capHigh: true,
        display: () => state.coreDensity,
        onValid: (v) => {
            state.coreDensity = v;
            updateUI();
        }
    });

    syncCoatingPanel(true);
    document.getElementById('filmStructure').addEventListener('change', e => {
        const nextGlue = Number(e.target.value);
        if (state.glueCount === nextGlue) return;
        state.glueCount = nextGlue;
        syncCoatingPanel();
        if (state.lockMode === 'length') {
            const targetLen = state.exactLockedLength || state.rollLength;
            setLengthAndRecalcDiam(targetLen, true);
        } else {
            acceptRollDiameter(state.rollDiam);
            updateUI();
        }
    });
    document.getElementById('hasVarnish').addEventListener('change', e => {
        const nextVarnish = e.target.checked;
        if (state.hasVarnish === nextVarnish) return;
        state.hasVarnish = nextVarnish;
        syncCoatingPanel();
        if (state.lockMode === 'length') {
            const targetLen = state.exactLockedLength || state.rollLength;
            setLengthAndRecalcDiam(targetLen, true);
        } else {
            acceptRollDiameter(state.rollDiam);
            updateUI();
        }
    });
    document.getElementById('weighCoats').addEventListener('change', e => {
        state.weighCoats = e.target.checked;
        syncCoatingPanel();
        updateUI();
    });
    for (const i of [0, 1, 2]) {
        for (const key of ['coatUm' + i, 'coatGsm' + i]) {
            bindCheckedNumber(document.getElementById(key), {
                min: 0, max: 2000, allowZero: key.startsWith('coatGsm'), capHigh: true,
                display: () => coatNumber(state[key]),
                onValid: key.startsWith('coatUm') ? applyThicknessLike(key) : v => {
                    state[key] = v;
                    updateUI();
                }
            });
        }
    }

    bindCheckedNumber(document.getElementById('inputThickness'), {
        min: 0.01,
        max: 2000,
        capHigh: true,
        display: () => state.thicknessMicrons,
        onValid: applyThicknessLike('thicknessMicrons')
    });

    bindCheckedNumber(document.getElementById('inputRollGap'), {
        min: 0,
        max: 200,
        allowZero: true,
        capHigh: true,
        display: () => state.rollGap,
        onValid: (v) => {
            state.rollGap = v;
            updateUI();
        }
    });

    bindCheckedNumber(document.getElementById('inputWidth'), {
        min: 1,
        max: 3000,
        capHigh: true,
        display: () => state.rollWidth,
        onValid: (v) => {
            state.rollWidth = v;
            updateUI();
        }
    });

    const selectMaterial = document.getElementById('selectMaterial');
    const inputDensity = document.getElementById('inputDensity');

    selectMaterial.addEventListener('change', (e) => {
        if (e.target.value !== 'custom') {
            const rho = parseFloat(e.target.value);
            state.density = rho;
            inputDensity.value = rho;
            updateUI();
        }
    });

    bindCheckedNumber(inputDensity, {
        min: 0.01,
        max: 5,
        capHigh: true,
        display: () => state.density,
        onValid: (v) => {
            state.density = v;
            selectMaterial.value = 'custom';
            updateUI();
        }
    });

    bindCheckedNumber(document.getElementById('inputTiers'), {
        min: 1,
        max: () => Math.max(1, computeMaxAllowedTiers(calculateAll())),
        integer: true,
        capHigh: true,
        display: () => state.tiers,
        onValid: (v) => {
            if (!computeMaxAllowedTiers(calculateAll())) return;
            state.tiers = v;
            updateUI();
        }
    });

    bindCheckedNumber(document.getElementById('inputPalletWeight'), {
        min: 0,
        max: 100,
        allowZero: true,
        capHigh: true,
        display: () => state.palletWoodWeight,
        onValid: (v) => {
            state.palletWoodWeight = v;
            updateUI();
        }
    });

    bindCheckedNumber(document.getElementById('inputMaxHeightLimit'), {
        min: 300,
        max: 3500,
        capHigh: true,
        display: () => state.maxHeightLimitMm,
        onValid: (v) => {
            state.maxHeightLimitMm = v;
            updateUI();
        }
    });

    bindCheckedNumber(document.getElementById('inputMaxWeightLimit'), {
        min: 50,
        max: 3000,
        capHigh: true,
        display: () => state.maxWeightLimitKg,
        onValid: (v) => {
            state.maxWeightLimitKg = v;
            updateUI();
        }
    });

    document.getElementById('chkUseInterlayer').addEventListener('change', (e) => {
        state.useInterlayer = e.target.checked;
        for (const id of ['sheetThicknessSetting', 'sheetWeightSetting']) {
            document.getElementById(id).classList.toggle('opacity-40', !state.useInterlayer);
        }
        updateUI();
    });

    bindCheckedNumber(document.getElementById('inputSheetThickness'), {
        min: 0,
        max: 30,
        allowZero: true,
        capHigh: true,
        display: () => state.interlayerThickMm,
        onValid: (v) => {
            state.interlayerThickMm = v;
            updateUI();
        }
    });

    bindCheckedNumber(document.getElementById('inputSheetWeight'), {
        min: 0,
        max: 20,
        allowZero: true,
        capHigh: true,
        display: () => state.interlayerWeightKg,
        onValid: (v) => {
            state.interlayerWeightKg = v;
            updateUI();
        }
    });

    bindCheckedNumber(document.getElementById('inputWrapWeight'), {
        min: 0,
        max: 30,
        allowZero: true,
        capHigh: true,
        display: () => state.stretchWrapWeightKg,
        onValid: (v) => {
            state.stretchWrapWeightKg = v;
            updateUI();
        }
    });

    bindCheckedNumber(document.getElementById('pricePallet'), {
        min: 0,
        max: 1000000,
        allowZero: true,
        emptyIsZero: true,
        capHigh: true,
        display: () => state.packPrices.pallet,
        onValid: (v) => {
            state.packPrices.pallet = v > 0 ? v : 0;
            persistPackPrices();
            updateUI();
        }
    });

    bindCheckedNumber(document.getElementById('priceSheet'), {
        min: 0,
        max: 1000000,
        allowZero: true,
        emptyIsZero: true,
        capHigh: true,
        display: () => state.packPrices.sheet,
        onValid: (v) => {
            state.packPrices.sheet = v > 0 ? v : 0;
            persistPackPrices();
            updateUI();
        }
    });

    bindCheckedNumber(document.getElementById('priceStretch'), {
        min: 0,
        max: 1000000,
        allowZero: true,
        emptyIsZero: true,
        capHigh: true,
        display: () => state.packPrices.stretch,
        onValid: (v) => {
            state.packPrices.stretch = v > 0 ? v : 0;
            persistPackPrices();
            updateUI();
        }
    });

    bindCheckedNumber(document.getElementById('priceCore'), {
        min: 0,
        max: 1000000,
        allowZero: true,
        emptyIsZero: true,
        capHigh: true,
        display: () => state.packPrices.core,
        onValid: (v) => {
            state.packPrices.core = v > 0 ? v : 0;
            persistPackPrices();
            updateUI();
        }
    });

    document.getElementById('btnSaveComparison').addEventListener('click', saveCurrentCalc);
    document.getElementById('compareTableBody').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-delete-calc]');
        if (!btn) return;
        deleteSavedCalc(btn.getAttribute('data-delete-calc'));
    });

    bindCheckedNumber(document.getElementById('inputBatchValue'), {
        min: 0,
        allowZero: true,
        emptyIsZero: true,
        display: () => state.batchOrderValue,
        onValid: (v) => {
            state.batchOrderValue = v > 0 ? v : 0;
            updateUI();
        }
    });

    document.getElementById('selectBatchUnit').addEventListener('change', (e) => {
        state.batchOrderUnit = e.target.value;
        updateUI();
    });

    document.getElementById('chkAutoScheme').addEventListener('change', (e) => {
        state.autoSelectScheme = e.target.checked;
        updateUI();
    });

    document.getElementById('selectHorizAxis').addEventListener('change', (e) => {
        state.horizAxis = e.target.value;
        updateUI();
    });

    document.getElementById('selectHorizStackType').addEventListener('change', (e) => {
        state.horizStackType = e.target.value;
        updateUI();
    });

    document.getElementById('btnOpenCustomModal').addEventListener('click', () => {
        openCustomModalFromCurrent();
    });

    document.getElementById('btnResetDefaults').addEventListener('click', () => {
        lengthLimitWarning = '';
        state.rollDiam = 235;
        state.rollLength = 734.15;
        state.exactLockedLength = null;
        state.lockMode = 'length';
        state.coreInnerDiam = 76;
        state.coreWall = 8;
        state.coreDensity = 0.72;
        Object.assign(state, coatingDefaults());
        syncCoatingPanel(true);
        state.thicknessMicrons = 50;
        state.windingLayers = 1;
        state.rollWidth = 500;
        state.printStepMm = 250;
        state.printStreams = 1;
        state.density = 0.92;
        state.rollGap = 0;
        state.tiers = 3;
        state.palletWoodWeight = 22;
        state.maxHeightLimitMm = 1800;
        state.maxWeightLimitKg = 1000;
        state.useInterlayer = true;
        state.interlayerThickMm = 4;
        state.interlayerWeightKg = 0.8;
        state.stretchWrapWeightKg = 1.5;
        state.batchOrderValue = 3000;
        state.batchOrderUnit = 'kg';
        state.autoSelectScheme = true;

        document.getElementById('inputRollDiam').value = 235;
        document.getElementById('sliderRollDiam').value = 235;
        document.getElementById('inputCoreWall').value = 8;
        document.getElementById('inputCoreDensity').value = 0.72;
        document.getElementById('inputThickness').value = 50;
        document.getElementById('inputWidth').value = 500;
        document.getElementById('inputPrintStepMm').value = 250;
        document.getElementById('selectMaterial').value = '0.92';
        document.getElementById('inputDensity').value = 0.92;
        document.getElementById('inputRollGap').value = 0;
        document.getElementById('inputTiers').value = 3;
        document.getElementById('inputPalletWeight').value = 22;
        document.getElementById('inputMaxHeightLimit').value = 1800;
        document.getElementById('inputMaxWeightLimit').value = 1000;
        document.getElementById('chkUseInterlayer').checked = true;
        for (const id of ['sheetThicknessSetting', 'sheetWeightSetting']) {
            document.getElementById(id).classList.remove('opacity-40');
        }
        document.getElementById('inputSheetThickness').value = 4;
        document.getElementById('inputSheetWeight').value = 0.8;
        document.getElementById('inputWrapWeight').value = 1.5;
        document.getElementById('inputBatchValue').value = 3000;
        document.getElementById('selectBatchUnit').value = 'kg';
        document.getElementById('chkAutoScheme').checked = true;

        selectPrintStreams(1);
        setCalcLockMode('length');
        selectWindingLayers(1);
        selectCore(76);
        selectPallet('1200x800');
        selectOrientation('vertical');
    });

    const modalCanvas = document.getElementById('canvasModalEditor');

    function getMousePosOnModalPallet(evt) {
        const rect = modalCanvas.getBoundingClientRect();
        const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
        const clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
        const xPx = (clientX - rect.left) * (modalCanvas.width / rect.width);
        const yPx = (clientY - rect.top) * (modalCanvas.height / rect.height);
        const { ox, oy, scale } = getModalCanvasTransform();
        return {
            mmX: (xPx - ox) / scale,
            mmY: (yPx - oy) / scale
        };
    }

    modalCanvas.addEventListener('mousedown', (e) => {
        const pos = getMousePosOnModalPallet(e);
        const maxD = Math.max(80, parseUserNumber(document.getElementById('modalMaxDiam').value) || 250);
        let hitIdx = -1;
        for (let i = modalPointsMm.length - 1; i >= 0; i--) {
            if (Math.hypot(modalPointsMm[i].x - pos.mmX, modalPointsMm[i].y - pos.mmY) <= maxD / 2) {
                hitIdx = i;
                break;
            }
        }

        if (e.button === 2 || e.shiftKey) {
            if (hitIdx !== -1) {
                modalPointsMm.splice(hitIdx, 1);
                selectedModalPointIdx = modalPointsMm.length ? Math.min(hitIdx, modalPointsMm.length - 1) : -1;
                syncSelectedRollInputs();
                drawModalEditorCanvas();
            }
            return;
        }

        if (hitIdx !== -1) {
            draggingPointIdx = hitIdx;
            selectedModalPointIdx = hitIdx;
            document.getElementById('modalPatternType').value = 'freeform';
            syncSelectedRollInputs();
            drawModalEditorCanvas();
        }
    });

    window.addEventListener('mousemove', (e) => {
        if (draggingPointIdx === -1) return;
        const pos = getMousePosOnModalPallet(e);
        const snapped = applyModalSnapping(pos.mmX, pos.mmY, draggingPointIdx);
        modalPointsMm[draggingPointIdx].x = snapped.x;
        modalPointsMm[draggingPointIdx].y = snapped.y;
        modalTouchDraw.request();
    });

    window.addEventListener('mouseup', () => {
        if (draggingPointIdx !== -1) {
            modalTouchDraw.cancel();
            draggingPointIdx = -1;
            activeSnapGuides = [];
            syncSelectedRollInputs();
            drawModalEditorCanvas();
        }
    });

    modalCanvas.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        const pos = getMousePosOnModalPallet(e);
        const maxD = Math.max(80, parseUserNumber(document.getElementById('modalMaxDiam').value) || 250);
        let hitIdx = -1;
        for (let i = modalPointsMm.length - 1; i >= 0; i--) {
            if (Math.hypot(modalPointsMm[i].x - pos.mmX, modalPointsMm[i].y - pos.mmY) <= maxD / 2) {
                hitIdx = i;
                break;
            }
        }
        if (hitIdx !== -1) {
            e.preventDefault();
            draggingPointIdx = hitIdx;
            selectedModalPointIdx = hitIdx;
            document.getElementById('modalPatternType').value = 'freeform';
            syncSelectedRollInputs();
            drawModalEditorCanvas();
        }
    }, { passive: false });

    modalCanvas.addEventListener('touchmove', (e) => {
        if (draggingPointIdx === -1 || e.touches.length !== 1) return;
        e.preventDefault();
        const pos = getMousePosOnModalPallet(e);
        const snapped = applyModalSnapping(pos.mmX, pos.mmY, draggingPointIdx);
        modalPointsMm[draggingPointIdx].x = snapped.x;
        modalPointsMm[draggingPointIdx].y = snapped.y;
        modalTouchDraw.request();
    }, { passive: false });

    function finishModalTouch() {
        if (draggingPointIdx === -1) return;
        modalTouchDraw.cancel();
        draggingPointIdx = -1;
        activeSnapGuides = [];
        syncSelectedRollInputs();
        drawModalEditorCanvas();
    }

    modalCanvas.addEventListener('touchend', finishModalTouch);
    modalCanvas.addEventListener('touchcancel', finishModalTouch);

    modalCanvas.addEventListener('dblclick', (e) => {
        const pos = getMousePosOnModalPallet(e);
        const snapped = applyModalSnapping(pos.mmX, pos.mmY, -1);
        if (!allowCustomPointCount(modalPointsMm.length + 1)) return;
        modalPointsMm.push({ x: snapped.x, y: snapped.y });
        selectedModalPointIdx = modalPointsMm.length - 1;
        activeSnapGuides = [];
        document.getElementById('modalPatternType').value = 'freeform';
        syncSelectedRollInputs();
        drawModalEditorCanvas();
    });

    modalCanvas.addEventListener('contextmenu', (e) => {
        e.preventDefault();
    });

    window.addEventListener('resize', () => {
        updateUI();
    });

    updateUI();
});

Object.assign(window, {
    setQuickDiam,
    setQuickLength,
    setNetWeightAndRecalc,
    setPrintStep,
    selectPrintStreams,
    setCalcLockMode,
    setRollGap,
    setThickness,
    setWidth,
    selectWindingLayers,
    selectCore,
    selectPallet,
    selectOrientation,
    changeTiers,
    autoFitTiersToLimits,
    setQuickBatchOrder,
    manualSelectScheme,
    setSchemeFilter,
    deleteCustomScheme,
    openCustomModalFromCurrent,
    closeCustomModal,
    handleModalPatternChange,
    handleModalPalletTypeChange,
    generateModalPointsFromFormula,
    setModalFormulaPreset,
    updateModalSnapSettings,
    snapAllModalRollsToEdges,
    resolveModalCollisions,
    deleteSelectedModalRoll,
    updateSelectedRollFromInputs,
    centerModalRolls,
    addRollToModalCanvas,
    clearModalRolls,
    updateModalPreview,
    saveCustomScheme,
    autoSelectBestScheme,
    triggerOptimalScheme,
    set3DCameraPreset,
    printCalculationCard
});
