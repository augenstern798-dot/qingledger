/* 清账 · QingLedger — Main Application Controller
 * Implements all 4 tabs, 3-second calculator sheet, interactive SVG charts,
 * spending heatmap calendar, budgets, templates, custom categories & native bridges.
 */
(function () {
  const S = window.LedgerStore;
  const I = window.Icons;
  const C = window.LedgerCharts;

  const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  const ui = {
    activeTab: 'ledger', // 'ledger' | 'analytics' | 'calendar' | 'manage'
    currentMonth: S.monthKeyOf(S.todayYMD()),
    searchOpen: false,
    searchQuery: '',
    filterType: 'all', // 'all' | 'expense' | 'income'
    filterCategoryId: null,

    analyticsScope: 'month', // 'month' | 'year'
    analyticsType: 'expense', // 'expense' | 'income'
    selectedDonutId: null,
    selectedBarIdx: null,

    calendarSelectedDate: S.todayYMD(),

    editor: {
      open: false,
      editId: null,
      type: 'expense',
      expr: '0',
      categoryId: 'cat_dining',
      date: S.todayYMD(),
      note: ''
    },

    updateInfo: null,
    updateDownloading: false,
    updateProgress: 0,
    checkingUpdate: false,

    dialog: {
      open: false,
      kind: null,
      pickerYear: new Date().getFullYear(),
      customType: 'expense',
      customIcon: 'dining',
      customColor: '#D96B38'
    },

    toastTimer: null,
    lastDeleted: null
  };

  // DOM refs
  const topbarEl = document.getElementById('topbar');
  const mainEl = document.getElementById('main-content');
  const dockEl = document.getElementById('bottom-dock');
  const editorBackdrop = document.getElementById('editor-backdrop');
  const editorPanel = document.getElementById('editor-panel');
  const dialogBackdrop = document.getElementById('dialog-backdrop');
  const dialogCard = document.getElementById('dialog-card');
  const toastEl = document.getElementById('toast-container');
  const fileInput = document.getElementById('json-file-input');

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function hexAlpha(hex, alpha) {
    const h = (hex || '#0F8F66').replace('#', '');
    if (h.length !== 6) return `rgba(15,143,102,${alpha})`;
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function formatMonthLabel(ym) {
    const [y, m] = ym.split('-');
    return `${y}年${Number(m)}月`;
  }

  function formatDayHeader(ymd) {
    const today = S.todayYMD();
    const yestDate = new Date();
    yestDate.setDate(yestDate.getDate() - 1);
    const yest = `${yestDate.getFullYear()}-${S.pad2(yestDate.getMonth() + 1)}-${S.pad2(yestDate.getDate())}`;
    const [y, m, d] = ymd.split('-').map(Number);
    const wd = WEEKDAYS[new Date(y, m - 1, d).getDay()];
    if (ymd === today) return { primary: '今天', sub: `${m}月${d}日 · ${wd}` };
    if (ymd === yest) return { primary: '昨天', sub: `${m}月${d}日 · ${wd}` };
    return { primary: `${m}月${d}日`, sub: wd };
  }

  function formatShortDate(ymd) {
    const today = S.todayYMD();
    if (ymd === today) return '今天';
    const yestDate = new Date();
    yestDate.setDate(yestDate.getDate() - 1);
    const yest = `${yestDate.getFullYear()}-${S.pad2(yestDate.getMonth() + 1)}-${S.pad2(yestDate.getDate())}`;
    if (ymd === yest) return '昨天';
    const [, m, d] = ymd.split('-').map(Number);
    return `${m}月${d}日`;
  }

  function showToast(msg, undoAction) {
    clearTimeout(ui.toastTimer);
    toastEl.innerHTML = `
      <div class="toast-pill">
        <span>${esc(msg)}</span>
        ${undoAction ? '<button class="toast-undo tap" id="toast-undo-btn">撤销</button>' : ''}
      </div>`;
    toastEl.classList.add('show');
    if (undoAction) {
      const btn = document.getElementById('toast-undo-btn');
      if (btn) {
        btn.addEventListener('click', () => {
          undoAction();
          toastEl.classList.remove('show');
          clearTimeout(ui.toastTimer);
        });
      }
    }
    ui.toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, undoAction ? 4200 : 2400);
  }

  // =========================================================================
  // Top Header & Floating Bottom Dock
  // =========================================================================
  function renderTopbar() {
    const st = S.getState();
    const isDark = st.settings.theme === 'dark';
    const isYearMode = ui.activeTab === 'analytics' && ui.analyticsScope === 'year';
    const [curY] = ui.currentMonth.split('-');

    let leftHtml = '';
    if (ui.activeTab === 'manage') {
      leftHtml = `
        <div class="brand-row">
          <span style="font-size:20px;font-weight:800;letter-spacing:-0.03em;">清账</span>
          <span style="font-size:12px;font-weight:600;color:var(--text-tertiary);background:var(--bg-subtle);padding:3px 9px;border-radius:999px;">财务与预算</span>
        </div>`;
    } else {
      const label = isYearMode ? `${curY}年` : formatMonthLabel(ui.currentMonth);
      leftHtml = `
        <div class="month-nav">
          <button class="month-arrow tap" id="btn-prev-period" aria-label="上一周期">${I.render('chevronLeft', 18)}</button>
          <button class="month-label-btn tap num" id="btn-open-month-picker" aria-label="选择月份">
            <span>${label}</span>
            ${isYearMode ? '' : I.render('chevronDown', 15)}
          </button>
          <button class="month-arrow tap" id="btn-next-period" aria-label="下一周期">${I.render('chevronRight', 18)}</button>
        </div>`;
    }

    topbarEl.innerHTML = `
      ${leftHtml}
      <div class="topbar-actions">
        ${ui.activeTab === 'ledger' ? `
          <button class="icon-btn tap ${ui.searchOpen || ui.searchQuery ? 'active' : ''}" id="btn-toggle-search" aria-label="搜索账单">
            ${I.render('search', 18)}
          </button>` : ''}
        <button class="icon-btn tap" id="btn-toggle-theme" aria-label="切换明暗主题">
          ${I.render(isDark ? 'sun' : 'moon', 18)}
        </button>
      </div>`;

    const prevBtn = document.getElementById('btn-prev-period');
    const nextBtn = document.getElementById('btn-next-period');
    const pickerBtn = document.getElementById('btn-open-month-picker');
    const searchBtn = document.getElementById('btn-toggle-search');
    const themeBtn = document.getElementById('btn-toggle-theme');

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        S.haptic('tick');
        shiftPeriod(-1);
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        S.haptic('tick');
        shiftPeriod(1);
      });
    }
    if (pickerBtn && !isYearMode) {
      pickerBtn.addEventListener('click', () => {
        S.haptic('tick');
        ui.dialog.pickerYear = Number(ui.currentMonth.split('-')[0]);
        openDialog('monthPicker');
      });
    }
    if (searchBtn) {
      searchBtn.addEventListener('click', () => {
        S.haptic('tick');
        ui.searchOpen = !ui.searchOpen;
        if (!ui.searchOpen) ui.searchQuery = '';
        renderAll();
        if (ui.searchOpen) {
          const inp = document.getElementById('ledger-search-input');
          if (inp) inp.focus();
        }
      });
    }
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        S.haptic('tick');
        S.updateSettings({ theme: isDark ? 'light' : 'dark' });
        renderAll();
      });
    }
  }

  function shiftPeriod(delta) {
    if (ui.activeTab === 'analytics' && ui.analyticsScope === 'year') {
      const [y, m] = ui.currentMonth.split('-').map(Number);
      ui.currentMonth = `${y + delta}-${S.pad2(m)}`;
    } else {
      ui.currentMonth = S.shiftMonth(ui.currentMonth, delta);
    }
    ui.selectedDonutId = null;
    ui.selectedBarIdx = null;
    // Keep calendar selected date synced inside selected month
    if (!ui.calendarSelectedDate.startsWith(ui.currentMonth)) {
      const today = S.todayYMD();
      ui.calendarSelectedDate = today.startsWith(ui.currentMonth) ? today : `${ui.currentMonth}-01`;
    }
    renderAll();
  }

  function renderDock() {
    const items = [
      { id: 'ledger', label: '明细', icon: 'ledger' },
      { id: 'analytics', label: '统计', icon: 'analytics' },
      { id: 'add', label: '记一笔', icon: 'plus', fab: true },
      { id: 'calendar', label: '日历', icon: 'calendar' },
      { id: 'manage', label: '管理', icon: 'settings' }
    ];

    dockEl.innerHTML = items.map(it => {
      if (it.fab) {
        return `<button class="fab-btn tap" id="btn-fab-add" aria-label="记一笔">${I.render('plus', 26)}</button>`;
      }
      const active = ui.activeTab === it.id;
      return `
        <button class="nav-item tap ${active ? 'active' : ''}" data-tab="${it.id}">
          ${I.render(it.icon, 20)}
          <span>${it.label}</span>
        </button>`;
    }).join('');

    dockEl.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextTab = btn.getAttribute('data-tab');
        if (nextTab === ui.activeTab) return;
        S.haptic('tick');
        ui.activeTab = nextTab;
        if (nextTab === 'calendar' && !ui.calendarSelectedDate.startsWith(ui.currentMonth)) {
          const today = S.todayYMD();
          ui.calendarSelectedDate = today.startsWith(ui.currentMonth) ? today : `${ui.currentMonth}-01`;
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
        renderAll();
      });
    });

    const fab = document.getElementById('btn-fab-add');
    if (fab) {
      fab.addEventListener('click', () => {
        S.haptic('confirm');
        const defaultDate = ui.activeTab === 'calendar' ? ui.calendarSelectedDate : S.todayYMD();
        openEditor(null, defaultDate);
      });
    }
  }

  // =========================================================================
  // Tab 1: Ledger (明细)
  // =========================================================================
  function renderLedger() {
    const st = S.getState();
    const hide = st.settings.hideAmounts;
    const monthTxs = st.transactions.filter(t => t.date.startsWith(ui.currentMonth));

    let totalExp = 0;
    let totalInc = 0;
    for (const t of monthTxs) {
      if (t.type === 'expense') totalExp += t.amount;
      else totalInc += t.amount;
    }
    const net = totalInc - totalExp;
    const budgetTotal = st.budget.monthlyTotal || 0;
    const budgetUsedPct = budgetTotal > 0 ? (totalExp / budgetTotal) * 100 : 0;
    const budgetLeft = budgetTotal - totalExp;

    // Daily safe-to-spend calculation
    const today = S.todayYMD();
    const totalDays = S.daysInMonth(ui.currentMonth);
    let budgetSubRight = '';
    if (budgetTotal > 0) {
      if (today.startsWith(ui.currentMonth)) {
        const curDay = Number(today.split('-')[2]);
        const remainDays = Math.max(1, totalDays - curDay + 1);
        budgetSubRight = budgetLeft >= 0
          ? `剩余 ${remainDays} 天 · 日均可用 ¥${S.formatMoney(budgetLeft / remainDays, hide)}`
          : `本月已超支 ¥${S.formatMoney(Math.abs(budgetLeft), hide)}`;
      } else {
        budgetSubRight = `日均支出 ¥${S.formatMoney(totalExp / totalDays, hide)}`;
      }
    }

    const budgetCls = budgetUsedPct >= 100 ? 'over' : (budgetUsedPct >= 80 ? 'warn' : 'ok');
    const [, mNum] = ui.currentMonth.split('-').map(Number);

    // Sample banner
    const sampleHtml = st.isSampleData ? `
      <div class="sample-banner">
        <div class="sample-banner-left">
          ${I.render('sparkles', 16)}
          <span>当前为体验演示账单</span>
        </div>
        <div class="sample-banner-actions">
          <button class="sample-btn tap" id="btn-clear-sample">清空开始记账</button>
          <button class="sample-close tap" id="btn-dismiss-sample" aria-label="关闭提示">${I.render('close', 15)}</button>
        </div>
      </div>` : '';

    // Hero Bento Card
    const budgetBlock = budgetTotal > 0 ? `
      <div class="hero-budget tap" id="btn-hero-budget" role="button" tabindex="0">
        <div class="hero-budget-row">
          <span class="hero-budget-label">${I.render('target', 14)} 月度预算 ¥${S.formatMoney(budgetTotal, hide)}</span>
          <span class="hero-budget-status num ${budgetCls}">
            ${budgetLeft >= 0 ? `剩余 ¥${S.formatMoney(budgetLeft, hide)}` : `超支 ¥${S.formatMoney(Math.abs(budgetLeft), hide)}`}
          </span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${budgetCls === 'ok' ? '' : budgetCls}" style="width:${Math.min(100, budgetUsedPct).toFixed(1)}%"></div>
        </div>
        <div class="hero-budget-sub num">
          <span>已用 ${budgetUsedPct.toFixed(1)}%</span>
          <span>${budgetSubRight}</span>
        </div>
      </div>` : `
      <button class="hero-budget tap" id="btn-hero-budget" style="width:100%;display:flex;align-items:center;justify-content:space-between;color:var(--hero-muted);font-size:13px;">
        <span style="display:flex;align-items:center;gap:6px;">${I.render('target', 15)} 设置本月预算，实时掌控花销进度</span>
        ${I.render('chevronRight', 15)}
      </button>`;

    const heroHtml = `
      <section class="hero-card">
        <div class="hero-top">
          <div class="hero-caption">${mNum}月总支出</div>
          <button class="hero-eye-btn tap" id="btn-toggle-hide" aria-label="切换隐私模式">
            ${I.render(hide ? 'eyeOff' : 'eye', 16)}
          </button>
        </div>
        <div class="hero-amount-row">
          <span class="hero-currency">¥</span>
          <span class="hero-amount num">${S.formatMoney(totalExp, hide)}</span>
        </div>
        ${budgetBlock}
        <div class="hero-stats">
          <div class="hero-stat">
            <span class="hero-stat-label">${mNum}月总收入</span>
            <span class="hero-stat-val num">¥${S.formatMoney(totalInc, hide)}</span>
          </div>
          <div class="hero-stat">
            <span class="hero-stat-label">月度结余</span>
            <span class="hero-stat-val num">${net >= 0 ? '+' : '-'}¥${S.formatMoney(Math.abs(net), hide)}</span>
          </div>
        </div>
      </section>`;

    // Search bar
    const searchHtml = ui.searchOpen ? `
      <div class="search-box">
        ${I.render('search', 17)}
        <input id="ledger-search-input" type="search" placeholder="搜索备注、分类或金额..." value="${esc(ui.searchQuery)}" />
        ${ui.searchQuery ? `<button class="search-clear tap" id="btn-clear-search">${I.render('close', 16)}</button>` : ''}
      </div>` : '';

    // Filter transactions
    let filtered = monthTxs.slice();
    if (ui.filterType !== 'all') {
      filtered = filtered.filter(t => t.type === ui.filterType);
    }
    if (ui.filterCategoryId) {
      filtered = filtered.filter(t => t.categoryId === ui.filterCategoryId);
    }
    if (ui.searchQuery.trim()) {
      const q = ui.searchQuery.trim().toLowerCase();
      filtered = filtered.filter(t => {
        const cat = S.getCategory(t.categoryId);
        return (t.note || '').toLowerCase().includes(q)
          || (cat && cat.name.toLowerCase().includes(q))
          || t.amount.toFixed(2).includes(q);
      });
    }

    const activeCat = ui.filterCategoryId ? S.getCategory(ui.filterCategoryId) : null;
    const filterHtml = `
      <div class="filter-row">
        <div class="segmented-pills" role="tablist">
          <button class="seg-pill ${ui.filterType === 'all' ? 'active' : ''}" data-ftype="all">全部</button>
          <button class="seg-pill ${ui.filterType === 'expense' ? 'active' : ''}" data-ftype="expense">支出</button>
          <button class="seg-pill ${ui.filterType === 'income' ? 'active' : ''}" data-ftype="income">收入</button>
        </div>
        ${activeCat ? `
          <button class="active-filter-chip tap" id="btn-clear-cat-filter">
            <span>${esc(activeCat.name)}</span>
            ${I.render('close', 13)}
          </button>` : `<span class="record-count-hint num">共 ${filtered.length} 笔</span>`}
      </div>`;

    // Group by date descending
    const groupsMap = new Map();
    filtered.sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')) || b.createdAt - a.createdAt);
    for (const tx of filtered) {
      if (!groupsMap.has(tx.date)) groupsMap.set(tx.date, []);
      groupsMap.get(tx.date).push(tx);
    }

    let listHtml = '';
    if (!groupsMap.size) {
      listHtml = `
        <div class="empty-state">
          <div class="empty-icon">${I.render('ledger', 24)}</div>
          <div class="empty-title">${ui.searchQuery || activeCat ? '没有找到匹配的账单' : `${mNum}月还没有记账记录`}</div>
          <div class="empty-desc">${ui.searchQuery || activeCat ? '换个关键词或清除筛选条件试试' : '点击下方「+」按钮，3 秒完成一笔记录'}</div>
          ${ui.searchQuery || activeCat
            ? `<button class="primary-pill-btn tap" id="btn-reset-filters">清除筛选</button>`
            : `<button class="primary-pill-btn tap" id="btn-empty-add">${I.render('plus', 17)} 记一笔</button>`}
        </div>`;
    } else {
      const blocks = [];
      for (const [ymd, txs] of groupsMap.entries()) {
        let dayExp = 0, dayInc = 0;
        for (const t of txs) {
          if (t.type === 'expense') dayExp += t.amount;
          else dayInc += t.amount;
        }
        const hd = formatDayHeader(ymd);
        const subParts = [];
        if (dayExp > 0) subParts.push(`支 ¥${S.formatMoney(dayExp, hide)}`);
        if (dayInc > 0) subParts.push(`收 ¥${S.formatMoney(dayInc, hide)}`);

        blocks.push(`
          <section class="day-group">
            <div class="day-header">
              <div class="day-title">
                <span>${hd.primary}</span>
                <span class="day-weekday">${hd.sub}</span>
              </div>
              <div class="day-subtotal num">${subParts.map(s => `<span>${s}</span>`).join('')}</div>
            </div>
            <div class="tx-list-card">
              ${txs.map(tx => renderTxRow(tx, hide)).join('')}
            </div>
          </section>`);
      }
      listHtml = blocks.join('');
    }

    const updateBannerHtml = ui.updateInfo ? `
      <div class="sample-banner" style="cursor:pointer;" id="btn-open-update-banner">
        <div class="sample-banner-left">
          ${I.render('update', 16)}
          <span>发现新版本 ${esc(ui.updateInfo.version)}</span>
        </div>
        <div class="sample-banner-actions">
          <button class="sample-btn tap" id="btn-banner-upgrade">立即升级</button>
        </div>
      </div>` : '';

    mainEl.innerHTML = updateBannerHtml + sampleHtml + heroHtml + searchHtml + filterHtml + listHtml;

    const upBannerBtn = document.getElementById('btn-banner-upgrade');
    if (upBannerBtn) {
      upBannerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        S.haptic('tick');
        openDialog('appUpdate');
      });
    }
    const upBannerRow = document.getElementById('btn-open-update-banner');
    if (upBannerRow) {
      upBannerRow.addEventListener('click', () => {
        S.haptic('tick');
        openDialog('appUpdate');
      });
    }

    // Bind events
    const clearSample = document.getElementById('btn-clear-sample');
    if (clearSample) {
      clearSample.addEventListener('click', () => {
        S.haptic('confirm');
        S.clearAllTransactions();
        showToast('演示账单已清空，开启你的专属账本');
        renderAll();
      });
    }
    const dismissSample = document.getElementById('btn-dismiss-sample');
    if (dismissSample) {
      dismissSample.addEventListener('click', () => {
        S.haptic('tick');
        S.dismissSampleBanner();
        renderAll();
      });
    }
    const eyeBtn = document.getElementById('btn-toggle-hide');
    if (eyeBtn) {
      eyeBtn.addEventListener('click', () => {
        S.haptic('tick');
        S.updateSettings({ hideAmounts: !hide });
        renderAll();
      });
    }
    const heroBudgetBtn = document.getElementById('btn-hero-budget');
    if (heroBudgetBtn) {
      heroBudgetBtn.addEventListener('click', () => {
        S.haptic('tick');
        openDialog('monthlyBudget');
      });
    }
    const searchInput = document.getElementById('ledger-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        ui.searchQuery = e.target.value;
        renderLedgerListOnly();
      });
    }
    const clearSearch = document.getElementById('btn-clear-search');
    if (clearSearch) {
      clearSearch.addEventListener('click', () => {
        ui.searchQuery = '';
        renderAll();
      });
    }
    mainEl.querySelectorAll('[data-ftype]').forEach(btn => {
      btn.addEventListener('click', () => {
        S.haptic('tick');
        ui.filterType = btn.getAttribute('data-ftype');
        renderAll();
      });
    });
    const clearCatBtn = document.getElementById('btn-clear-cat-filter');
    if (clearCatBtn) {
      clearCatBtn.addEventListener('click', () => {
        S.haptic('tick');
        ui.filterCategoryId = null;
        renderAll();
      });
    }
    const resetFilters = document.getElementById('btn-reset-filters');
    if (resetFilters) {
      resetFilters.addEventListener('click', () => {
        ui.searchQuery = '';
        ui.filterType = 'all';
        ui.filterCategoryId = null;
        renderAll();
      });
    }
    const emptyAdd = document.getElementById('btn-empty-add');
    if (emptyAdd) {
      emptyAdd.addEventListener('click', () => {
        S.haptic('confirm');
        openEditor(null, S.todayYMD().startsWith(ui.currentMonth) ? S.todayYMD() : `${ui.currentMonth}-01`);
      });
    }
    bindTxRowClicks(mainEl);
  }

  function renderLedgerListOnly() {
    // Re-render full ledger keeping input focus & caret
    const input = document.getElementById('ledger-search-input');
    const pos = input ? input.selectionStart : null;
    renderLedger();
    const nextInput = document.getElementById('ledger-search-input');
    if (nextInput) {
      nextInput.focus();
      if (pos !== null) nextInput.setSelectionRange(pos, pos);
    }
  }

  function renderTxRow(tx, hide) {
    const cat = S.getCategory(tx.categoryId);
    const isExp = tx.type === 'expense';
    const badgeBg = hexAlpha(cat.color, 0.14);
    return `
      <button class="tx-row" data-tx-id="${tx.id}">
        <div class="cat-badge" style="background:${badgeBg};color:${cat.color}">
          ${I.render(cat.icon, 20)}
        </div>
        <div class="tx-info">
          <div class="tx-title-row">
            <span class="tx-cat-name">${esc(cat.name)}</span>
          </div>
          ${tx.note ? `<div class="tx-note">${esc(tx.note)}</div>` : `<div class="tx-note" style="color:var(--text-tertiary)">${tx.time || ''}</div>`}
        </div>
        <div class="tx-amount num ${isExp ? 'expense' : 'income'}">
          ${isExp ? '-' : '+'}${S.formatMoney(tx.amount, hide)}
        </div>
      </button>`;
  }

  function bindTxRowClicks(root) {
    root.querySelectorAll('[data-tx-id]').forEach(row => {
      row.addEventListener('click', () => {
        S.haptic('tick');
        const id = row.getAttribute('data-tx-id');
        const tx = S.getState().transactions.find(t => t.id === id);
        if (tx) openEditor(tx);
      });
    });
  }

  // =========================================================================
  // Tab 2: Analytics (统计)
  // =========================================================================
  function renderAnalytics() {
    const st = S.getState();
    const hide = st.settings.hideAmounts;
    const isYear = ui.analyticsScope === 'year';
    const isExp = ui.analyticsType === 'expense';
    const [yearStr, monthStr] = ui.currentMonth.split('-');
    const prefix = isYear ? yearStr : ui.currentMonth;
    const prevPrefix = isYear ? String(Number(yearStr) - 1) : S.shiftMonth(ui.currentMonth, -1);

    const periodTxs = st.transactions.filter(t => t.date.startsWith(prefix) && t.type === ui.analyticsType);
    const prevTxs = st.transactions.filter(t => t.date.startsWith(prevPrefix) && t.type === ui.analyticsType);

    const total = periodTxs.reduce((s, t) => s + t.amount, 0);
    const prevTotal = prevTxs.reduce((s, t) => s + t.amount, 0);

    // MoM / YoY diff
    let momHtml = `<span class="mom-badge flat">${isYear ? '上年无对比数据' : '上月无对比数据'}</span>`;
    if (prevTotal > 0) {
      const diff = total - prevTotal;
      const pct = ((diff / prevTotal) * 100).toFixed(1);
      const up = diff > 0;
      const cls = isExp ? (up ? 'up' : 'down') : (up ? 'down' : 'up');
      momHtml = `
        <span class="mom-badge num ${cls}">
          ${I.render(up ? 'trendUp' : 'trendDown', 13)}
          较${isYear ? '上年' : '上月'} ${up ? '+' : ''}${pct}%
        </span>`;
    }

    const avgDivisor = isYear ? 12 : (() => {
      const today = S.todayYMD();
      return today.startsWith(ui.currentMonth) ? Number(today.split('-')[2]) : S.daysInMonth(ui.currentMonth);
    })();
    const avgVal = total / Math.max(1, avgDivisor);

    // Category aggregation
    const catTotals = new Map();
    for (const t of periodTxs) {
      const cur = catTotals.get(t.categoryId) || { amount: 0, count: 0 };
      cur.amount += t.amount;
      cur.count += 1;
      catTotals.set(t.categoryId, cur);
    }
    const catItems = Array.from(catTotals.entries())
      .map(([cid, data]) => {
        const c = S.getCategory(cid);
        return { id: cid, name: c.name, icon: c.icon, color: c.color, amount: data.amount, count: data.count };
      })
      .sort((a, b) => b.amount - a.amount);

    // Trend points
    const points = [];
    if (isYear) {
      for (let m = 1; m <= 12; m++) {
        const mk = `${yearStr}-${S.pad2(m)}`;
        const sum = periodTxs.filter(t => t.date.startsWith(mk)).reduce((s, t) => s + t.amount, 0);
        points.push({
          axisLabel: `${m}月`,
          fullLabel: `${yearStr}年${m}月`,
          value: sum,
          showAxis: m === 1 || m === 4 || m === 7 || m === 10 || m === 12
        });
      }
    } else {
      const days = S.daysInMonth(ui.currentMonth);
      const daySums = new Array(days + 1).fill(0);
      for (const t of periodTxs) {
        const d = Number(t.date.slice(8, 10));
        if (d >= 1 && d <= days) daySums[d] += t.amount;
      }
      for (let d = 1; d <= days; d++) {
        points.push({
          axisLabel: String(d),
          fullLabel: `${Number(monthStr)}月${d}日`,
          value: daySums[d],
          showAxis: d === 1 || d === 8 || d === 15 || d === 22 || d === days
        });
      }
    }

    // Top 5 single records
    const top5 = periodTxs.slice().sort((a, b) => b.amount - a.amount).slice(0, 5);

    const rankHtml = catItems.length ? `
      <div class="rank-list">
        ${catItems.map(item => {
          const pct = total > 0 ? (item.amount / total) * 100 : 0;
          return `
            <button class="rank-item tap" data-drill-cat="${item.id}">
              <div class="cat-badge" style="background:${hexAlpha(item.color, 0.14)};color:${item.color}">
                ${I.render(item.icon, 20)}
              </div>
              <div class="rank-body">
                <div class="rank-top">
                  <div>
                    <span class="rank-name">${esc(item.name)}</span>
                    <span class="rank-count num">${item.count}笔 · ${pct.toFixed(1)}%</span>
                  </div>
                  <span class="rank-val num">¥${S.formatMoney(item.amount, hide)}</span>
                </div>
                <div class="rank-bar-track">
                  <div class="rank-bar-fill" style="width:${pct.toFixed(1)}%;background:${item.color}"></div>
                </div>
              </div>
            </button>`;
        }).join('')}
      </div>` : `<div style="text-align:center;padding:16px 0;color:var(--text-tertiary);font-size:13px;">本周期暂无${isExp ? '支出' : '收入'}分类记录</div>`;

    const top5Html = top5.length ? `
      <section class="section-card">
        <div class="section-header">
          <div class="section-title">单笔${isExp ? '支出' : '收入'} Top ${top5.length}</div>
          <div class="section-sub">点击可编辑</div>
        </div>
        <div style="margin:0 -14px -8px;">
          ${top5.map(tx => renderTxRow(tx, hide)).join('')}
        </div>
      </section>` : '';

    mainEl.innerHTML = `
      <div class="filter-row">
        <div class="segmented-pills">
          <button class="seg-pill ${!isYear ? 'active' : ''}" data-scope="month">按月</button>
          <button class="seg-pill ${isYear ? 'active' : ''}" data-scope="year">按年</button>
        </div>
        <div class="segmented-pills">
          <button class="seg-pill ${isExp ? 'active' : ''}" data-atype="expense">支出</button>
          <button class="seg-pill ${!isExp ? 'active' : ''}" data-atype="income">收入</button>
        </div>
      </div>

      <div class="bento-pair">
        <div class="bento-kpi">
          <div class="bento-kpi-label">${isYear ? '全年' : '本月'}${isExp ? '总支出' : '总收入'}</div>
          <div class="bento-kpi-val num">¥${S.formatMoney(total, hide)}</div>
          ${momHtml}
        </div>
        <div class="bento-kpi">
          <div class="bento-kpi-label">${isYear ? '月均' : '日均'}${isExp ? '支出' : '收入'}</div>
          <div class="bento-kpi-val num">¥${S.formatMoney(avgVal, hide)}</div>
          <span class="mom-badge flat num">共 ${periodTxs.length} 笔账单</span>
        </div>
      </div>

      <section class="section-card">
        <div class="section-header">
          <div class="section-title">分类构成</div>
          <div class="section-sub">点击扇区查看明细</div>
        </div>
        <div id="analytics-donut-host"></div>
      </section>

      <section class="section-card">
        <div class="section-header">
          <div class="section-title">${isYear ? '月度趋势' : '每日趋势'}</div>
          <div class="trend-tooltip" id="analytics-trend-tip"></div>
        </div>
        <div id="analytics-trend-host"></div>
      </section>

      <section class="section-card">
        <div class="section-header">
          <div class="section-title">分类排行</div>
          <div class="section-sub">点击查看该分类账单</div>
        </div>
        ${rankHtml}
      </section>

      ${top5Html}`;

    // Render SVG Charts
    const donutHost = document.getElementById('analytics-donut-host');
    if (donutHost) {
      C.renderDonut(donutHost, catItems, total, ui.selectedDonutId, hide, (nextId) => {
        S.haptic('tick');
        ui.selectedDonutId = nextId;
        renderAnalytics();
      });
    }

    const trendHost = document.getElementById('analytics-trend-host');
    const trendTip = document.getElementById('analytics-trend-tip');
    if (trendHost) {
      const accentHex = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0F8F66';
      C.renderTrendBars(trendHost, trendTip, points, ui.selectedBarIdx, accentHex, hide, (idx) => {
        S.haptic('tick');
        ui.selectedBarIdx = idx;
        renderAnalytics();
      });
    }

    // Bind controls
    mainEl.querySelectorAll('[data-scope]').forEach(btn => {
      btn.addEventListener('click', () => {
        S.haptic('tick');
        ui.analyticsScope = btn.getAttribute('data-scope');
        ui.selectedDonutId = null;
        ui.selectedBarIdx = null;
        renderAll();
      });
    });
    mainEl.querySelectorAll('[data-atype]').forEach(btn => {
      btn.addEventListener('click', () => {
        S.haptic('tick');
        ui.analyticsType = btn.getAttribute('data-atype');
        ui.selectedDonutId = null;
        ui.selectedBarIdx = null;
        renderAnalytics();
      });
    });
    mainEl.querySelectorAll('[data-drill-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        S.haptic('tick');
        ui.filterCategoryId = btn.getAttribute('data-drill-cat');
        ui.filterType = ui.analyticsType;
        ui.activeTab = 'ledger';
        renderAll();
      });
    });
    bindTxRowClicks(mainEl);
  }

  // =========================================================================
  // Tab 3: Calendar Heatmap (日历)
  // =========================================================================
  function renderCalendar() {
    const st = S.getState();
    const hide = st.settings.hideAmounts;
    const [y, m] = ui.currentMonth.split('-').map(Number);
    const totalDays = S.daysInMonth(ui.currentMonth);
    const firstWeekday = new Date(y, m - 1, 1).getDay(); // 0=Sun
    const today = S.todayYMD();

    const monthTxs = st.transactions.filter(t => t.date.startsWith(ui.currentMonth));
    const byDate = {};
    let maxDayExp = 0;
    for (const t of monthTxs) {
      if (!byDate[t.date]) byDate[t.date] = { exp: 0, inc: 0, list: [] };
      if (t.type === 'expense') byDate[t.date].exp += t.amount;
      else byDate[t.date].inc += t.amount;
      byDate[t.date].list.push(t);
    }
    for (const d of Object.values(byDate)) {
      if (d.exp > maxDayExp) maxDayExp = d.exp;
    }

    const cells = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push('<div class="cal-cell empty"></div>');
    }
    for (let d = 1; d <= totalDays; d++) {
      const ymd = `${ui.currentMonth}-${S.pad2(d)}`;
      const info = byDate[ymd];
      let heatCls = '';
      let amtHtml = '<span class="cal-day-amt">&nbsp;</span>';
      if (info && info.exp > 0) {
        const ratio = maxDayExp > 0 ? info.exp / maxDayExp : 0;
        heatCls = ratio > 0.72 ? 'heat-4' : ratio > 0.42 ? 'heat-3' : ratio > 0.16 ? 'heat-2' : 'heat-1';
        amtHtml = `<span class="cal-day-amt num">${hide ? '**' : '-' + S.formatCompactMoney(info.exp)}</span>`;
      } else if (info && info.inc > 0) {
        amtHtml = `<span class="cal-day-amt num income-only">${hide ? '**' : '+' + S.formatCompactMoney(info.inc)}</span>`;
      }
      const isToday = ymd === today;
      const isSel = ymd === ui.calendarSelectedDate;
      cells.push(`
        <button class="cal-cell tap ${heatCls} ${isToday ? 'today' : ''} ${isSel ? 'selected' : ''}" data-cal-date="${ymd}">
          <span class="cal-day-num num">${d}</span>
          ${amtHtml}
        </button>`);
    }

    const selInfo = byDate[ui.calendarSelectedDate] || { exp: 0, inc: 0, list: [] };
    const selHd = formatDayHeader(ui.calendarSelectedDate);

    mainEl.innerHTML = `
      <section class="section-card">
        <div class="section-header" style="margin-bottom:10px;">
          <div class="section-title">支出热力日历</div>
          <div class="section-sub" style="display:flex;align-items:center;gap:4px;">
            <span>低</span>
            <span style="width:10px;height:10px;border-radius:3px;background:rgba(15,143,102,0.12);display:inline-block;"></span>
            <span style="width:10px;height:10px;border-radius:3px;background:rgba(15,143,102,0.26);display:inline-block;"></span>
            <span style="width:10px;height:10px;border-radius:3px;background:rgba(204,122,8,0.28);display:inline-block;"></span>
            <span style="width:10px;height:10px;border-radius:3px;background:rgba(209,71,71,0.28);display:inline-block;"></span>
            <span>高</span>
          </div>
        </div>
        <div class="cal-weekdays">${WEEKDAYS.map(w => `<div>${w.replace('周', '')}</div>`).join('')}</div>
        <div class="cal-grid">${cells.join('')}</div>
      </section>

      <section class="section-card">
        <div class="cal-day-header">
          <div>
            <div class="section-title">${selHd.primary} <span style="font-weight:500;color:var(--text-tertiary);font-size:12.5px;margin-left:4px;">${selHd.sub}</span></div>
            <div class="section-sub num" style="margin-top:2px;">
              支出 ¥${S.formatMoney(selInfo.exp, hide)} · 收入 ¥${S.formatMoney(selInfo.inc, hide)}
            </div>
          </div>
          <button class="cal-add-btn tap" id="btn-cal-add-day">
            ${I.render('plus', 15)} 补记一笔
          </button>
        </div>
        ${selInfo.list.length ? `
          <div style="margin:0 -14px -8px;">
            ${selInfo.list.map(tx => renderTxRow(tx, hide)).join('')}
          </div>` : `
          <div style="text-align:center;padding:20px 0 8px;color:var(--text-tertiary);font-size:13px;">
            当日无收支记录，零消费也很棒
          </div>`}
      </section>`;

    mainEl.querySelectorAll('[data-cal-date]').forEach(btn => {
      btn.addEventListener('click', () => {
        S.haptic('tick');
        ui.calendarSelectedDate = btn.getAttribute('data-cal-date');
        renderCalendar();
      });
    });

    const addDayBtn = document.getElementById('btn-cal-add-day');
    if (addDayBtn) {
      addDayBtn.addEventListener('click', () => {
        S.haptic('confirm');
        openEditor(null, ui.calendarSelectedDate);
      });
    }
    bindTxRowClicks(mainEl);
  }

  // =========================================================================
  // Tab 4: Manage (预算 / 周期模板 / 分类 / 主题 / 备份 / 在线更新)
  // =========================================================================
  function renderManage() {
    const st = S.getState();
    const hide = st.settings.hideAmounts;
    const monthTxs = st.transactions.filter(t => t.date.startsWith(ui.currentMonth));

    // Per-category spending this month
    const catSpent = {};
    for (const t of monthTxs) {
      if (t.type === 'expense') {
        catSpent[t.categoryId] = (catSpent[t.categoryId] || 0) + t.amount;
      }
    }

    const catBudgetEntries = Object.entries(st.budget.byCategory || {});
    const catBudgetsHtml = catBudgetEntries.map(([cid, limit]) => {
      const c = S.getCategory(cid);
      const spent = catSpent[cid] || 0;
      const pct = limit > 0 ? (spent / limit) * 100 : 0;
      const cls = pct >= 100 ? 'over' : (pct >= 80 ? 'warn' : '');
      return `
        <div class="budget-cat-row tap" data-edit-cat-budget="${cid}">
          <div class="budget-cat-top">
            <div class="budget-cat-left">
              <span style="color:${c.color};display:grid;place-items:center;">${I.render(c.icon, 18)}</span>
              <span>${esc(c.name)}</span>
            </div>
            <div class="budget-cat-nums num">
              <strong style="color:${pct >= 100 ? 'var(--danger)' : 'var(--text-primary)'}">¥${S.formatMoney(spent, hide)}</strong>
              / ¥${S.formatMoney(limit, hide)}
            </div>
          </div>
          <div class="budget-track">
            <div class="budget-fill ${cls}" style="width:${Math.min(100, pct).toFixed(1)}%"></div>
          </div>
        </div>`;
    }).join('');

    const templatesHtml = st.templates.length ? st.templates.map(tpl => {
      const cat = S.getCategory(tpl.categoryId);
      return `
        <div class="tpl-row">
          <div class="setting-left">
            <div class="cat-badge" style="width:36px;height:36px;border-radius:11px;background:${hexAlpha(cat.color, 0.14)};color:${cat.color}">
              ${I.render(cat.icon, 18)}
            </div>
            <div>
              <div class="setting-title">${esc(tpl.title)}</div>
              <div class="setting-desc num">${esc(cat.name)} · ¥${S.formatMoney(tpl.amount, hide)}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <button class="tpl-run-btn tap" data-run-tpl="${tpl.id}">入账</button>
            <button class="sheet-close-btn tap" style="width:30px;height:30px;" data-del-tpl="${tpl.id}" aria-label="删除模板">${I.render('close', 14)}</button>
          </div>
        </div>`;
    }).join('') : `<div style="font-size:13px;color:var(--text-tertiary);padding:8px 0;">暂无快捷模板，可把每月房租、话费加为模板</div>`;

    const accent = st.settings.accent || 'jade';
    const isDark = st.settings.theme === 'dark';
    const curVer = S.getAppVersion();

    mainEl.innerHTML = `
      <!-- Budget Section -->
      <section class="section-card">
        <div class="section-header">
          <div class="section-title">月度预算管理</div>
          <button class="cal-add-btn tap" id="btn-add-cat-budget">${I.render('plus', 14)} 分类限额</button>
        </div>
        <button class="setting-row tap" id="btn-edit-total-budget">
          <div class="setting-left">
            <div class="setting-icon">${I.render('target', 18)}</div>
            <div>
              <div class="setting-title">每月总预算</div>
              <div class="setting-desc">达 80% 预警，超支自动变色提示</div>
            </div>
          </div>
          <div class="setting-right num">
            <span>${st.budget.monthlyTotal > 0 ? '¥' + S.formatMoney(st.budget.monthlyTotal, hide) : '未设置'}</span>
            ${I.render('chevronRight', 16)}
          </div>
        </button>
        ${catBudgetsHtml}
      </section>

      <!-- Recurring Templates -->
      <section class="section-card">
        <div class="section-header">
          <div class="section-title">固定花销快捷模板</div>
          <button class="cal-add-btn tap" id="btn-add-template">${I.render('plus', 14)} 新模板</button>
        </div>
        ${templatesHtml}
      </section>

      <!-- Custom Categories & Appearance -->
      <section class="section-card">
        <div class="section-header">
          <div class="section-title">个性化与主题美学</div>
        </div>

        <div class="setting-row">
          <div class="setting-left">
            <div class="setting-icon">${I.render(isDark ? 'moon' : 'sun', 18)}</div>
            <div>
              <div class="setting-title">显示外观</div>
              <div class="setting-desc">${isDark ? '曜石深林（暗色护眼）' : '宣纸暖瓷（浅色温润）'}</div>
            </div>
          </div>
          <div class="segmented-pills">
            <button class="seg-pill ${!isDark ? 'active' : ''}" data-set-theme="light">浅色</button>
            <button class="seg-pill ${isDark ? 'active' : ''}" data-set-theme="dark">深色</button>
          </div>
        </div>

        <div style="padding:12px 0;border-top:1px solid var(--border);">
          <div style="font-size:13px;font-weight:600;color:var(--text-secondary);margin-bottom:10px;">主题色系</div>
          <div class="swatch-row">
            <button class="swatch-btn tap ${accent === 'jade' ? 'active' : ''}" data-set-accent="jade">
              <span class="swatch-dot" style="background:#0F8F66"></span><span>墨翠</span>
            </button>
            <button class="swatch-btn tap ${accent === 'indigo' ? 'active' : ''}" data-set-accent="indigo">
              <span class="swatch-dot" style="background:#3B5BDB"></span><span>靛青</span>
            </button>
            <button class="swatch-btn tap ${accent === 'terracotta' ? 'active' : ''}" data-set-accent="terracotta">
              <span class="swatch-dot" style="background:#C85A32"></span><span>陶暖</span>
            </button>
          </div>
        </div>

        <button class="setting-row tap" id="btn-manage-categories">
          <div class="setting-left">
            <div class="setting-icon">${I.render('sparkles', 18)}</div>
            <div>
              <div class="setting-title">自定义收支分类</div>
              <div class="setting-desc">当前共 ${st.categories.length} 个分类，支持添加或管理</div>
            </div>
          </div>
          <div class="setting-right">${I.render('chevronRight', 16)}</div>
        </button>
      </section>

      <!-- Data & Local Backup -->
      <section class="section-card">
        <div class="section-header">
          <div class="section-title">数据导出与版本更新</div>
          <div class="section-sub">账单仅存本机</div>
        </div>

        <button class="setting-row tap" id="btn-check-update">
          <div class="setting-left">
            <div class="setting-icon" style="${ui.updateInfo ? 'background:var(--accent-soft);color:var(--accent);' : ''}">${I.render('update', 18)}</div>
            <div>
              <div class="setting-title">检查新版本</div>
              <div class="setting-desc">${ui.checkingUpdate ? '正在连接 GitHub 检测版本...' : (ui.updateInfo ? `发现新版本 ${ui.updateInfo.version}，点击一键升级` : `当前版本 v${curVer}，支持自动检测新版 APK`)}</div>
            </div>
          </div>
          <div class="setting-right">
            ${ui.updateInfo ? `<span class="update-badge">NEW</span>` : `<span class="num" style="font-size:12.5px;">v${curVer}</span>`}
            ${I.render('chevronRight', 16)}
          </div>
        </button>

        <button class="setting-row tap" id="btn-share-summary">
          <div class="setting-left">
            <div class="setting-icon">${I.render('share', 18)}</div>
            <div>
              <div class="setting-title">分享本月账单简报</div>
              <div class="setting-desc">生成精简文字报告发送给微信或备忘录</div>
            </div>
          </div>
          <div class="setting-right">${I.render('chevronRight', 16)}</div>
        </button>

        <button class="setting-row tap" id="btn-export-month-csv">
          <div class="setting-left">
            <div class="setting-icon">${I.render('download', 18)}</div>
            <div>
              <div class="setting-title">导出 ${formatMonthLabel(ui.currentMonth)} CSV</div>
              <div class="setting-desc">Excel 直接打开不乱码（UTF-8 BOM）</div>
            </div>
          </div>
          <div class="setting-right">${I.render('chevronRight', 16)}</div>
        </button>

        <button class="setting-row tap" id="btn-export-json">
          <div class="setting-left">
            <div class="setting-icon">${I.render('wallet', 18)}</div>
            <div>
              <div class="setting-title">导出完整 JSON 备份</div>
              <div class="setting-desc">保存所有账单、分类、预算与模板</div>
            </div>
          </div>
          <div class="setting-right">${I.render('chevronRight', 16)}</div>
        </button>

        <button class="setting-row tap" id="btn-import-json">
          <div class="setting-left">
            <div class="setting-icon">${I.render('upload', 18)}</div>
            <div>
              <div class="setting-title">从 JSON 备份恢复</div>
              <div class="setting-desc">迁移换机或恢复历史备份数据</div>
            </div>
          </div>
          <div class="setting-right">${I.render('chevronRight', 16)}</div>
        </button>

        <button class="setting-row tap" id="btn-clear-all" style="color:var(--danger);">
          <div class="setting-left">
            <div class="setting-icon" style="background:var(--danger-soft);color:var(--danger);">${I.render('trash', 18)}</div>
            <div>
              <div class="setting-title" style="color:var(--danger);">清空全部账单记录</div>
              <div class="setting-desc">保留自定义分类和预算设置</div>
            </div>
          </div>
          <div class="setting-right">${I.render('chevronRight', 16)}</div>
        </button>
      </section>

      <div style="text-align:center;font-size:12px;color:var(--text-tertiary);padding:4px 0 8px;">
        清账 · QingLedger v${curVer} · 账单 100% 本地私密存储
      </div>`;

    // Bind Manage events
    document.getElementById('btn-edit-total-budget').addEventListener('click', () => {
      S.haptic('tick');
      openDialog('monthlyBudget');
    });
    document.getElementById('btn-add-cat-budget').addEventListener('click', () => {
      S.haptic('tick');
      openDialog('categoryBudget', { categoryId: null });
    });
    mainEl.querySelectorAll('[data-edit-cat-budget]').forEach(el => {
      el.addEventListener('click', () => {
        S.haptic('tick');
        openDialog('categoryBudget', { categoryId: el.getAttribute('data-edit-cat-budget') });
      });
    });
    document.getElementById('btn-add-template').addEventListener('click', () => {
      S.haptic('tick');
      openDialog('addTemplate');
    });
    mainEl.querySelectorAll('[data-run-tpl]').forEach(btn => {
      btn.addEventListener('click', () => {
        S.haptic('confirm');
        const id = btn.getAttribute('data-run-tpl');
        const tpl = S.getState().templates.find(t => t.id === id);
        if (!tpl) return;
        const created = S.addTransaction({
          type: tpl.type,
          amount: tpl.amount,
          categoryId: tpl.categoryId,
          date: S.todayYMD(),
          note: tpl.note || tpl.title
        });
        showToast(`已入账「${tpl.title}」¥${S.formatMoney(tpl.amount)}`, () => {
          S.deleteTransaction(created.id);
          renderAll();
        });
        renderManage();
      });
    });
    mainEl.querySelectorAll('[data-del-tpl]').forEach(btn => {
      btn.addEventListener('click', () => {
        S.haptic('tick');
        S.deleteTemplate(btn.getAttribute('data-del-tpl'));
        showToast('模板已删除');
        renderManage();
      });
    });
    mainEl.querySelectorAll('[data-set-theme]').forEach(btn => {
      btn.addEventListener('click', () => {
        S.haptic('tick');
        S.updateSettings({ theme: btn.getAttribute('data-set-theme') });
        renderAll();
      });
    });
    mainEl.querySelectorAll('[data-set-accent]').forEach(btn => {
      btn.addEventListener('click', () => {
        S.haptic('tick');
        S.updateSettings({ accent: btn.getAttribute('data-set-accent') });
        renderAll();
      });
    });
    document.getElementById('btn-manage-categories').addEventListener('click', () => {
      S.haptic('tick');
      openDialog('customCategory');
    });
    document.getElementById('btn-check-update').addEventListener('click', () => {
      S.haptic('tick');
      if (ui.updateInfo) {
        openDialog('appUpdate');
        return;
      }
      triggerUpdateCheck(true);
    });
    document.getElementById('btn-share-summary').addEventListener('click', () => {
      S.haptic('confirm');
      S.shareMonthlySummary(ui.currentMonth);
      if (!S.hasAndroidBridge()) showToast('本月账单简报已复制到剪贴板');
    });
    document.getElementById('btn-export-month-csv').addEventListener('click', () => {
      S.haptic('confirm');
      S.exportCsvForMonth(ui.currentMonth);
      if (!S.hasAndroidBridge()) showToast('已导出本月 CSV 账单');
    });
    document.getElementById('btn-export-json').addEventListener('click', () => {
      S.haptic('confirm');
      S.exportJsonBackup();
      if (!S.hasAndroidBridge()) showToast('已导出完整 JSON 备份');
    });
    document.getElementById('btn-import-json').addEventListener('click', () => {
      S.haptic('tick');
      if (S.hasAndroidBridge() && typeof window.AndroidBridge.requestImportJson === 'function') {
        window.AndroidBridge.requestImportJson();
      } else {
        fileInput.value = '';
        fileInput.click();
      }
    });
    document.getElementById('btn-clear-all').addEventListener('click', () => {
      S.haptic('heavy');
      openDialog('confirmClear');
    });
  }

  // =========================================================================
  // 3-Second Add / Edit Expense Bottom Sheet
  // =========================================================================
  function openEditor(tx, presetDate) {
    const st = S.getState();
    if (tx) {
      ui.editor = {
        open: true,
        editId: tx.id,
        type: tx.type,
        expr: String(tx.amount),
        categoryId: tx.categoryId,
        date: tx.date,
        note: tx.note || ''
      };
    } else {
      const firstExp = st.categories.find(c => c.type === 'expense') || st.categories[0];
      ui.editor = {
        open: true,
        editId: null,
        type: 'expense',
        expr: '0',
        categoryId: firstExp.id,
        date: presetDate || S.todayYMD(),
        note: ''
      };
    }
    renderEditor();
    editorBackdrop.classList.add('open');
    editorBackdrop.setAttribute('aria-hidden', 'false');
  }

  function closeEditor() {
    ui.editor.open = false;
    editorBackdrop.classList.remove('open');
    editorBackdrop.setAttribute('aria-hidden', 'true');
  }

  function renderEditor() {
    const st = S.getState();
    const ed = ui.editor;
    const cats = st.categories.filter(c => c.type === ed.type);
    if (!cats.some(c => c.id === ed.categoryId) && cats.length) {
      ed.categoryId = cats[0].id;
    }
    const activeCat = S.getCategory(ed.categoryId);
    const hasOp = /[+\-]/.test(ed.expr.slice(1));
    const computed = S.evaluateAmountExpr(ed.expr);

    editorPanel.innerHTML = `
      <div class="sheet-handle"></div>
      <div class="sheet-top">
        <div class="segmented-pills">
          <button class="seg-pill ${ed.type === 'expense' ? 'active' : ''}" data-ed-type="expense">支出</button>
          <button class="seg-pill ${ed.type === 'income' ? 'active' : ''}" data-ed-type="income">收入</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          ${ed.editId ? `
            <button class="sheet-close-btn tap" id="btn-ed-delete" style="background:var(--danger-soft);color:var(--danger);" aria-label="删除账单">
              ${I.render('trash', 17)}
            </button>` : ''}
          <button class="sheet-close-btn tap" id="btn-ed-close" aria-label="关闭">${I.render('close', 18)}</button>
        </div>
      </div>

      <div class="amount-stage">
        <div class="amount-stage-left">
          <div class="cat-badge" style="background:${hexAlpha(activeCat.color, 0.16)};color:${activeCat.color}">
            ${I.render(activeCat.icon, 21)}
          </div>
          <div>
            <div style="font-size:14px;font-weight:700;">${esc(activeCat.name)}</div>
            <div style="font-size:11.5px;color:var(--text-tertiary);">${ed.editId ? '编辑记录' : '快速入账'}</div>
          </div>
        </div>
        <div class="amount-display">
          <div class="amount-expr num ${ed.type === 'income' ? 'income-color' : ''}">¥${esc(ed.expr)}</div>
          <div class="amount-preview num">${hasOp ? `= ¥${S.formatMoney(computed)}` : ''}</div>
        </div>
      </div>

      <div class="cat-grid">
        ${cats.map(c => {
          const sel = c.id === ed.categoryId;
          return `
            <button class="cat-item tap ${sel ? 'selected' : ''}" data-ed-cat="${c.id}">
              <div class="cat-item-icon" style="background:${hexAlpha(c.color, 0.15)};color:${c.color}">
                ${I.render(c.icon, 18)}
              </div>
              <span class="cat-item-label">${esc(c.name)}</span>
            </button>`;
        }).join('')}
      </div>

      <div class="meta-strip">
        <label class="meta-pill tap">
          ${I.render('calendar', 14)}
          <span>${formatShortDate(ed.date)}</span>
          <input type="date" id="ed-date-input" value="${ed.date}" />
        </label>
        <div class="note-input-wrap">
          ${I.render('note', 14)}
          <input type="text" id="ed-note-input" maxlength="40" placeholder="添加备注（如：午餐、打车...）" value="${esc(ed.note)}" />
        </div>
      </div>

      <div class="keypad">
        <button class="key-btn tap num" data-key="7">7</button>
        <button class="key-btn tap num" data-key="8">8</button>
        <button class="key-btn tap num" data-key="9">9</button>
        <button class="key-btn tap op" data-key="back" aria-label="退格">${I.render('backspace', 20)}</button>

        <button class="key-btn tap num" data-key="4">4</button>
        <button class="key-btn tap num" data-key="5">5</button>
        <button class="key-btn tap num" data-key="6">6</button>
        <button class="key-btn tap op" data-key="+">+</button>

        <button class="key-btn tap num" data-key="1">1</button>
        <button class="key-btn tap num" data-key="2">2</button>
        <button class="key-btn tap num" data-key="3">3</button>
        <button class="key-btn tap op" data-key="-">-</button>

        <button class="key-btn tap op" data-key="clear" style="font-size:14px;">清空</button>
        <button class="key-btn tap num" data-key="0">0</button>
        <button class="key-btn tap num" data-key=".">.</button>
        <button class="key-btn tap submit" data-key="submit">${hasOp ? '=' : (ed.editId ? '保存' : '完成')}</button>
      </div>`;

    // Events inside editor
    editorPanel.querySelectorAll('[data-ed-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        S.haptic('tick');
        ed.type = btn.getAttribute('data-ed-type');
        const first = st.categories.find(c => c.type === ed.type);
        if (first) ed.categoryId = first.id;
        renderEditor();
      });
    });

    document.getElementById('btn-ed-close').addEventListener('click', closeEditor);

    const delBtn = document.getElementById('btn-ed-delete');
    if (delBtn) {
      delBtn.addEventListener('click', () => {
        S.haptic('heavy');
        const res = S.deleteTransaction(ed.editId);
        closeEditor();
        if (res) {
          showToast('账单已删除', () => {
            S.restoreTransaction(res.item, res.index);
            renderAll();
          });
        }
        renderAll();
      });
    }

    editorPanel.querySelectorAll('[data-ed-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        S.haptic('tick');
        ed.categoryId = btn.getAttribute('data-ed-cat');
        renderEditor();
      });
    });

    document.getElementById('ed-date-input').addEventListener('change', (e) => {
      if (e.target.value) {
        ed.date = e.target.value;
        renderEditor();
      }
    });

    document.getElementById('ed-note-input').addEventListener('input', (e) => {
      ed.note = e.target.value;
    });

    editorPanel.querySelectorAll('[data-key]').forEach(btn => {
      btn.addEventListener('click', () => handleKeypad(btn.getAttribute('data-key')));
    });
  }

  function handleKeypad(key) {
    const ed = ui.editor;
    if (key === 'submit') {
      const hasOp = /[+\-]/.test(ed.expr.slice(1));
      if (hasOp) {
        S.haptic('tick');
        const val = S.evaluateAmountExpr(ed.expr);
        ed.expr = String(val);
        renderEditor();
        return;
      }
      const amount = S.evaluateAmountExpr(ed.expr);
      if (amount <= 0) {
        S.haptic('heavy');
        showToast('请输入大于 0 的金额');
        return;
      }
      S.haptic('confirm');
      if (ed.editId) {
        S.updateTransaction(ed.editId, {
          type: ed.type,
          amount,
          categoryId: ed.categoryId,
          date: ed.date,
          note: ed.note
        });
        showToast('账单修改已保存');
      } else {
        S.addTransaction({
          type: ed.type,
          amount,
          categoryId: ed.categoryId,
          date: ed.date,
          note: ed.note
        });
        // Jump view month to recorded month if different
        const recMonth = S.monthKeyOf(ed.date);
        if (recMonth !== ui.currentMonth) ui.currentMonth = recMonth;
        if (ui.activeTab === 'calendar') ui.calendarSelectedDate = ed.date;
        showToast(`已记一笔 ${ed.type === 'expense' ? '-' : '+'}¥${S.formatMoney(amount)}`);
      }
      closeEditor();
      renderAll();
      return;
    }

    S.haptic('tick');
    if (key === 'clear') {
      ed.expr = '0';
    } else if (key === 'back') {
      ed.expr = ed.expr.length <= 1 ? '0' : ed.expr.slice(0, -1);
    } else if (key === '+' || key === '-') {
      if (/[+\-]$/.test(ed.expr)) {
        ed.expr = ed.expr.slice(0, -1) + key;
      } else {
        ed.expr += key;
      }
    } else if (key === '.') {
      const lastSeg = ed.expr.split(/[+\-]/).pop();
      if (!lastSeg.includes('.')) {
        ed.expr += lastSeg === '' ? '0.' : '.';
      }
    } else {
      // Digit 0-9
      const parts = ed.expr.split(/[+\-]/);
      const lastSeg = parts[parts.length - 1];
      if (lastSeg.includes('.') && lastSeg.split('.')[1].length >= 2) return;
      if (ed.expr === '0') {
        ed.expr = key;
      } else if (lastSeg === '0') {
        ed.expr = ed.expr.slice(0, -1) + key;
      } else if (ed.expr.length < 16) {
        ed.expr += key;
      }
    }
    renderEditor();
  }

  editorBackdrop.addEventListener('click', (e) => {
    if (e.target === editorBackdrop) closeEditor();
  });

  // =========================================================================
  // Dialog Layer (Month Picker / Budgets / Templates / Custom Categories)
  // =========================================================================
  function openDialog(kind, extra) {
    ui.dialog = { ...ui.dialog, open: true, kind, ...(extra || {}) };
    renderDialog();
    dialogBackdrop.classList.add('open');
    dialogBackdrop.setAttribute('aria-hidden', 'false');
  }

  function closeDialog() {
    ui.dialog.open = false;
    dialogBackdrop.classList.remove('open');
    dialogBackdrop.setAttribute('aria-hidden', 'true');
  }

  function renderDialog() {
    const st = S.getState();
    const d = ui.dialog;

    if (d.kind === 'monthPicker') {
      const y = d.pickerYear;
      const activeMonths = new Set(st.transactions.map(t => t.date.slice(0, 7)));
      dialogCard.innerHTML = `
        <div class="dialog-title">
          <button class="month-arrow tap" id="dlg-prev-yr">${I.render('chevronLeft', 18)}</button>
          <span class="num">${y}年</span>
          <button class="month-arrow tap" id="dlg-next-yr">${I.render('chevronRight', 18)}</button>
        </div>
        <div class="month-grid">
          ${Array.from({ length: 12 }, (_, idx) => {
            const mk = `${y}-${S.pad2(idx + 1)}`;
            const isSel = mk === ui.currentMonth;
            const hasData = activeMonths.has(mk);
            return `
              <button class="month-cell tap ${isSel ? 'active' : ''}" data-pick-month="${mk}">
                <span>${idx + 1}月</span>
                ${hasData ? '<span class="month-dot"></span>' : ''}
              </button>`;
          }).join('')}
        </div>
        <div class="dialog-actions">
          <button class="btn-secondary tap" id="dlg-jump-today">回到本月</button>
          <button class="btn-primary tap" id="dlg-close">关闭</button>
        </div>`;

      document.getElementById('dlg-prev-yr').addEventListener('click', () => {
        d.pickerYear -= 1;
        renderDialog();
      });
      document.getElementById('dlg-next-yr').addEventListener('click', () => {
        d.pickerYear += 1;
        renderDialog();
      });
      dialogCard.querySelectorAll('[data-pick-month]').forEach(btn => {
        btn.addEventListener('click', () => {
          S.haptic('tick');
          ui.currentMonth = btn.getAttribute('data-pick-month');
          ui.selectedDonutId = null;
          ui.selectedBarIdx = null;
          const today = S.todayYMD();
          ui.calendarSelectedDate = today.startsWith(ui.currentMonth) ? today : `${ui.currentMonth}-01`;
          closeDialog();
          renderAll();
        });
      });
      document.getElementById('dlg-jump-today').addEventListener('click', () => {
        ui.currentMonth = S.monthKeyOf(S.todayYMD());
        ui.calendarSelectedDate = S.todayYMD();
        closeDialog();
        renderAll();
      });
      document.getElementById('dlg-close').addEventListener('click', closeDialog);
      return;
    }

    if (d.kind === 'monthlyBudget') {
      dialogCard.innerHTML = `
        <div class="dialog-title">
          <span>设置月度总预算</span>
          <button class="sheet-close-btn tap" id="dlg-close">${I.render('close', 17)}</button>
        </div>
        <div class="field-group">
          <label class="field-label">每月计划支出上限（元，填 0 为不限制）</label>
          <input class="field-input num" id="dlg-budget-input" type="number" inputmode="decimal" step="100" min="0" value="${st.budget.monthlyTotal || ''}" placeholder="例如：4500" />
        </div>
        <div class="dialog-actions">
          <button class="btn-secondary tap" id="dlg-cancel">取消</button>
          <button class="btn-primary tap" id="dlg-save">保存预算</button>
        </div>`;

      const inp = document.getElementById('dlg-budget-input');
      setTimeout(() => inp && inp.focus(), 60);
      document.getElementById('dlg-close').addEventListener('click', closeDialog);
      document.getElementById('dlg-cancel').addEventListener('click', closeDialog);
      document.getElementById('dlg-save').addEventListener('click', () => {
        S.haptic('confirm');
        S.setMonthlyBudget(parseFloat(inp.value) || 0);
        closeDialog();
        showToast('月度总预算已更新');
        renderAll();
      });
      return;
    }

    if (d.kind === 'categoryBudget') {
      const expCats = st.categories.filter(c => c.type === 'expense');
      const selCat = d.categoryId || expCats[0].id;
      const curLimit = st.budget.byCategory[selCat] || '';
      dialogCard.innerHTML = `
        <div class="dialog-title">
          <span>设置分类月预算</span>
          <button class="sheet-close-btn tap" id="dlg-close">${I.render('close', 17)}</button>
        </div>
        <div class="field-group">
          <label class="field-label">选择支出分类</label>
          <select class="field-select" id="dlg-cb-cat">
            ${expCats.map(c => `<option value="${c.id}" ${c.id === selCat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field-group">
          <label class="field-label">每月限额（元，留空或填 0 可取消）</label>
          <input class="field-input num" id="dlg-cb-amt" type="number" inputmode="decimal" min="0" value="${curLimit}" placeholder="例如：1200" />
        </div>
        <div class="dialog-actions">
          ${curLimit ? '<button class="btn-danger tap" id="dlg-cb-remove">移除限额</button>' : ''}
          <button class="btn-primary tap" id="dlg-save">保存</button>
        </div>`;

      const sel = document.getElementById('dlg-cb-cat');
      const inp = document.getElementById('dlg-cb-amt');
      sel.addEventListener('change', () => {
        inp.value = st.budget.byCategory[sel.value] || '';
      });
      document.getElementById('dlg-close').addEventListener('click', closeDialog);
      const rmBtn = document.getElementById('dlg-cb-remove');
      if (rmBtn) {
        rmBtn.addEventListener('click', () => {
          S.setCategoryBudget(sel.value, 0);
          closeDialog();
          showToast('已移除该分类限额');
          renderAll();
        });
      }
      document.getElementById('dlg-save').addEventListener('click', () => {
        S.haptic('confirm');
        S.setCategoryBudget(sel.value, parseFloat(inp.value) || 0);
        closeDialog();
        showToast('分类预算已更新');
        renderAll();
      });
      return;
    }

    if (d.kind === 'addTemplate') {
      const expCats = st.categories.filter(c => c.type === 'expense');
      dialogCard.innerHTML = `
        <div class="dialog-title">
          <span>新增固定花销模板</span>
          <button class="sheet-close-btn tap" id="dlg-close">${I.render('close', 17)}</button>
        </div>
        <div class="field-group">
          <label class="field-label">模板名称</label>
          <input class="field-input" id="dlg-tpl-title" maxlength="20" placeholder="例如：每月宽带费、健身房月卡" />
        </div>
        <div class="field-group">
          <label class="field-label">金额（元）</label>
          <input class="field-input num" id="dlg-tpl-amt" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="例如：99" />
        </div>
        <div class="field-group">
          <label class="field-label">所属分类</label>
          <select class="field-select" id="dlg-tpl-cat">
            ${expCats.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="dialog-actions">
          <button class="btn-secondary tap" id="dlg-cancel">取消</button>
          <button class="btn-primary tap" id="dlg-save">添加模板</button>
        </div>`;

      document.getElementById('dlg-close').addEventListener('click', closeDialog);
      document.getElementById('dlg-cancel').addEventListener('click', closeDialog);
      document.getElementById('dlg-save').addEventListener('click', () => {
        const title = document.getElementById('dlg-tpl-title').value.trim();
        const amt = parseFloat(document.getElementById('dlg-tpl-amt').value);
        if (!title || !amt || amt <= 0) {
          showToast('请填写模板名称和有效金额');
          return;
        }
        S.haptic('confirm');
        S.addTemplate({
          title,
          type: 'expense',
          amount: amt,
          categoryId: document.getElementById('dlg-tpl-cat').value
        });
        closeDialog();
        showToast('模板添加成功');
        renderAll();
      });
      return;
    }

    if (d.kind === 'customCategory') {
      dialogCard.innerHTML = `
        <div class="dialog-title">
          <span>新增自定义分类</span>
          <button class="sheet-close-btn tap" id="dlg-close">${I.render('close', 17)}</button>
        </div>
        <div class="field-group">
          <label class="field-label">类型</label>
          <div class="segmented-pills" style="width:fit-content;">
            <button class="seg-pill ${d.customType === 'expense' ? 'active' : ''}" data-cc-type="expense">支出分类</button>
            <button class="seg-pill ${d.customType === 'income' ? 'active' : ''}" data-cc-type="income">收入分类</button>
          </div>
        </div>
        <div class="field-group">
          <label class="field-label">分类名称</label>
          <input class="field-input" id="dlg-cc-name" maxlength="8" placeholder="例如：宠物开销、数码装备" />
        </div>
        <div class="field-group">
          <label class="field-label">选择图标</label>
          <div class="mini-pick-grid">
            ${I.customPickable.slice(0, 18).map(k => `
              <button class="mini-icon-opt tap ${d.customIcon === k ? 'active' : ''}" data-cc-icon="${k}">
                ${I.render(k, 18)}
              </button>`).join('')}
          </div>
        </div>
        <div class="field-group">
          <label class="field-label">选择色标</label>
          <div class="color-pick-row">
            ${S.COLOR_SWATCHES.map(col => `
              <button class="color-opt tap ${d.customColor === col ? 'active' : ''}" data-cc-color="${col}" style="background:${col}"></button>`).join('')}
          </div>
        </div>
        <div class="dialog-actions">
          <button class="btn-secondary tap" id="dlg-cancel">取消</button>
          <button class="btn-primary tap" id="dlg-save">创建分类</button>
        </div>`;

      document.getElementById('dlg-close').addEventListener('click', closeDialog);
      document.getElementById('dlg-cancel').addEventListener('click', closeDialog);
      dialogCard.querySelectorAll('[data-cc-type]').forEach(btn => {
        btn.addEventListener('click', () => {
          d.customType = btn.getAttribute('data-cc-type');
          renderDialog();
        });
      });
      dialogCard.querySelectorAll('[data-cc-icon]').forEach(btn => {
        btn.addEventListener('click', () => {
          d.customIcon = btn.getAttribute('data-cc-icon');
          renderDialog();
        });
      });
      dialogCard.querySelectorAll('[data-cc-color]').forEach(btn => {
        btn.addEventListener('click', () => {
          d.customColor = btn.getAttribute('data-cc-color');
          renderDialog();
        });
      });
      document.getElementById('dlg-save').addEventListener('click', () => {
        const name = document.getElementById('dlg-cc-name').value.trim();
        if (!name) {
          showToast('请输入分类名称');
          return;
        }
        S.haptic('confirm');
        S.addCategory({ name, type: d.customType, icon: d.customIcon, color: d.customColor });
        closeDialog();
        showToast(`已添加分类「${name}」`);
        renderAll();
      });
      return;
    }

    if (d.kind === 'appUpdate' && ui.updateInfo) {
      const info = ui.updateInfo;
      const sizeKb = info.size ? `${(info.size / 1024).toFixed(1)} KB` : '';
      dialogCard.innerHTML = `
        <div class="dialog-title">
          <span style="display:flex;align-items:center;gap:8px;">
            <span>发现新版本</span>
            <span class="update-badge num">${esc(info.version)}</span>
          </span>
          <button class="sheet-close-btn tap" id="dlg-close">${I.render('close', 17)}</button>
        </div>
        <div style="font-size:12.5px;color:var(--text-tertiary);margin:-6px 0 10px;">
          当前版本 v${S.getAppVersion()}${sizeKb ? ` · 安装包 ${sizeKb}` : ''} · 覆盖安装保留所有账单
        </div>
        <div class="update-notes-box">${esc(info.notes || '包含最新界面优化与功能改进。')}</div>
        ${ui.updateDownloading ? `
          <div class="update-progress-wrap">
            <div class="update-progress-row">
              <span>正在下载安装包...</span>
              <span class="num">${ui.updateProgress}%</span>
            </div>
            <div class="budget-track">
              <div class="budget-fill" style="width:${ui.updateProgress}%"></div>
            </div>
          </div>` : ''}
        <div class="dialog-actions" style="justify-content:space-between;">
          <button class="btn-secondary tap" id="dlg-open-web">浏览器下载</button>
          <div style="display:flex;gap:8px;">
            <button class="btn-secondary tap" id="dlg-later">稍后</button>
            <button class="btn-primary tap" id="dlg-install-now" ${ui.updateDownloading ? 'disabled style="opacity:0.6;"' : ''}>
              ${ui.updateDownloading ? '下载中...' : '立即升级'}
            </button>
          </div>
        </div>`;

      document.getElementById('dlg-close').addEventListener('click', closeDialog);
      document.getElementById('dlg-later').addEventListener('click', closeDialog);
      document.getElementById('dlg-open-web').addEventListener('click', () => {
        S.haptic('tick');
        const target = info.htmlUrl || info.apkUrl;
        if (S.hasAndroidBridge() && typeof window.AndroidBridge.openExternalUrl === 'function') {
          window.AndroidBridge.openExternalUrl(target);
        } else {
          window.open(target, '_blank');
        }
      });
      document.getElementById('dlg-install-now').addEventListener('click', () => {
        if (ui.updateDownloading) return;
        S.haptic('confirm');
        if (S.hasAndroidBridge() && typeof window.AndroidBridge.downloadAndInstallUpdate === 'function' && info.apkUrl) {
          ui.updateDownloading = true;
          ui.updateProgress = 0;
          renderDialog();
          window.AndroidBridge.downloadAndInstallUpdate(info.apkUrl);
        } else {
          window.open(info.apkUrl || info.htmlUrl, '_blank');
        }
      });
      return;
    }

    if (d.kind === 'confirmClear') {
      dialogCard.innerHTML = `
        <div class="dialog-title">
          <span>清空全部账单？</span>
          <button class="sheet-close-btn tap" id="dlg-close">${I.render('close', 17)}</button>
        </div>
        <p style="margin:0 0 14px;font-size:14px;color:var(--text-secondary);line-height:1.55;">
          此操作将删除所有月份的收支明细记录（保留你的预算、分类和快捷模板）。建议先导出 JSON 备份。
        </p>
        <div class="dialog-actions">
          <button class="btn-secondary tap" id="dlg-cancel">取消</button>
          <button class="btn-danger tap" id="dlg-confirm-wipe">确认清空</button>
        </div>`;

      document.getElementById('dlg-close').addEventListener('click', closeDialog);
      document.getElementById('dlg-cancel').addEventListener('click', closeDialog);
      document.getElementById('dlg-confirm-wipe').addEventListener('click', () => {
        S.haptic('heavy');
        S.clearAllTransactions();
        closeDialog();
        showToast('已清空所有账单记录');
        renderAll();
      });
    }
  }

  dialogBackdrop.addEventListener('click', (e) => {
    if (e.target === dialogBackdrop) closeDialog();
  });

  // Web JSON restore fallback
  fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      window.__onImportedJson(String(reader.result || ''));
    };
    reader.readAsText(file, 'utf-8');
  });

  // =========================================================================
  // Android Native Hooks
  // =========================================================================
  window.__setSafeArea = function (topPx, bottomPx) {
    document.documentElement.style.setProperty('--safe-top', `${Math.max(0, Number(topPx) || 0)}px`);
    document.documentElement.style.setProperty('--safe-bottom', `${Math.max(0, Number(bottomPx) || 0)}px`);
  };

  window.__onAndroidBack = function () {
    if (ui.dialog.open) {
      closeDialog();
      return 'handled';
    }
    if (ui.editor.open) {
      closeEditor();
      return 'handled';
    }
    if (ui.searchOpen) {
      ui.searchOpen = false;
      ui.searchQuery = '';
      renderAll();
      return 'handled';
    }
    if (ui.activeTab !== 'ledger') {
      ui.activeTab = 'ledger';
      renderAll();
      return 'handled';
    }
    return 'exit';
  };

  window.__onImportedJson = function (rawText) {
    try {
      const count = S.importJsonBackup(rawText);
      showToast(`恢复成功，共导入 ${count} 条账单`);
      renderAll();
    } catch (err) {
      showToast('恢复失败：备份文件格式不正确');
    }
  };

  window.__onExportDone = function (msg) {
    if (msg) showToast(msg);
  };

  function triggerUpdateCheck(manual) {
    if (ui.checkingUpdate) return;
    if (S.hasAndroidBridge() && typeof window.AndroidBridge.checkForUpdate === 'function') {
      ui.checkingUpdate = true;
      if (ui.activeTab === 'manage') renderManage();
      window.AndroidBridge.checkForUpdate(Boolean(manual));
    } else if (manual) {
      showToast(`当前为网页预览版 v${S.getAppVersion()}`);
    }
  }

  window.__onUpdateCheckResult = function (rawJson) {
    ui.checkingUpdate = false;
    try {
      const res = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
      if (res && res.hasUpdate) {
        ui.updateInfo = res;
        renderAll();
        if (res.manual) {
          openDialog('appUpdate');
        }
      } else if (res && res.manual) {
        if (res.error) showToast(`检查更新失败：${res.error}`);
        else showToast(`当前已是最新版本 v${S.getAppVersion()}`);
        if (ui.activeTab === 'manage') renderManage();
      } else if (ui.activeTab === 'manage') {
        renderManage();
      }
    } catch (e) {
      if (ui.activeTab === 'manage') renderManage();
    }
  };

  window.__onUpdateDownloadProgress = function (pct) {
    ui.updateProgress = Math.max(0, Math.min(100, Number(pct) || 0));
    if (ui.dialog.open && ui.dialog.kind === 'appUpdate') {
      renderDialog();
    }
  };

  window.__onUpdateDownloadResult = function (ok, msg) {
    ui.updateDownloading = false;
    if (ok) {
      closeDialog();
      if (msg) showToast(msg);
    } else {
      if (ui.dialog.open && ui.dialog.kind === 'appUpdate') renderDialog();
      showToast(msg || '下载失败，可尝试点击“浏览器下载”');
    }
  };

  // =========================================================================
  // Master Render & Boot
  // =========================================================================
  function renderAll() {
    S.syncNativeTheme();
    renderTopbar();
    renderDock();
    if (ui.activeTab === 'ledger') renderLedger();
    else if (ui.activeTab === 'analytics') renderAnalytics();
    else if (ui.activeTab === 'calendar') renderCalendar();
    else if (ui.activeTab === 'manage') renderManage();
  }

  renderAll();
  // Silently check for newer GitHub Release APK shortly after startup
  setTimeout(() => triggerUpdateCheck(false), 1800);
})();
