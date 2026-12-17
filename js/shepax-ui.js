/*
 * SHEPAX UI & Ergonomics Layer for KalkulatorRulonov (design/shepax)
 * Strictly isolated from mathematical formulas, pallet geometry, packing cost, and print logic.
 * Features:
 * - Unified Light / Dark theme switcher matching SHEPAX-Portal (shows target theme + icon,
 *   separate localStorage key 'shepax_rolls_theme', default 'light')
 * - Unified accessible help popovers ([data-help-title], hover/focus/tap/Escape, viewport clamping)
 * - Live sticky summary strip mirroring rendered KPI values + quick section anchors
 * - Reliable summary copy with explicit error handling on clipboard permission denial
 * - Prepared (inactive) back-to-portal control for future shepax.ru deployment
 * - Escape key handler for #customSchemeModal
 */
(function () {
  'use strict';

  var THEME_KEY = 'shepax_rolls_theme';
  var toastTimer = null;

  function readTheme() {
    try {
      var saved = window.localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (_) {}
    return 'light';
  }

  function writeTheme(theme) {
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch (_) {}
  }

  /* Matches SHEPAX-Portal ConceptB31 convention:
   * - Dark active  -> button displays Sun icon + "Светлая" (target theme)
   * - Light active -> button displays Moon icon + "Тёмная" (target theme)
   */
  function applyTheme(theme, persist) {
    var normalized = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', normalized);
    if (persist) writeTheme(normalized);
    var btn = document.getElementById('btnThemeToggle');
    if (btn) {
      var isDark = normalized === 'dark';
      btn.setAttribute('aria-pressed', String(isDark));
      btn.setAttribute(
        'aria-label',
        isDark ? 'Переключить на светлую тему' : 'Переключить на тёмную тему'
      );
      var lbl = btn.querySelector('.sx-theme-label');
      if (lbl) lbl.textContent = isDark ? 'Светлая' : 'Тёмная';
    }
  }

  function showToast(msg, isError) {
    var el = document.getElementById('sxToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('is-error', Boolean(isError));
    el.setAttribute('role', isError ? 'alert' : 'status');
    el.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('is-visible');
    }, isError ? 3400 : 2200);
  }

  function textOf(id) {
    var el = document.getElementById(id);
    return el ? el.textContent.trim() : '';
  }

  function syncQuickBar() {
    var d = state.rollDiam;
    var b = state.rollWidth;
    var h = coatNumber(webThickness());
    var len = textOf('resRollLength');
    var area = textOf('resRollArea');
    var gross = textOf('resRollGrossWeight');
    var totalRolls = textOf('resTotalRolls');
    var palletGross = textOf('resPalletGrossWeight');
    var batchPallets = textOf('batchTotalPallets');
    var kpiCard = document.getElementById('kpiPalletCard');
    var status = (kpiCard && kpiCard.getAttribute('data-pallet-status')) || 'valid';

    var set = function (id, val) {
      var n = document.getElementById(id);
      if (n) n.textContent = val;
    };
    set('qbRollSpec', 'Ø ' + d + ' · ' + b + ' мм · ' + h + ' мкм');
    set('qbRollMetrics', len + ' м · ' + area + ' м² · ' + gross + ' кг');

    if (status === 'blocked') {
      set('qbPalletSummary', 'Заблокировано · ' + totalRolls + ' шт');
      set('qbBatchPallets', 'Заблокировано');
    } else if (status === 'conditional') {
      set('qbPalletSummary', totalRolls + ' шт · ' + palletGross + ' кг · свес');
      set('qbBatchPallets', batchPallets + ' палл.');
    } else {
      set('qbPalletSummary', totalRolls + ' шт · ' + palletGross + ' кг');
      set('qbBatchPallets', batchPallets + ' палл.');
    }

    var palletChip = document.getElementById('qbPalletChip');
    var batchChip = document.getElementById('qbBatchChip');
    if (palletChip) palletChip.setAttribute('data-status', status);
    if (batchChip) batchChip.setAttribute('data-status', status === 'blocked' ? 'blocked' : 'valid');
  }

  function buildSummaryText() {
    var coats = typeof activeCoats === 'function' ? activeCoats() : [];
    var lines = [
      'SHEPAX · Калькулятор рулонов',
      'Рулон: Ø ' + state.rollDiam + ' мм | Ширина ' + state.rollWidth + ' мм | Толщина полотна ' + coatNumber(webThickness()) + ' мкм (' + textOf('lblEffectiveThickness') + ')'
    ];
    if (coats.length) {
      lines.push(
        'Структура: ' + coatingStructureLabel() + ' (' + coatingCompositionText()
        + (state.weighCoats ? ' | масса покрытий: +' + coatNumber(dryCoatMass()) + ' г/м²' : ' | без учёта массы покрытий') + ')'
      );
    }
    lines.push(
      'Метраж: ' + textOf('resRollLength') + ' пог. м | Площадь: ' + textOf('resRollArea') + ' м² | Вес нетто/брутто: ' + textOf('resRollNetWeightMain') + ' / ' + textOf('resRollGrossWeight') + ' кг',
      'Паллета: ' + textOf('lblCanvasPalletDim') + ' | ' + textOf('badgeActiveSchemeName') + ' | ' + textOf('resTotalRolls') + ' шт (' + textOf('resRollsBreakdown') + ') | Брутто: ' + textOf('resPalletGrossWeight') + ' кг | ' + textOf('lblTotalPalletHeight'),
      'Партия: ' + textOf('batchTotalRolls') + ' рул. | ' + (textOf('batchTotalPallets') === '—'
        ? textOf('batchFullPalletsBreakdown')
        : textOf('batchTotalPallets') + ' палл. (' + textOf('batchFullPalletsBreakdown') + ') | Вес брутто: ' + textOf('batchTotalGrossKg') + ' кг')
    );
    var limits = textOf('palletLimitsStatusText');
    var layout = document.getElementById('overhangWarningBanner');
    var warnings = [
      textOf('rollLengthLimitWarning'),
      limits.startsWith('✓') ? '' : limits,
      layout && !layout.classList.contains('hidden') ? textOf('overhangWarningText') : ''
    ].filter(Boolean);
    if (warnings.length) lines.push('Предупреждения:', ...warnings);
    return lines.join('\n');
  }

  function fallbackCopy(text) {
    var ta = null;
    try {
      ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
      return Boolean(ok);
    } catch (_) {
      return false;
    } finally {
      if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
    }
  }

  function copySummary() {
    var text = buildSummaryText();
    var onSuccess = function () {
      showToast('Сводка расчёта скопирована', false);
      return true;
    };
    var onFailure = function () {
      showToast('Не удалось скопировать: доступ к буферу обмена запрещён', true);
      return false;
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).then(onSuccess, function () {
        return fallbackCopy(text) ? onSuccess() : onFailure();
      });
    }
    return Promise.resolve(fallbackCopy(text) ? onSuccess() : onFailure());
  }

  /* Unified Accessible Help Popovers */
  function initHelpPopovers() {
    var pop = document.getElementById('sx-help-popover');
    if (!pop) return;

    var active = null;
    var hovered = null;
    var focused = null;
    var timer = null;

    function findTarget(node) {
      return node instanceof Element ? node.closest('[data-help-title]') : null;
    }

    function position() {
      if (!active || pop.hidden) return;
      var r = active.getBoundingClientRect();
      var p = pop.getBoundingClientRect();
      var gap = 8;
      var left = Math.min(r.left, window.innerWidth - p.width - gap);
      var top = r.bottom + gap;
      if (top + p.height > window.innerHeight - gap && r.top - p.height - gap >= gap) {
        top = r.top - p.height - gap;
      }
      var card = active.closest('.sx-coat-card, [data-material-fields]');
      if (card) {
        var bounds = card.getBoundingClientRect();
        if (bounds.right + gap + p.width <= document.documentElement.clientWidth - gap) {
          left = bounds.right + gap;
          top = (r.top + r.bottom - p.height) / 2;
        } else if (bounds.top >= p.height + 2 * gap) {
          top = bounds.top - p.height - gap;
        } else if (bounds.bottom + p.height + 2 * gap <= window.innerHeight) {
          top = bounds.bottom + gap;
        }
      }
      pop.style.left = Math.max(gap, left) + 'px';
      pop.style.top = Math.max(gap, Math.min(top, window.innerHeight - p.height - gap)) + 'px';
    }

    function close() {
      clearTimeout(timer);
      if (active) {
        active.removeAttribute('aria-describedby');
      }
      active = null;
      pop.hidden = true;
    }

    function render(el) {
      var title = el.getAttribute('data-help-title') || '';
      var body = el.getAttribute('data-help') || '';
      pop.innerHTML = '';
      var t = document.createElement('div');
      t.className = 'sx-help-title';
      t.textContent = title;
      pop.appendChild(t);
      if (body) {
        var b = document.createElement('p');
        b.className = 'sx-help-body';
        b.textContent = body;
        pop.appendChild(b);
      }
      pop.hidden = false;
      position();
    }

    function show(el, delay) {
      clearTimeout(timer);
      if (active === el && !pop.hidden) return;
      close();
      timer = setTimeout(function () {
        if (!el.isConnected || !el.getClientRects().length) return;
        active = el;
        el.setAttribute('aria-describedby', pop.id);
        render(el);
      }, delay);
    }

    document.addEventListener('pointerover', function (ev) {
      var el = findTarget(ev.target);
      if (!el || el === findTarget(ev.relatedTarget)) return;
      hovered = el;
      show(el, 220);
    });

    document.addEventListener('pointerout', function (ev) {
      var el = findTarget(ev.target);
      if (!el || el === findTarget(ev.relatedTarget)) return;
      if (hovered === el) hovered = null;
      if (focused !== el) close();
    });

    document.addEventListener('focusin', function (ev) {
      var el = findTarget(ev.target);
      if (el) {
        focused = el;
        show(el, 100);
      }
    });

    document.addEventListener('focusout', function (ev) {
      var el = findTarget(ev.target);
      if (focused === el) focused = null;
      if (hovered !== el) close();
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        hovered = null;
        focused = null;
        close();
      }
    });

    document.addEventListener('pointerdown', function (ev) {
      var el = findTarget(ev.target);
      if (!el) {
        hovered = null;
        close();
      } else if (ev.pointerType === 'touch') {
        if (active === el && !pop.hidden) close();
        else show(el, 0);
      }
    });

    document.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
  }

  function init() {
    var current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' || current === 'light' ? current : readTheme(), false);

    var themeBtn = document.getElementById('btnThemeToggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(next, true);
      });
    }

    var copyBtn = document.getElementById('btnCopySummary');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        copySummary();
      });
    }

    /* Prepared back-to-portal button: does NOT navigate until portal URL is activated */
    var portalBtn = document.getElementById('btnBackToPortal');
    if (portalBtn) {
      portalBtn.addEventListener('click', function (ev) {
        var activeUrl = portalBtn.getAttribute('data-portal-url');
        if (!activeUrl) {
          ev.preventDefault();
          showToast('Переход на главный портал SHEPAX (shepax.ru) будет активирован после развёртывания', false);
        }
      });
    }

    /* Escape closes custom scheme modal cleanly */
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        var modal = document.getElementById('customSchemeModal');
        if (modal && !modal.classList.contains('hidden') && typeof window.closeCustomModal === 'function') {
          window.closeCustomModal();
        }
      }
    });

    /* Mirror live KPI outputs into sticky summary bar without altering ui.js */
    var watchIds = ['resRollLength', 'resRollArea', 'resRollGrossWeight', 'resRollSpecSub', 'resTotalRolls', 'resPalletGrossWeight', 'batchTotalPallets'];
    var observer = new MutationObserver(syncQuickBar);
    watchIds.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) observer.observe(el, { childList: true, characterData: true, subtree: true });
    });
    ['inputRollDiam', 'inputWidth', 'inputThickness'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', syncQuickBar);
    });
    syncQuickBar();

    initHelpPopovers();
  }

  window.SHEPAX_ROLLS_UI = {
    buildSummaryText: buildSummaryText,
    copySummary: copySummary,
    syncQuickBar: syncQuickBar,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
