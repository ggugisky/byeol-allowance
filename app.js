/* 별이 용돈기입장 — app logic (vanilla JS, no dependencies) */
(() => {
  'use strict';

  /* ─────────────── constants ─────────────── */
  const STORAGE_KEY = 'byeol-allowance-v1';
  const APP_VERSION = 1;

  const CURRENCIES = {
    IDR: { symbol: 'Rp', quick: [5000, 10000, 20000, 50000, 100000] },
    KRW: { symbol: '₩', quick: [1000, 5000, 10000, 20000] }
  };

  const CATEGORIES = {
    income: [
      { id: 'allowance', emoji: '🎁', label: '매일 용돈' },
      { id: 'chore', emoji: '💪', label: '심부름' },
      { id: 'gift', emoji: '⭐', label: '선물·보너스' },
      { id: 'other-in', emoji: '➕', label: '기타 입금' }
    ],
    expense: [
      { id: 'snack', emoji: '🍦', label: '간식' },
      { id: 'drink', emoji: '🥤', label: '음료' },
      { id: 'toy', emoji: '🧸', label: '장난감' },
      { id: 'souvenir', emoji: '🛍️', label: '기념품·선물' },
      { id: 'activity', emoji: '🎨', label: '체험·놀이' },
      { id: 'other-out', emoji: '📝', label: '기타 지출' }
    ]
  };

  const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

  /* ─────────────── tiny helpers ─────────────── */
  const $ = (id) => document.getElementById(id);

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function dateToStr(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function todayStr() { return dateToStr(new Date()); }

  function parseDateStr(s) {
    const parts = String(s).split('-').map(Number);
    return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  }

  function addDays(dateStr, delta) {
    const d = parseDateStr(dateStr);
    d.setDate(d.getDate() + delta);
    return dateToStr(d);
  }

  function isDateStr(v) {
    return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(parseDateStr(v).getTime());
  }

  function numStr(n) {
    return Math.round(Math.abs(n)).toLocaleString('ko-KR');
  }

  function fmtMoney(amount, cur) {
    const symbol = (CURRENCIES[cur] || CURRENCIES.IDR).symbol;
    const rounded = Math.round(Number(amount) || 0);
    const sign = rounded < 0 ? '−' : '';
    return sign + symbol + numStr(rounded);
  }

  function dateLabel(dateStr) {
    const d = parseDateStr(dateStr);
    const thisYear = new Date().getFullYear();
    const y = d.getFullYear() !== thisYear ? `${d.getFullYear()}년 ` : '';
    return `${y}${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`;
  }

  function relDayBadge(dateStr) {
    const today = todayStr();
    if (dateStr === today) return '오늘';
    if (dateStr === addDays(today, -1)) return '어제';
    return '';
  }

  function findCat(type, catId) {
    const list = CATEGORIES[type] || CATEGORIES.expense;
    return list.find((c) => c.id === catId) || list[list.length - 1];
  }

  function defaultCatFor(type) {
    return CATEGORIES[type][0].id;
  }

  /* ─────────────── state ─────────────── */
  /* Bali allowance records: daily allowance received 2026-12-13 ~ 2026-12-31
     (19 days × Rp65,000 = Rp1,235,000), minus the itemized spending below (Rp335,000 total)
     so the balance is Rp900,000. Dates for the spending items are not known individually,
     so they all sit on 2026-12-31 and can be edited in the app.
     Used only for a first-time (no saved data) load; never re-applied once localStorage holds a state. */
  const BALI_ALLOWANCE_FIRST_DATE = '2026-12-13';
  const BALI_ALLOWANCE_LAST_DATE = '2026-12-31';
  const BALI_ALLOWANCE_AMOUNT = 65000;
  const BALI_SPENDINGS = [
    { amount: 200000, cat: 'activity', memo: '머리 묶기' },
    { amount: 10000, cat: 'other-out', memo: '머리 묶기 팁' },
    { amount: 35000, cat: 'toy', memo: '레드판다 인형' },
    { amount: 35000, cat: 'snack', memo: '숙소 수영장 아이스크림' },
    { amount: 17000, cat: 'snack', memo: '슈퍼 장보기' },
    { amount: 7000, cat: 'drink', memo: '음료수' },
    { amount: 17000, cat: 'snack', memo: '과자' },
    { amount: 14000, cat: 'other-out', memo: '기타 소액 지출 (차액 정산)' }
  ];
  const SEED_ENTRIES = (() => {
    const list = [];
    const first = parseDateStr(BALI_ALLOWANCE_FIRST_DATE);
    const base = Date.UTC(first.getFullYear(), first.getMonth(), first.getDate());
    for (let i = 0; i < 400; i++) {
      const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
      const date = dateToStr(d);
      if (date > BALI_ALLOWANCE_LAST_DATE) break;
      list.push({
        id: `bali-allowance-${date}`,
        currency: 'IDR',
        type: 'income',
        amount: BALI_ALLOWANCE_AMOUNT,
        cat: 'allowance',
        date,
        memo: '매일 용돈',
        createdAt: base + i * 1000
      });
    }
    BALI_SPENDINGS.forEach((item, idx) => {
      list.push({
        id: `bali-spending-${idx + 1}-2026-12-31`,
        currency: 'IDR',
        type: 'expense',
        amount: item.amount,
        cat: item.cat,
        date: BALI_ALLOWANCE_LAST_DATE,
        memo: item.memo,
        createdAt: base + (20 + idx) * 1000
      });
    });
    return list;
  })();

  function defaultState() {
    return {
      version: APP_VERSION,
      settings: {
        defaultCurrency: 'IDR',
        dailyAllowance: { IDR: 65000, KRW: 5000 },
        idrToKrw: 0.0724
      },
      entries: []
    };
  }

  function initialState() {
    const base = defaultState();
    base.entries = SEED_ENTRIES.map((e) => Object.assign({}, e));
    return base;
  }

  function sanitizeState(raw) {
    const base = defaultState();
    if (!raw || typeof raw !== 'object') return base;

    const s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    base.settings.defaultCurrency = s.defaultCurrency === 'KRW' ? 'KRW' : 'IDR';

    const da = s.dailyAllowance && typeof s.dailyAllowance === 'object' ? s.dailyAllowance : {};
    const toAmount = (v, fallback) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), 999999999999) : fallback;
    };
    base.settings.dailyAllowance.IDR = toAmount(da.IDR, 65000);
    base.settings.dailyAllowance.KRW = toAmount(da.KRW, 5000);

    const rate = Number(s.idrToKrw);
    base.settings.idrToKrw = Number.isFinite(rate) && rate > 0 ? Math.min(rate, 1000) : 0.0724;

    const rawEntries = Array.isArray(raw.entries) ? raw.entries : [];
    const seen = new Set();
    const entries = [];
    rawEntries.forEach((e) => {
      if (!e || typeof e !== 'object') return;
      const currency = e.currency === 'KRW' ? 'KRW' : (e.currency === 'IDR' ? 'IDR' : null);
      const type = e.type === 'income' || e.type === 'expense' ? e.type : null;
      const amount = Number(e.amount);
      const date = isDateStr(e.date) ? e.date : null;
      if (!currency || !type || !Number.isFinite(amount) || amount <= 0 || !date) return;

      let id = typeof e.id === 'string' && e.id ? e.id.slice(0, 64) : uid();
      while (seen.has(id)) id = uid();
      seen.add(id);

      let cat = typeof e.cat === 'string' ? e.cat : '';
      if (!CATEGORIES[type].some((c) => c.id === cat)) cat = CATEGORIES[type][CATEGORIES[type].length - 1].id;

      entries.push({
        id,
        currency,
        type,
        amount: Math.min(Math.round(amount), 999999999999),
        cat,
        date,
        memo: typeof e.memo === 'string' ? e.memo.slice(0, 40) : '',
        createdAt: Number.isFinite(Number(e.createdAt)) ? Number(e.createdAt) : Date.now()
      });
    });
    base.entries = entries;
    return base;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        /* first visit on this device: show the Bali allowance records and save them once,
           so later edits/deletions/reset are kept as they are and never overwritten by the seed. */
        const fresh = initialState();
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh)); } catch (e) { /* shows in memory only */ }
        return fresh;
      }
      return sanitizeState(JSON.parse(raw));
    } catch (err) {
      try {
        const broken = localStorage.getItem(STORAGE_KEY);
        if (broken) localStorage.setItem(STORAGE_KEY + '-broken', broken);
      } catch (e) { /* ignore */ }
      return defaultState();
    }
  }

  let state = defaultState();
  const ui = { currency: 'IDR', tab: 'home', filter: 'all', period: 'month' };

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      toast('저장 공간이 부족해 저장하지 못했어요 😢');
    }
  }

  /* ─────────────── selectors ─────────────── */
  function entriesFor(cur) {
    return state.entries.filter((e) => e.currency === cur);
  }

  function totals(cur) {
    let income = 0;
    let expense = 0;
    entriesFor(cur).forEach((e) => {
      if (e.type === 'income') income += e.amount;
      else expense += e.amount;
    });
    return { income, expense, balance: income - expense };
  }

  function sortedDesc(list) {
    return list.slice().sort((a, b) => {
      if (a.date === b.date) return (b.createdAt || 0) - (a.createdAt || 0);
      return a.date < b.date ? 1 : -1;
    });
  }

  /* ─────────────── toast ─────────────── */
  let toastTimer = null;
  function toast(message) {
    const node = $('toast');
    node.textContent = message;
    node.classList.add('is-show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => node.classList.remove('is-show'), 2400);
  }

  /* ─────────────── confirm dialog ─────────────── */
  let confirmResolve = null;
  let confirmReturnFocus = null;

  function syncLock() {
    const locked = !$('sheet-layer').hidden || !$('confirm-layer').hidden;
    document.body.classList.toggle('is-locked', locked);
  }

  function askConfirm(opts) {
    const o = opts || {};
    $('confirm-emoji').textContent = o.emoji || '🤔';
    $('confirm-title').textContent = o.title || '정말?';
    $('confirm-message').textContent = o.message || '';
    $('confirm-ok').textContent = o.okLabel || '확인';
    $('confirm-cancel').textContent = o.cancelLabel || '취소';
    $('confirm-ok').className = 'btn ' + (o.danger === false ? 'btn-primary' : 'btn-danger');
    confirmReturnFocus = document.activeElement;
    $('confirm-layer').hidden = false;
    syncLock();
    window.setTimeout(() => $('confirm-ok').focus(), 30);
    return new Promise((resolve) => { confirmResolve = resolve; });
  }

  function settleConfirm(result) {
    if ($('confirm-layer').hidden) return;
    $('confirm-layer').hidden = true;
    syncLock();
    const resolver = confirmResolve;
    confirmResolve = null;
    if (resolver) resolver(result);
    if (confirmReturnFocus && typeof confirmReturnFocus.focus === 'function' && document.contains(confirmReturnFocus)) {
      try { confirmReturnFocus.focus(); } catch (err) { /* ignore */ }
    }
    confirmReturnFocus = null;
  }

  /* ─────────────── rendering ─────────────── */
  function renderTodayLine() {
    const now = new Date();
    $('today-line').textContent = `${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일 ${WEEKDAYS[now.getDay()]}요일`;
  }

  function renderCurrency() {
    document.querySelectorAll('.cur-btn').forEach((btn) => {
      const on = btn.dataset.currency === ui.currency;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  function buildEmpty(emoji, title, sub, small) {
    const wrap = el('div', 'empty' + (small ? ' small' : ''));
    wrap.append(el('div', 'empty-emoji', emoji), el('p', 'empty-title', title), el('p', 'empty-sub', sub));
    return wrap;
  }

  function buildEntryRow(entry) {
    const cat = findCat(entry.type, entry.cat);
    const btn = el('button', 'entry ' + entry.type);
    btn.type = 'button';
    btn.setAttribute(
      'aria-label',
      `${cat.label} ${entry.type === 'income' ? '입금' : '지출'} ${fmtMoney(entry.amount, entry.currency)}${entry.memo ? ', 메모 ' + entry.memo : ''}, 고치기`
    );
    const emoji = el('span', 'entry-emoji', cat.emoji);
    emoji.setAttribute('aria-hidden', 'true');
    const main = el('span', 'entry-main');
    main.append(el('span', 'entry-cat', cat.label));
    if (entry.memo) main.append(el('span', 'entry-memo', entry.memo));
    const amount = el('span', 'entry-amt', (entry.type === 'income' ? '+' : '−') + fmtMoney(entry.amount, entry.currency));
    btn.append(emoji, main, amount);
    btn.addEventListener('click', () => openSheetForEdit(entry));
    return btn;
  }

  function renderHome() {
    const cur = ui.currency;
    const t = totals(cur);

    $('home-cur-badge').textContent = CURRENCIES[cur].symbol;
    const balEl = $('home-balance');
    balEl.textContent = fmtMoney(t.balance, cur);
    balEl.classList.toggle('is-negative', t.balance < 0);
    $('home-total-in').textContent = fmtMoney(t.income, cur);
    $('home-total-out').textContent = fmtMoney(t.expense, cur);

    const note = $('home-balance-note');
    if (cur === 'IDR' && state.settings.idrToKrw > 0) {
      note.textContent = `참고용 환율로 약 ${fmtMoney(Math.round(t.balance * state.settings.idrToKrw), 'KRW')}`;
      note.hidden = false;
    } else {
      note.hidden = true;
    }

    const amount = state.settings.dailyAllowance[cur];
    const doneToday = entriesFor(cur).some(
      (e) => e.type === 'income' && e.cat === 'allowance' && e.date === todayStr()
    );
    const dailyBtn = $('daily-btn');
    dailyBtn.classList.toggle('is-done', doneToday);
    $('daily-emoji').textContent = doneToday ? '🎉' : '🎁';
    $('daily-label').textContent = doneToday ? '오늘 용돈 받았어요!' : '오늘 용돈 받기';
    if (amount > 0) {
      $('daily-sub').textContent = doneToday
        ? `${fmtMoney(amount, cur)} · 한 번 더 받으려면 누르기`
        : `한 번 누르면 ${fmtMoney(amount, cur)}이 들어와요`;
    } else {
      $('daily-sub').textContent = '설정에서 매일 용돈 금액을 정해 주세요';
    }

    const recent = sortedDesc(entriesFor(cur)).slice(0, 4);
    const box = $('home-recent');
    box.textContent = '';
    if (!recent.length) {
      box.append(buildEmpty('🪙', '아직 기록이 없어요', '위의 🎁 오늘 용돈 받기를 눌러 첫 기록을 남겨 보세요!'));
    } else {
      recent.forEach((entry) => box.append(buildEntryRow(entry)));
    }
  }

  function renderHistory() {
    const cur = ui.currency;
    let list = entriesFor(cur);
    if (ui.filter !== 'all') list = list.filter((e) => e.type === ui.filter);
    list = sortedDesc(list);

    const wrap = $('history-list');
    wrap.textContent = '';

    if (!list.length) {
      const title = ui.filter === 'income' ? '받은 돈 기록이 없어요'
        : ui.filter === 'expense' ? '쓴 돈 기록이 없어요'
        : '아직 기록이 없어요';
      const sub = ui.filter === 'all'
        ? '용돈을 받거나 무언가를 사면 여기에 차곡차곡 쌓여요.'
        : '다른 거르기를 눌러 볼까요?';
      wrap.append(buildEmpty('📒', title, sub));
      return;
    }

    const groups = new Map();
    list.forEach((e) => {
      if (!groups.has(e.date)) groups.set(e.date, []);
      groups.get(e.date).push(e);
    });

    groups.forEach((items, date) => {
      const group = el('div', 'day-group');
      const head = el('div', 'day-head');
      const titleWrap = el('div', 'day-title');
      titleWrap.append(el('span', 'day-date', dateLabel(date)));
      const badge = relDayBadge(date);
      if (badge) titleWrap.append(el('span', 'day-badge', badge));

      let inc = 0;
      let out = 0;
      items.forEach((e) => {
        if (e.type === 'income') inc += e.amount;
        else out += e.amount;
      });
      const totalsWrap = el('div', 'day-totals');
      if (inc > 0) totalsWrap.append(el('span', 'day-tot-in', '+' + fmtMoney(inc, cur)));
      if (out > 0) totalsWrap.append(el('span', 'day-tot-out', '−' + fmtMoney(out, cur)));

      head.append(titleWrap, totalsWrap);
      group.append(head);
      items.forEach((entry) => group.append(buildEntryRow(entry)));
      wrap.append(group);
    });
  }

  function renderSummary() {
    const cur = ui.currency;
    const today = todayStr();
    const monthPrefix = today.slice(0, 7);

    document.querySelectorAll('[data-period]').forEach((btn) => {
      const on = btn.dataset.period === ui.period;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    let list = entriesFor(cur);
    if (ui.period === 'month') list = list.filter((e) => e.date.slice(0, 7) === monthPrefix);

    /* spending by category */
    const expenses = list.filter((e) => e.type === 'expense');
    const total = expenses.reduce((sum, e) => sum + e.amount, 0);
    $('summary-spend-total').textContent = fmtMoney(total, cur);

    const catBox = $('summary-categories');
    catBox.textContent = '';
    if (!expenses.length) {
      catBox.append(buildEmpty(
        '🍦',
        ui.period === 'month' ? '이번 달에는 아직 쓴 돈이 없어요' : '아직 쓴 돈이 없어요',
        '지출을 기록하면 어디에 많이 썼는지 보여 줄게요!',
        true
      ));
    } else {
      const sums = new Map();
      expenses.forEach((e) => sums.set(e.cat, (sums.get(e.cat) || 0) + e.amount));
      const rows = Array.from(sums.entries())
        .map(([catId, amt]) => ({ cat: findCat('expense', catId), amt }))
        .sort((a, b) => b.amt - a.amt);

      rows.forEach(({ cat, amt }) => {
        const pct = total > 0 ? Math.round((amt / total) * 100) : 0;
        const row = el('div', 'bar-row');
        const top = el('div', 'bar-top');
        const name = el('span', 'bar-name');
        const emoji = el('span', 'bar-emoji', cat.emoji);
        emoji.setAttribute('aria-hidden', 'true');
        name.append(emoji, el('span', '', cat.label));
        const fig = el('span', 'bar-figure');
        fig.append(el('span', 'bar-amt', fmtMoney(amt, cur)), el('span', 'bar-pct', pct + '%'));
        top.append(name, fig);

        const track = el('div', 'bar-track');
        const fill = el('div', 'bar-fill');
        fill.style.width = Math.max(4, pct) + '%';
        track.append(fill);

        row.append(top, track);
        catBox.append(row);
      });
    }

    /* last 7 days spending */
    const dayBox = $('summary-daily');
    dayBox.textContent = '';
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDays(today, -i);
      days.push({ date: d, spent: 0 });
    }
    const dayIndex = new Map(days.map((d, i) => [d.date, i]));
    entriesFor(cur).forEach((e) => {
      if (e.type !== 'expense') return;
      const idx = dayIndex.get(e.date);
      if (idx !== undefined) days[idx].spent += e.amount;
    });

    const max = Math.max(...days.map((d) => d.spent));
    if (max <= 0) {
      dayBox.append(buildEmpty('🌤️', '최근 7일 동안 쓴 돈이 없어요', '용돈을 아껴 쓰고 있구나, 멋져요!', true));
      return;
    }

    days.forEach(({ date, spent }) => {
      const row = el('div', 'day-bar' + (date === today ? ' is-today' : '') + (spent === 0 ? ' is-zero' : ''));
      const d = parseDateStr(date);
      const nameText = date === today ? '오늘' : (date === addDays(today, -1) ? '어제' : `${d.getMonth() + 1}/${d.getDate()}`);
      row.append(el('span', 'day-name', nameText));

      const track = el('div', 'bar-track');
      const fill = el('div', 'bar-fill');
      if (spent === 0) {
        fill.style.width = '0%';
        fill.style.minWidth = '0';
      } else {
        fill.style.width = Math.max(5, Math.round((spent / max) * 100)) + '%';
      }
      track.append(fill);

      row.append(track, el('span', 'day-amt', fmtMoney(spent, cur)));
      dayBox.append(row);
    });
  }

  function updateRateHint() {
    const idr = state.settings.dailyAllowance.IDR;
    const rate = state.settings.idrToKrw;
    $('rate-hint').textContent = idr > 0 && rate > 0
      ? `${fmtMoney(idr, 'IDR')} ≈ ${fmtMoney(Math.round(idr * rate), 'KRW')} (참고용)`
      : '참고 환율은 참고용으로만 보여 줘요';
  }

  function renderSettings() {
    document.querySelectorAll('[data-set-currency]').forEach((btn) => {
      const on = btn.dataset.setCurrency === state.settings.defaultCurrency;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    const setIdr = $('set-daily-idr');
    const setKrw = $('set-daily-krw');
    const setRate = $('set-rate');
    if (document.activeElement !== setIdr) setIdr.value = state.settings.dailyAllowance.IDR.toLocaleString('ko-KR');
    if (document.activeElement !== setKrw) setKrw.value = state.settings.dailyAllowance.KRW.toLocaleString('ko-KR');
    if (document.activeElement !== setRate) setRate.value = String(state.settings.idrToKrw);
    updateRateHint();

    const nIdr = state.entries.filter((e) => e.currency === 'IDR').length;
    const nKrw = state.entries.filter((e) => e.currency === 'KRW').length;
    $('backup-meta').textContent = `지금 기록 ${state.entries.length}개 (Rp ${nIdr}개 · ₩ ${nKrw}개)`;
  }

  function renderAll() {
    renderTodayLine();
    renderCurrency();
    renderHome();
    renderHistory();
    renderSummary();
    renderSettings();
  }

  /* ─────────────── tabs ─────────────── */
  function switchTab(tab) {
    const target = document.querySelector(`.view[data-view="${tab}"]`);
    if (!target) tab = 'home';
    ui.tab = tab;
    document.querySelectorAll('.view').forEach((view) => {
      view.hidden = view.dataset.view !== tab;
    });
    document.querySelectorAll('.tab').forEach((btn) => {
      const on = btn.dataset.tab === tab;
      btn.classList.toggle('is-active', on);
      if (on) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
  }

  /* ─────────────── amount input formatting ─────────────── */
  function formatAmountInput(input) {
    let digits = input.value.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
    if (digits.length > 12) digits = digits.slice(0, 12);
    const formatted = digits ? Number(digits).toLocaleString('ko-KR') : '';
    const oldPos = input.selectionStart == null ? input.value.length : input.selectionStart;
    const digitsBefore = input.value.slice(0, oldPos).replace(/[^\d]/g, '').length;
    if (input.value === formatted) return;
    input.value = formatted;
    if (document.activeElement === input) {
      let pos = formatted.length;
      if (digitsBefore === 0) {
        pos = 0;
      } else {
        let seen = 0;
        for (let i = 0; i < formatted.length; i++) {
          if (/\d/.test(formatted[i])) seen++;
          if (seen === Math.min(digitsBefore, digits.length)) {
            pos = i + 1;
            break;
          }
        }
      }
      try { input.setSelectionRange(pos, pos); } catch (err) { /* ignore */ }
    }
  }

  /* ─────────────── entry sheet ─────────────── */
  const sheet = { mode: 'create', id: null, type: 'expense', cat: 'other-out', currency: 'IDR' };

  function updateChipActive() {
    const digits = $('entry-amount').value.replace(/[^\d]/g, '');
    document.querySelectorAll('#amount-chips .chip').forEach((chip) => {
      chip.classList.toggle('is-active', chip.dataset.amount === digits);
    });
  }

  function syncSheet() {
    const isIncome = sheet.type === 'income';
    $('sheet-title').textContent = sheet.mode === 'edit' ? '기록 고치기' : (isIncome ? '받은 돈 기록' : '쓴 돈 기록');

    document.querySelectorAll('.type-btn').forEach((btn) => {
      const on = btn.dataset.type === sheet.type;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    $('entry-cur').textContent = CURRENCIES[sheet.currency].symbol;

    const chipsBox = $('amount-chips');
    chipsBox.textContent = '';
    CURRENCIES[sheet.currency].quick.forEach((value) => {
      const chip = el('button', 'chip', fmtMoney(value, sheet.currency));
      chip.type = 'button';
      chip.dataset.amount = String(value);
      chip.addEventListener('click', () => {
        $('entry-amount').value = value.toLocaleString('ko-KR');
        updateChipActive();
        $('entry-amount').focus();
      });
      chipsBox.append(chip);
    });

    const catBox = $('cat-grid');
    catBox.textContent = '';
    CATEGORIES[sheet.type].forEach((cat) => {
      const btn = el('button', 'cat-btn ' + (isIncome ? 'type-in' : 'type-out'));
      btn.type = 'button';
      btn.dataset.cat = cat.id;
      const emoji = el('span', 'cat-emoji', cat.emoji);
      emoji.setAttribute('aria-hidden', 'true');
      btn.append(emoji, el('span', 'cat-name', cat.label));
      const setActive = (on) => {
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      };
      setActive(cat.id === sheet.cat);
      btn.addEventListener('click', () => {
        sheet.cat = cat.id;
        catBox.querySelectorAll('.cat-btn').forEach((other) => {
          const on = other.dataset.cat === cat.id;
          other.classList.toggle('is-active', on);
          other.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      });
      catBox.append(btn);
    });

    const saveBtn = $('entry-save');
    saveBtn.textContent = sheet.mode === 'edit' ? '고치기' : '기록하기';
    saveBtn.classList.toggle('is-out', !isIncome);
    $('entry-delete').hidden = sheet.mode !== 'edit';
    updateChipActive();
  }

  function showSheet() {
    $('sheet-layer').hidden = false;
    syncLock();
  }

  function closeSheet() {
    $('sheet-layer').hidden = true;
    syncLock();
  }

  function openSheetForNew(type) {
    sheet.mode = 'create';
    sheet.id = null;
    sheet.type = type === 'income' ? 'income' : 'expense';
    sheet.cat = defaultCatFor(sheet.type);
    sheet.currency = ui.currency;
    $('entry-amount').value = '';
    $('entry-date').value = todayStr();
    $('entry-memo').value = '';
    syncSheet();
    showSheet();
    window.setTimeout(() => $('entry-amount').focus(), 80);
  }

  function openSheetForEdit(entry) {
    sheet.mode = 'edit';
    sheet.id = entry.id;
    sheet.type = entry.type;
    sheet.cat = entry.cat;
    sheet.currency = entry.currency;
    $('entry-amount').value = entry.amount.toLocaleString('ko-KR');
    $('entry-date').value = entry.date;
    $('entry-memo').value = entry.memo || '';
    syncSheet();
    showSheet();
  }

  function readAmount() {
    const digits = $('entry-amount').value.replace(/[^\d]/g, '');
    const n = parseInt(digits, 10);
    return Number.isFinite(n) && n > 0 ? Math.min(n, 999999999999) : 0;
  }

  function handleEntrySubmit(event) {
    event.preventDefault();
    const amount = readAmount();
    if (amount <= 0) {
      toast('먼저 얼마인지 적어 주세요 ✏️');
      $('entry-amount').focus();
      return;
    }
    const dateValue = $('entry-date').value;
    const date = isDateStr(dateValue) ? dateValue : todayStr();
    const cat = CATEGORIES[sheet.type].some((c) => c.id === sheet.cat) ? sheet.cat : defaultCatFor(sheet.type);
    const memo = $('entry-memo').value.trim().slice(0, 40);

    if (sheet.mode === 'edit' && sheet.id) {
      const target = state.entries.find((e) => e.id === sheet.id);
      if (!target) {
        closeSheet();
        toast('고칠 기록을 찾지 못했어요 😥');
        return;
      }
      target.type = sheet.type;
      target.cat = cat;
      target.amount = amount;
      target.date = date;
      target.memo = memo;
      save();
      closeSheet();
      renderAll();
      toast('기록을 고쳤어요 ✏️');
      return;
    }

    state.entries.push({
      id: uid(),
      currency: sheet.currency,
      type: sheet.type,
      amount,
      cat,
      date,
      memo,
      createdAt: Date.now()
    });
    save();
    closeSheet();
    renderAll();
    toast(sheet.type === 'income'
      ? `${fmtMoney(amount, sheet.currency)} 받았어요! 🎉`
      : `${fmtMoney(amount, sheet.currency)} 썼어요 · 기록 완료!`);
  }

  async function handleEntryDelete() {
    if (!sheet.id) return;
    const target = state.entries.find((e) => e.id === sheet.id);
    if (!target) {
      closeSheet();
      return;
    }
    const cat = findCat(target.type, target.cat);
    const ok = await askConfirm({
      emoji: '🗑️',
      title: '이 기록을 지울까요?',
      message: `${cat.emoji} ${cat.label} · ${fmtMoney(target.amount, target.currency)}${target.memo ? '\n“' + target.memo + '”' : ''}\n지우면 되돌릴 수 없어요.`,
      okLabel: '지우기',
      cancelLabel: '그만두기'
    });
    if (!ok) return;
    state.entries = state.entries.filter((e) => e.id !== sheet.id);
    save();
    closeSheet();
    renderAll();
    toast('기록을 지웠어요 🗑️');
  }

  /* ─────────────── daily allowance ─────────────── */
  async function handleDailyAllowance() {
    const cur = ui.currency;
    const amount = state.settings.dailyAllowance[cur];
    if (!amount || amount <= 0) {
      toast('설정에서 매일 용돈 금액을 먼저 정해 주세요 ⚙️');
      switchTab('settings');
      return;
    }
    const today = todayStr();
    const already = entriesFor(cur).some(
      (e) => e.type === 'income' && e.cat === 'allowance' && e.date === today
    );
    if (already) {
      const ok = await askConfirm({
        emoji: '🎁',
        title: '오늘 용돈을 또 받을까요?',
        message: `오늘 이미 매일 용돈 ${fmtMoney(amount, cur)}을 받았어요.\n한 번 더 받으면 두 번 기록돼요.`,
        okLabel: '한 번 더 받기',
        cancelLabel: '괜찮아요',
        danger: false
      });
      if (!ok) return;
    }
    state.entries.push({
      id: uid(),
      currency: cur,
      type: 'income',
      amount,
      cat: 'allowance',
      date: today,
      memo: '오늘의 용돈',
      createdAt: Date.now()
    });
    save();
    renderAll();
    toast(`오늘 용돈 ${fmtMoney(amount, cur)}을 받았어요! 🎉`);
  }

  /* ─────────────── backup / export ─────────────── */
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function exportJson() {
    const data = {
      app: 'byeol-allowance',
      version: APP_VERSION,
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      entries: state.entries
    };
    downloadBlob(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      `byeol-allowance-backup-${todayStr()}.json`
    );
    toast(`백업 파일을 저장했어요! (기록 ${state.entries.length}개)`);
  }

  function csvCell(value) {
    let s = value === undefined || value === null ? '' : String(value);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportCsv() {
    const rows = [['날짜', '구분', '통화', '카테고리', '금액', '메모']];
    const sorted = state.entries.slice().sort((a, b) => {
      if (a.date === b.date) return (a.createdAt || 0) - (b.createdAt || 0);
      return a.date < b.date ? -1 : 1;
    });
    sorted.forEach((e) => {
      rows.push([
        e.date,
        e.type === 'income' ? '입금' : '지출',
        e.currency,
        findCat(e.type, e.cat).label,
        String(e.amount),
        e.memo || ''
      ]);
    });
    const csv = '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `byeol-allowance-${todayStr()}.csv`);
    toast(`표 파일을 저장했어요! (기록 ${state.entries.length}개)`);
  }

  function handleRestoreFile(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast('파일이 너무 커서 불러올 수 없어요 😥');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => toast('파일을 읽지 못했어요 😥');
    reader.onload = async () => {
      let parsed;
      try {
        parsed = JSON.parse(String(reader.result).replace(/^\uFEFF/, ''));
      } catch (err) {
        toast('백업 파일을 읽을 수 없어요 😥 (JSON 아님)');
        return;
      }
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.entries)) {
        toast('이 파일은 별이 용돈기입장 백업이 아니에요 😥');
        return;
      }
      const incoming = sanitizeState(parsed);
      const count = incoming.entries.length;
      const ok = await askConfirm({
        emoji: '📥',
        title: '백업을 불러올까요?',
        message: `기록 ${count}개를 불러와요.\n지금 있는 기록 ${state.entries.length}개는 백업 내용으로 바뀌어요.`,
        okLabel: '불러오기',
        cancelLabel: '취소',
        danger: false
      });
      if (!ok) return;
      state = incoming;
      ui.currency = state.settings.defaultCurrency;
      save();
      renderAll();
      toast(`백업을 불러왔어요! 기록 ${count}개`);
    };
    reader.readAsText(file);
  }

  async function handleResetAll() {
    const first = await askConfirm({
      emoji: '⚠️',
      title: '정말 전부 지울까요?',
      message: `입금·지출 기록 ${state.entries.length}개와 모든 설정이 사라져요.`,
      okLabel: '지우기',
      cancelLabel: '취소'
    });
    if (!first) return;
    const second = await askConfirm({
      emoji: '🧨',
      title: '한 번 더 물어볼게요!',
      message: '되돌릴 수 없어요.\n정말 처음부터 다시 시작할까요?',
      okLabel: '네, 전부 지우기',
      cancelLabel: '아니요, 남겨 두기'
    });
    if (!second) return;
    state = defaultState();
    ui.currency = state.settings.defaultCurrency;
    ui.filter = 'all';
    document.querySelectorAll('.filter-chip').forEach((b) => b.classList.toggle('is-active', b.dataset.filter === 'all'));
    save();
    renderAll();
    toast('처음 상태로 돌아갔어요 ✨');
  }

  /* ─────────────── settings inputs ─────────────── */
  function bindMoneySetting(input, apply) {
    input.addEventListener('input', () => formatAmountInput(input));
    input.addEventListener('change', () => {
      let n = parseInt(input.value.replace(/[^\d]/g, ''), 10);
      if (!Number.isFinite(n) || n < 0) n = 0;
      n = Math.min(n, 999999999999);
      apply(n);
      save();
      input.value = n.toLocaleString('ko-KR');
      updateRateHint();
      renderHome();
    });
  }

  /* ─────────────── events ─────────────── */
  function bindEvents() {
    document.querySelectorAll('.cur-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = btn.dataset.currency;
        if (ui.currency === cur) return;
        ui.currency = cur;
        renderAll();
      });
    });

    document.querySelectorAll('.tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    $('go-history').addEventListener('click', () => switchTab('history'));
    $('btn-add-income').addEventListener('click', () => openSheetForNew('income'));
    $('btn-add-expense').addEventListener('click', () => openSheetForNew('expense'));
    $('daily-btn').addEventListener('click', handleDailyAllowance);

    document.querySelectorAll('.filter-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.filter = btn.dataset.filter;
        document.querySelectorAll('.filter-chip').forEach((b) => b.classList.toggle('is-active', b === btn));
        renderHistory();
      });
    });

    document.querySelectorAll('[data-period]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (ui.period === btn.dataset.period) return;
        ui.period = btn.dataset.period;
        renderSummary();
      });
    });

    /* sheet */
    $('sheet-close').addEventListener('click', closeSheet);
    $('sheet-backdrop').addEventListener('click', closeSheet);
    $('entry-form').addEventListener('submit', handleEntrySubmit);
    $('entry-delete').addEventListener('click', handleEntryDelete);
    $('entry-amount').addEventListener('input', (e) => {
      formatAmountInput(e.target);
      updateChipActive();
    });
    $('entry-date').addEventListener('click', (e) => {
      if (typeof e.target.showPicker === 'function') {
        try { e.target.showPicker(); } catch (err) { /* ignore */ }
      }
    });
    document.querySelectorAll('.type-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (sheet.type === btn.dataset.type) return;
        sheet.type = btn.dataset.type;
        sheet.cat = defaultCatFor(sheet.type);
        syncSheet();
      });
    });

    /* confirm */
    $('confirm-ok').addEventListener('click', () => settleConfirm(true));
    $('confirm-cancel').addEventListener('click', () => settleConfirm(false));
    $('confirm-backdrop').addEventListener('click', () => settleConfirm(false));

    /* settings */
    document.querySelectorAll('[data-set-currency]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = btn.dataset.setCurrency;
        if (state.settings.defaultCurrency === cur) return;
        state.settings.defaultCurrency = cur;
        ui.currency = cur;
        save();
        renderAll();
        toast(cur === 'IDR' ? '기본 통화를 Rp(발리)로 했어요' : '기본 통화를 ₩(한국)으로 했어요');
      });
    });

    bindMoneySetting($('set-daily-idr'), (n) => { state.settings.dailyAllowance.IDR = n; });
    bindMoneySetting($('set-daily-krw'), (n) => { state.settings.dailyAllowance.KRW = n; });

    const rateInput = $('set-rate');
    rateInput.addEventListener('input', () => {
      let v = rateInput.value.replace(/[^\d.]/g, '');
      const dot = v.indexOf('.');
      if (dot !== -1) v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, '');
      rateInput.value = v.slice(0, 10);
    });
    rateInput.addEventListener('change', () => {
      const n = parseFloat(rateInput.value);
      if (!Number.isFinite(n) || n <= 0) {
        rateInput.value = String(state.settings.idrToKrw);
        toast('환율은 0보다 큰 숫자로 적어 주세요!');
        return;
      }
      state.settings.idrToKrw = Math.min(n, 1000);
      save();
      rateInput.value = String(state.settings.idrToKrw);
      updateRateHint();
      renderHome();
    });

    $('btn-backup').addEventListener('click', exportJson);
    $('btn-restore').addEventListener('click', () => $('file-restore').click());
    $('file-restore').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      handleRestoreFile(file);
    });
    $('btn-csv').addEventListener('click', exportCsv);
    $('btn-reset').addEventListener('click', handleResetAll);

    /* keyboard */
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!$('confirm-layer').hidden) {
        e.preventDefault();
        settleConfirm(false);
      } else if (!$('sheet-layer').hidden) {
        e.preventDefault();
        closeSheet();
      }
    });

    /* refresh "today" when coming back to the app */
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') renderAll();
    });
  }

  /* ─────────────── PWA ─────────────── */
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
      let hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController) window.location.reload();
        hadController = true;
      });
      navigator.serviceWorker.register('./sw.js').catch(() => { /* offline mode simply unavailable */ });
    });
  }

  /* ─────────────── init ─────────────── */
  function init() {
    state = loadState();
    ui.currency = state.settings.defaultCurrency;
    bindEvents();
    renderAll();
    switchTab('home');
    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
