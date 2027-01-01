/* 清账 · QingLedger — Local-First Financial Data Store & Android Native Bridge */
(function (global) {
  const STORAGE_KEY = 'qingzhang_ledger_v1';

  const DEFAULT_CATEGORIES = [
    // Expense
    { id: 'cat_dining', name: '餐饮美食', type: 'expense', icon: 'dining', color: '#D96B38' },
    { id: 'cat_coffee', name: '饮品咖啡', type: 'expense', icon: 'coffee', color: '#8C5A3C' },
    { id: 'cat_groceries', name: '买菜日用', type: 'expense', icon: 'groceries', color: '#2D8A68' },
    { id: 'cat_transport', name: '交通出行', type: 'expense', icon: 'transport', color: '#3A6EA5' },
    { id: 'cat_shopping', name: '购物消费', type: 'expense', icon: 'shopping', color: '#B5536E' },
    { id: 'cat_housing', name: '居住房租', type: 'expense', icon: 'housing', color: '#5D5588' },
    { id: 'cat_utilities', name: '水电通讯', type: 'expense', icon: 'utilities', color: '#C98A2E' },
    { id: 'cat_entertainment', name: '休闲娱乐', type: 'expense', icon: 'entertainment', color: '#7B5EA7' },
    { id: 'cat_medical', name: '医疗健康', type: 'expense', icon: 'medical', color: '#C84E53' },
    { id: 'cat_education', name: '学习成长', type: 'expense', icon: 'education', color: '#2A7E87' },
    { id: 'cat_social', name: '人情社交', type: 'expense', icon: 'social', color: '#C26B4A' },
    { id: 'cat_other', name: '其他支出', type: 'expense', icon: 'other', color: '#6F7673' },
    // Income
    { id: 'cat_salary', name: '工资薪水', type: 'income', icon: 'salary', color: '#0F8F66' },
    { id: 'cat_bonus', name: '奖金补贴', type: 'income', icon: 'bonus', color: '#C98A2E' },
    { id: 'cat_freelance', name: '副业兼职', type: 'income', icon: 'freelance', color: '#3A6EA5' },
    { id: 'cat_invest', name: '理财收益', type: 'income', icon: 'invest', color: '#2D8A68' },
    { id: 'cat_refund', name: '报销退款', type: 'income', icon: 'refund', color: '#2A7E87' },
    { id: 'cat_gift', name: '红包礼金', type: 'income', icon: 'gift', color: '#C84E53' }
  ];

  const DEFAULT_ACCOUNTS = [
    { id: 'acct_wechat', name: '微信支付', icon: 'wechat', color: '#1AAD6E' },
    { id: 'acct_alipay', name: '支付宝', icon: 'alipay', color: '#2B7DE9' },
    { id: 'acct_bank', name: '银行卡', icon: 'bank', color: '#4E5D78' },
    { id: 'acct_credit', name: '信用卡', icon: 'credit', color: '#9E5840' },
    { id: 'acct_cash', name: '现金', icon: 'cash', color: '#8A795D' }
  ];

  const DEFAULT_TEMPLATES = [
    { id: 'tpl_rent', title: '每月房租', type: 'expense', amount: 2200, categoryId: 'cat_housing', accountId: 'acct_bank', note: '月度房租' },
    { id: 'tpl_phone', title: '手机话费', type: 'expense', amount: 59, categoryId: 'cat_utilities', accountId: 'acct_wechat', note: '每月套餐话费' },
    { id: 'tpl_commute', title: '地铁通勤', type: 'expense', amount: 8, categoryId: 'cat_transport', accountId: 'acct_alipay', note: '上下班地铁' },
    { id: 'tpl_coffee', title: '早间咖啡', type: 'expense', amount: 18, categoryId: 'cat_coffee', accountId: 'acct_wechat', note: '冰美式' }
  ];

  const COLOR_SWATCHES = [
    '#D96B38', '#2D8A68', '#3A6EA5', '#B5536E', '#5D5588',
    '#C98A2E', '#2A7E87', '#C84E53', '#7B5EA7', '#6F7673'
  ];

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatDateYMD(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function todayYMD() {
    return formatDateYMD(new Date());
  }

  function monthKeyOf(ymd) {
    return ymd.slice(0, 7);
  }

  function shiftMonth(ym, delta) {
    const [y, m] = ym.split('-').map(Number);
    const dt = new Date(y, m - 1 + delta, 1);
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}`;
  }

  function daysInMonth(ym) {
    const [y, m] = ym.split('-').map(Number);
    return new Date(y, m, 0).getDate();
  }

  function uid() {
    return 'tx_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function buildSampleTransactions() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const todayD = now.getDate();

    const cur = (day) => `${y}-${pad2(m)}-${pad2(Math.min(day, todayD))}`;
    const prevDate = new Date(y, m - 2, 1);
    const py = prevDate.getFullYear();
    const pm = prevDate.getMonth() + 1;
    const prev = (day) => `${py}-${pad2(pm)}-${pad2(Math.min(day, 28))}`;

    // Build tasteful, realistic monthly records relative to today
    const items = [
      { type: 'income', amount: 11500, categoryId: 'cat_salary', accountId: 'acct_bank', date: cur(1), time: '09:30', note: '本月工资到账' },
      { type: 'expense', amount: 2200, categoryId: 'cat_housing', accountId: 'acct_bank', date: cur(1), time: '10:05', note: '公寓月租' },
      { type: 'expense', amount: 36.5, categoryId: 'cat_dining', accountId: 'acct_wechat', date: cur(Math.max(1, todayD)), time: '12:18', note: '工作日轻食午餐' },
      { type: 'expense', amount: 19, categoryId: 'cat_coffee', accountId: 'acct_wechat', date: cur(Math.max(1, todayD)), time: '08:52', note: '燕麦拿铁' },
      { type: 'expense', amount: 8, categoryId: 'cat_transport', accountId: 'acct_alipay', date: cur(Math.max(1, todayD)), time: '08:25', note: '早高峰地铁' }
    ];

    if (todayD >= 2) {
      items.push(
        { type: 'expense', amount: 128.8, categoryId: 'cat_groceries', accountId: 'acct_alipay', date: cur(Math.max(1, todayD - 1)), time: '18:40', note: '山姆生鲜水果蔬菜' },
        { type: 'expense', amount: 59, categoryId: 'cat_utilities', accountId: 'acct_wechat', date: cur(Math.max(1, todayD - 1)), time: '11:12', note: '每月手机话费' }
      );
    }
    if (todayD >= 4) {
      items.push(
        { type: 'expense', amount: 268, categoryId: 'cat_shopping', accountId: 'acct_credit', date: cur(Math.max(1, todayD - 3)), time: '20:15', note: '冬季针织衫' },
        { type: 'expense', amount: 86, categoryId: 'cat_dining', accountId: 'acct_wechat', date: cur(Math.max(1, todayD - 2)), time: '19:22', note: '晚饭牛肉面与小菜' }
      );
    }
    if (todayD >= 7) {
      items.push(
        { type: 'expense', amount: 158, categoryId: 'cat_social', accountId: 'acct_wechat', date: cur(Math.max(1, todayD - 5)), time: '21:10', note: '和朋友周末聚餐 AA' },
        { type: 'expense', amount: 45, categoryId: 'cat_entertainment', accountId: 'acct_alipay', date: cur(Math.max(1, todayD - 6)), time: '15:30', note: '周末电影票' },
        { type: 'income', amount: 320, categoryId: 'cat_refund', accountId: 'acct_bank', date: cur(Math.max(1, todayD - 4)), time: '16:00', note: '差旅交通报销' }
      );
    }

    // Always add clean previous month baseline so MoM comparison works immediately
    items.push(
      { type: 'income', amount: 11200, categoryId: 'cat_salary', accountId: 'acct_bank', date: prev(1), time: '09:30', note: '上月工资' },
      { type: 'expense', amount: 2200, categoryId: 'cat_housing', accountId: 'acct_bank', date: prev(2), time: '10:00', note: '上月房租' },
      { type: 'expense', amount: 640, categoryId: 'cat_dining', accountId: 'acct_wechat', date: prev(8), time: '12:30', note: '上月餐饮汇总' },
      { type: 'expense', amount: 310, categoryId: 'cat_groceries', accountId: 'acct_alipay', date: prev(14), time: '18:20', note: '商超采购' },
      { type: 'expense', amount: 420, categoryId: 'cat_shopping', accountId: 'acct_credit', date: prev(19), time: '21:05', note: '日用与衣物' },
      { type: 'expense', amount: 165, categoryId: 'cat_transport', accountId: 'acct_alipay', date: prev(24), time: '08:40', note: '月度出行交通' }
    );

    return items.map((item, idx) => ({
      id: 'sample_' + idx + '_' + Date.now().toString(36),
      ...item,
      createdAt: Date.now() - idx * 60000
    }));
  }

  function createDefaultState() {
    return {
      version: 1,
      isSampleData: true,
      transactions: buildSampleTransactions(),
      categories: DEFAULT_CATEGORIES.slice(),
      accounts: DEFAULT_ACCOUNTS.slice(),
      templates: DEFAULT_TEMPLATES.slice(),
      budget: {
        monthlyTotal: 4500,
        byCategory: {
          cat_dining: 1200,
          cat_shopping: 800,
          cat_coffee: 250
        }
      },
      settings: {
        theme: 'light', // 'light' | 'dark'
        accent: 'jade', // 'jade' | 'indigo' | 'terracotta'
        hideAmounts: false,
        defaultAccountId: 'acct_wechat'
      }
    };
  }

  function hasAndroidBridge() {
    return typeof global.AndroidBridge !== 'undefined' && global.AndroidBridge !== null;
  }

  function loadInitialState() {
    let raw = null;
    try {
      if (hasAndroidBridge() && typeof global.AndroidBridge.loadData === 'function') {
        const nativeRaw = global.AndroidBridge.loadData();
        if (nativeRaw && nativeRaw.length > 2) raw = nativeRaw;
      }
    } catch (e) {}

    if (!raw) {
      try {
        raw = global.localStorage.getItem(STORAGE_KEY);
      } catch (e) {}
    }

    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.transactions)) {
          const def = createDefaultState();
          return {
            version: 1,
            isSampleData: Boolean(parsed.isSampleData),
            transactions: parsed.transactions,
            categories: Array.isArray(parsed.categories) && parsed.categories.length ? parsed.categories : def.categories,
            accounts: Array.isArray(parsed.accounts) && parsed.accounts.length ? parsed.accounts : def.accounts,
            templates: Array.isArray(parsed.templates) ? parsed.templates : def.templates,
            budget: {
              monthlyTotal: typeof parsed.budget?.monthlyTotal === 'number' ? parsed.budget.monthlyTotal : def.budget.monthlyTotal,
              byCategory: parsed.budget?.byCategory || {}
            },
            settings: {
              ...def.settings,
              ...(parsed.settings || {})
            }
          };
        }
      } catch (e) {}
    }
    return createDefaultState();
  }

  let state = loadInitialState();

  function persist() {
    const json = JSON.stringify(state);
    try {
      global.localStorage.setItem(STORAGE_KEY, json);
    } catch (e) {}
    try {
      if (hasAndroidBridge() && typeof global.AndroidBridge.saveData === 'function') {
        global.AndroidBridge.saveData(json);
      }
    } catch (e) {}
  }

  function evaluateAmountExpr(expr) {
    if (typeof expr === 'number') return Math.round(expr * 100) / 100;
    const cleaned = String(expr || '').replace(/\s+/g, '').replace(/[+\-]+$/, '');
    if (!cleaned) return 0;
    // Strict tokenizer: only digits, decimal point, +, -
    const tokens = cleaned.match(/[+\-]?(\d+\.?\d*|\.\d+)/g);
    if (!tokens) return 0;
    let total = 0;
    for (const tok of tokens) {
      const v = parseFloat(tok);
      if (!Number.isFinite(v)) return 0;
      total += v;
    }
    if (total < 0) total = 0;
    if (total > 99999999.99) total = 99999999.99;
    return Math.round(total * 100) / 100;
  }

  function formatMoney(n, hide) {
    if (hide) return '****';
    const num = Number(n) || 0;
    return num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatCompactMoney(n) {
    const num = Number(n) || 0;
    if (num >= 10000) return (num / 10000).toFixed(1).replace(/\.0$/, '') + 'w';
    if (num >= 1000) return Math.round(num).toString();
    return num % 1 === 0 ? num.toString() : num.toFixed(1);
  }

  function haptic(kind) {
    try {
      if (hasAndroidBridge() && typeof global.AndroidBridge.haptic === 'function') {
        global.AndroidBridge.haptic(kind || 'tick');
      }
    } catch (e) {}
  }

  function syncNativeTheme() {
    const isDark = state.settings.theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-accent', state.settings.accent || 'jade');
    try {
      if (hasAndroidBridge() && typeof global.AndroidBridge.setSystemBars === 'function') {
        global.AndroidBridge.setSystemBars(isDark);
      }
    } catch (e) {}
  }

  function buildCsv(transactions) {
    const catMap = Object.fromEntries(state.categories.map(c => [c.id, c.name]));
    const acctMap = Object.fromEntries(state.accounts.map(a => [a.id, a.name]));
    const header = ['日期', '时间', '类型', '分类', '金额(元)', '账户', '备注'];
    const escapeCsv = (s) => {
      const str = String(s ?? '');
      return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const rows = [header.join(',')];
    const sorted = transactions.slice().sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
    for (const t of sorted) {
      rows.push([
        t.date,
        t.time || '00:00',
        t.type === 'income' ? '收入' : '支出',
        catMap[t.categoryId] || '其他',
        t.amount.toFixed(2),
        acctMap[t.accountId] || '默认账户',
        t.note || ''
      ].map(escapeCsv).join(','));
    }
    return '\uFEFF' + rows.join('\r\n');
  }

  function exportFile(filename, mime, content) {
    if (hasAndroidBridge() && typeof global.AndroidBridge.exportFile === 'function') {
      global.AndroidBridge.exportFile(filename, mime, content);
      return true;
    }
    try {
      const blob = new Blob([content], { type: mime + ';charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch (e) {
      return false;
    }
  }

  function shareText(title, text) {
    if (hasAndroidBridge() && typeof global.AndroidBridge.shareText === 'function') {
      global.AndroidBridge.shareText(title, text);
      return true;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
      return true;
    }
    return false;
  }

  global.LedgerStore = {
    getState: () => state,
    persist,
    syncNativeTheme,
    haptic,
    hasAndroidBridge,
    uid,
    pad2,
    todayYMD,
    monthKeyOf,
    shiftMonth,
    daysInMonth,
    evaluateAmountExpr,
    formatMoney,
    formatCompactMoney,
    COLOR_SWATCHES,

    getCategory(id) {
      return state.categories.find(c => c.id === id) || state.categories[0];
    },
    getAccount(id) {
      return state.accounts.find(a => a.id === id) || state.accounts[0];
    },

    addTransaction(tx) {
      const entry = {
        id: uid(),
        type: tx.type === 'income' ? 'income' : 'expense',
        amount: Math.round(Number(tx.amount) * 100) / 100,
        categoryId: tx.categoryId,
        accountId: tx.accountId || state.settings.defaultAccountId,
        date: tx.date || todayYMD(),
        time: tx.time || (() => { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; })(),
        note: (tx.note || '').trim(),
        createdAt: Date.now()
      };
      state.transactions.unshift(entry);
      state.settings.defaultAccountId = entry.accountId;
      persist();
      return entry;
    },

    updateTransaction(id, patch) {
      const idx = state.transactions.findIndex(t => t.id === id);
      if (idx < 0) return null;
      state.transactions[idx] = {
        ...state.transactions[idx],
        ...patch,
        amount: Math.round(Number(patch.amount ?? state.transactions[idx].amount) * 100) / 100,
        note: (patch.note ?? state.transactions[idx].note).trim()
      };
      persist();
      return state.transactions[idx];
    },

    deleteTransaction(id) {
      const idx = state.transactions.findIndex(t => t.id === id);
      if (idx < 0) return null;
      const [removed] = state.transactions.splice(idx, 1);
      persist();
      return { item: removed, index: idx };
    },

    restoreTransaction(item, index) {
      if (!item) return;
      state.transactions.splice(Math.min(index, state.transactions.length), 0, item);
      persist();
    },

    addCategory(cat) {
      const entry = {
        id: 'cat_custom_' + Date.now().toString(36),
        name: cat.name.trim(),
        type: cat.type === 'income' ? 'income' : 'expense',
        icon: cat.icon || 'other',
        color: cat.color || '#2D8A68'
      };
      state.categories.push(entry);
      persist();
      return entry;
    },

    deleteCategory(id) {
      const target = state.categories.find(c => c.id === id);
      if (!target) return false;
      const sameType = state.categories.filter(c => c.type === target.type);
      if (sameType.length <= 1) return false;
      const fallback = sameType.find(c => c.id !== id);
      state.transactions.forEach(t => {
        if (t.categoryId === id) t.categoryId = fallback.id;
      });
      state.categories = state.categories.filter(c => c.id !== id);
      delete state.budget.byCategory[id];
      persist();
      return true;
    },

    setMonthlyBudget(amount) {
      state.budget.monthlyTotal = Math.max(0, Math.round(Number(amount) * 100) / 100);
      persist();
    },

    setCategoryBudget(categoryId, amount) {
      const val = Math.round(Number(amount) * 100) / 100;
      if (!val || val <= 0) {
        delete state.budget.byCategory[categoryId];
      } else {
        state.budget.byCategory[categoryId] = val;
      }
      persist();
    },

    addTemplate(tpl) {
      const entry = {
        id: 'tpl_' + Date.now().toString(36),
        title: tpl.title.trim(),
        type: tpl.type === 'income' ? 'income' : 'expense',
        amount: Math.round(Number(tpl.amount) * 100) / 100,
        categoryId: tpl.categoryId,
        accountId: tpl.accountId || state.settings.defaultAccountId,
        note: (tpl.note || tpl.title).trim()
      };
      state.templates.push(entry);
      persist();
      return entry;
    },

    deleteTemplate(id) {
      state.templates = state.templates.filter(t => t.id !== id);
      persist();
    },

    updateSettings(patch) {
      state.settings = { ...state.settings, ...patch };
      persist();
      syncNativeTheme();
    },

    dismissSampleBanner() {
      state.isSampleData = false;
      persist();
    },

    clearAllTransactions() {
      state.transactions = [];
      state.isSampleData = false;
      persist();
    },

    loadSampleTransactions() {
      state.transactions = buildSampleTransactions();
      state.isSampleData = true;
      persist();
    },

    exportCsvForMonth(ym) {
      const list = ym ? state.transactions.filter(t => t.date.startsWith(ym)) : state.transactions;
      const csv = buildCsv(list);
      const fname = ym ? `清账账单_${ym}.csv` : `清账全部账单_${todayYMD()}.csv`;
      return exportFile(fname, 'text/csv', csv);
    },

    exportJsonBackup() {
      const content = JSON.stringify(state, null, 2);
      return exportFile(`清账数据备份_${todayYMD()}.json`, 'application/json', content);
    },

    importJsonBackup(rawText) {
      const parsed = JSON.parse(rawText);
      if (!parsed || !Array.isArray(parsed.transactions)) {
        throw new Error('备份文件格式无效');
      }
      const def = createDefaultState();
      state = {
        version: 1,
        isSampleData: false,
        transactions: parsed.transactions,
        categories: Array.isArray(parsed.categories) && parsed.categories.length ? parsed.categories : def.categories,
        accounts: Array.isArray(parsed.accounts) && parsed.accounts.length ? parsed.accounts : def.accounts,
        templates: Array.isArray(parsed.templates) ? parsed.templates : def.templates,
        budget: parsed.budget || def.budget,
        settings: { ...def.settings, ...(parsed.settings || {}) }
      };
      persist();
      syncNativeTheme();
      return state.transactions.length;
    },

    shareMonthlySummary(ym) {
      const list = state.transactions.filter(t => t.date.startsWith(ym));
      let exp = 0, inc = 0;
      const byCat = {};
      for (const t of list) {
        if (t.type === 'expense') {
          exp += t.amount;
          byCat[t.categoryId] = (byCat[t.categoryId] || 0) + t.amount;
        } else {
          inc += t.amount;
        }
      }
      const top = Object.entries(byCat)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([cid, amt], i) => {
          const c = this.getCategory(cid);
          const pct = exp > 0 ? ((amt / exp) * 100).toFixed(1) : '0.0';
          return `${i + 1}. ${c.name}：¥${formatMoney(amt)} (${pct}%)`;
        });
      const [y, m] = ym.split('-');
      const lines = [
        `【清账 · ${y}年${Number(m)}月账单简报】`,
        `总支出：¥${formatMoney(exp)}`,
        `总收入：¥${formatMoney(inc)}`,
        `月结余：¥${formatMoney(inc - exp)}`,
        state.budget.monthlyTotal > 0 ? `月预算：¥${formatMoney(state.budget.monthlyTotal)}（已用 ${((exp / state.budget.monthlyTotal) * 100).toFixed(1)}%）` : '',
        top.length ? '\n支出 Top 分类：\n' + top.join('\n') : '\n本月暂无支出记录。'
      ].filter(Boolean);
      return shareText(`${y}年${Number(m)}月账单简报`, lines.join('\n'));
    }
  };
})(window);
