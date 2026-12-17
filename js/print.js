/* Печатная карточка. На экране скрыта, в PDF остается только она. */
function fillPrintCard(calc) {
    if (!document.getElementById('printCard')) return;
    if (!calc) calc = calculateAll();
    const set = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    };

    set('printLength', formatRollMeters(calc.lengthMeters) + ' пог. м');
    set('printWidth', state.rollWidth + ' мм');
    const layerNote = calc.layers > 1 ? ' × ' + calc.layers + ' сл.' : '';
    const coats = activeCoats();
    const composition = coats.map(i => (i === 2 ? 'лак' : 'клей ' + (i + 1)) + ' ' + coatNumber(state['coatUm' + i]));
    const massNote = state.weighCoats ? ' · +' + coatNumber(dryCoatMass()) + ' г/м²' : ' · без массы покрытий';
    set('printThickness', coats.length
        ? [coatNumber(state.thicknessMicrons), ...composition].join(' + ') + ' = ' + coatNumber(calc.h_um) + ' мкм' + layerNote + massNote
        : state.thicknessMicrons + ' мкм' + layerNote);
    set('printDiameter', calc.D + ' мм');
    set('printArea', calc.areaSqM.toFixed(1) + ' м²');
    set('printNet', calc.netWeightKg.toFixed(2) + ' кг');
    set('printGross', calc.grossWeightKg.toFixed(2) + ' кг');

    const stepBlock = document.getElementById('printStepBlock');
    const fitText = piecesFitText(calc.lengthMeters, state.printStepMm, state.printStreams);
    if (stepBlock) stepBlock.hidden = !fitText;
    if (fitText) {
        const laneNote = state.printStreams > 1 ? ' × ' + state.printStreams : '';
        set('printStep', String(state.printStepMm) + ' мм' + laneNote);
        set('printPieces', fitText);
    }

    const pallet = PALLET_DIMENSIONS[state.palletType];
    set('printPalletType', pallet ? pallet.name : '');
    const perLayerLabel = document.getElementById('printRollsPerLayerLabel');
    if (perLayerLabel) {
        perLayerLabel.textContent = (state.orientation === 'horizontal' && state.horizStackType === 'pyramid')
            ? 'В нижнем ярусе'
            : 'В ярусе';
    }
    const batch = computeBatch(calc);
    set('printRollsPerLayer', batch.canPack ? calc.rollsPerTier + ' шт' : '—');
    set('printTiers', batch.canPack ? String(calc.effectiveTiers) : '—');
    set('printTotalRolls', batch.canPack ? calc.totalRollsOnPallet + ' шт' : '—');
    set('printPalletHeight', batch.canPack ? calc.totalHeightMm + ' мм' : '—');
    const warnings = [...new Set([batch.reason, ...palletGeometryMessages(calc.geometry)].filter(Boolean))];
    set('printPalletWarnings', warnings.join(' '));
    const warningsRow = document.getElementById('printPalletWarningsRow');
    if (warningsRow) warningsRow.hidden = warnings.length === 0;

    const printCompare = document.getElementById('printComparison');
    if (printCompare) printCompare.innerHTML = comparisonPrintHtml(calc, batch);
}

function printCalculationCard() {
    fillPrintCard();
    window.print();
}

window.addEventListener('beforeprint', () => fillPrintCard());
