// 53 公司 · 随机点名
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const els = {
    todayLine: $('todayLine'),
    userChip: $('userChip'),
    userAvatar: $('userAvatar'),
    userName: $('userName'),
    loginLink: $('loginLink'),
    countStamp: $('countStamp'),
    poolLabel: $('poolLabel'),
    poolCount: $('poolCount'),
    gateCard: $('gateCard'),
    loadingState: $('loadingState'),
    signedOutState: $('signedOutState'),
    errorState: $('errorState'),
    errorText: $('errorText'),
    retryBtn: $('retryBtn'),
    gameBoard: $('gameBoard'),
    pickDisplay: $('pickDisplay'),
    pickName: $('pickName'),
    pickChip: $('pickChip'),
    pickBtn: $('pickBtn'),
    resetBtn: $('resetBtn'),
    noRepeat: $('noRepeat'),
    poolNote: $('poolNote'),
    historyNote: $('historyNote'),
    historyList: $('historyList'),
    clearHistoryBtn: $('clearHistoryBtn'),
    toast: $('toast'),
  };

  const STORAGE_KEY = 'g53-pick-v1';
  const MAX_HISTORY = 200;
  const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
  const SCOPE_LABELS = { all: '全班名单', registered: '已注册同学', online: '在线同学' };

  const state = {
    members: [],
    me: null,
    scope: 'all',
    noRepeat: true,
    history: [],
    ready: false,
    rolling: false,
    timer: null,
  };

  let toastTimer = null;

  async function api(path, options = {}) {
    const init = {
      method: options.method || 'GET',
      cache: 'no-store',
      headers: options.headers ? { ...options.headers } : {},
    };
    if (options.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }
    try {
      const response = await fetch(path, init);
      const data = await response.json().catch(() => ({}));
      return { ok: response.ok, status: response.status, data };
    } catch {
      return { ok: false, status: 0, data: { error: '连不上服务器，请检查网络后再试。' } };
    }
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 2300);
  }

  function setTodayLine() {
    const now = new Date();
    els.todayLine.textContent = `${now.getMonth() + 1}月${now.getDate()}日 · 星期${WEEKDAYS[now.getDay()]}`;
  }

  function formatClock(ts) {
    const date = new Date(Number(ts) || 0);
    if (!Number.isFinite(date.getTime()) || !ts) return '';
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }

  // ---------- 本地保存：范围、是否不重复、抽过的同学 ----------

  function loadSaved() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
      if (['all', 'registered', 'online'].includes(saved.scope)) state.scope = saved.scope;
      if (typeof saved.noRepeat === 'boolean') state.noRepeat = saved.noRepeat;
      if (Array.isArray(saved.history)) {
        state.history = saved.history
          .filter((item) => item && typeof item.name === 'string' && item.name)
          .map((item) => ({ name: item.name, at: Number(item.at) || Date.now() }))
          .slice(-MAX_HISTORY);
      }
    } catch {
      // 浏览器禁用本地存储时忽略，照样能抽
    }
  }

  function saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ scope: state.scope, noRepeat: state.noRepeat, history: state.history.slice(-MAX_HISTORY) }),
      );
    } catch {
      // ignore
    }
  }

  // ---------- 账号 ----------

  function renderAccount() {
    const me = state.me || {};
    const name = String(me.name || '同学');
    els.userName.textContent = name;
    els.userChip.title = `当前登录：${name}`;
    els.userChip.setAttribute('aria-label', `当前登录：${name}`);
    els.userAvatar.textContent = '';
    if (me.avatar) {
      const img = document.createElement('img');
      img.src = me.avatar;
      img.alt = '';
      img.addEventListener('error', () => {
        els.userAvatar.textContent = [...name][0]?.toUpperCase() || '?';
      });
      els.userAvatar.appendChild(img);
    } else {
      els.userAvatar.textContent = [...name][0]?.toUpperCase() || '?';
    }
  }

  function showGate(mode) {
    els.gateCard.hidden = mode === 'ready';
    els.loadingState.hidden = mode !== 'loading';
    els.signedOutState.hidden = mode !== 'signedOut';
    els.errorState.hidden = mode !== 'error';
    els.gameBoard.hidden = mode !== 'ready';
  }

  function applyAuthUI(loggedIn) {
    els.countStamp.hidden = !loggedIn;
    els.userChip.hidden = !loggedIn;
    els.loginLink.hidden = loggedIn;
    if (loggedIn) renderAccount();
    else {
      els.userName.textContent = '';
      els.userAvatar.textContent = '?';
      els.userChip.title = '';
    }
  }

  function signedOut() {
    state.members = [];
    state.me = null;
    state.ready = false;
    stopRolling();
    applyAuthUI(false);
    showGate('signedOut');
  }

  // ---------- 名单 / 候选池 ----------

  function poolMembers() {
    if (state.scope === 'registered') return state.members.filter((member) => member.registered);
    if (state.scope === 'online') return state.members.filter((member) => member.online);
    return state.members.slice();
  }

  function pickedNames() {
    return new Set(state.history.map((item) => item.name));
  }

  function remainingMembers() {
    const pool = poolMembers();
    if (!state.noRepeat) return pool;
    const picked = pickedNames();
    return pool.filter((member) => !picked.has(member.name));
  }

  function randomIndex(length) {
    if (length <= 1) return 0;
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    return Math.floor((buffer[0] / 4294967296) * length);
  }

  function updatePoolInfo() {
    const pool = poolMembers();
    const remaining = remainingMembers();
    const pickedInPool = pool.filter((member) => pickedNames().has(member.name)).length;
    els.poolLabel.textContent = state.noRepeat ? '还能抽' : '候选';
    els.poolCount.textContent = String(state.noRepeat ? remaining.length : pool.length);
    const scopeLabel = SCOPE_LABELS[state.scope] || '全班名单';
    if (state.noRepeat) {
      els.poolNote.textContent = `当前范围：${scopeLabel}，共 ${pool.length} 人；这一轮已经抽到 ${pickedInPool} 人，还剩 ${remaining.length} 人没被抽到。`;
    } else {
      els.poolNote.textContent = `当前范围：${scopeLabel}，共 ${pool.length} 人；每个人每次都有可能被抽到。`;
    }
    renderHistory(pool);
  }

  function renderHistory(pool = poolMembers()) {
    els.historyList.replaceChildren();
    const total = state.history.length;
    els.clearHistoryBtn.disabled = total === 0;
    if (total === 0) {
      els.historyNote.textContent = '抽到的同学会记在这里。';
      const empty = document.createElement('li');
      empty.className = 'picked-empty';
      empty.textContent = '还没有抽过，点「抽一位同学」开始吧。';
      els.historyList.appendChild(empty);
      return;
    }
    const pickedInPool = pool.filter((member) => pickedNames().has(member.name)).length;
    els.historyNote.textContent = state.noRepeat
      ? `这一轮已经抽到 ${pickedInPool} 位同学（共记录 ${total} 次）。`
      : `已经抽了 ${total} 次，抽到的同学都记在这里。`;

    const items = state.history.slice().reverse();
    const fragment = document.createDocumentFragment();
    items.forEach((entry, index) => {
      const li = document.createElement('li');
      li.className = 'picked-item';
      const name = document.createElement('span');
      name.className = 'picked-name';
      name.textContent = `${total - index}. ${entry.name}`;
      const time = document.createElement('span');
      time.className = 'picked-time';
      time.textContent = formatClock(entry.at);
      li.append(name, time);
      fragment.appendChild(li);
    });
    els.historyList.appendChild(fragment);
  }

  // ---------- 抽人动画 ----------

  function stopRolling() {
    if (state.timer) {
      clearTimeout(state.timer);
      state.timer = null;
    }
    state.rolling = false;
    els.pickBtn.disabled = false;
    els.pickDisplay.classList.remove('is-rolling');
  }

  function resetDisplay(text = '准备好了吗', chip = '点下面的按钮开始') {
    els.pickDisplay.classList.remove('is-rolling', 'is-winner');
    els.pickName.textContent = text;
    els.pickChip.textContent = chip;
  }

  function finishPick(winner) {
    state.rolling = false;
    state.timer = null;
    els.pickDisplay.classList.remove('is-rolling');
    els.pickDisplay.classList.add('is-winner');
    els.pickName.textContent = winner.name;
    els.pickChip.textContent = `请 ${winner.name} 来回答～`;
    els.pickBtn.disabled = false;
    els.pickBtn.textContent = '再抽一位';

    state.history.push({ name: winner.name, at: Date.now() });
    if (state.history.length > MAX_HISTORY) state.history = state.history.slice(-MAX_HISTORY);
    saveState();
    updatePoolInfo();
  }

  function pickWinner() {
    if (state.rolling || !state.ready) return;
    const pool = poolMembers();
    if (pool.length === 0) {
      showToast(state.scope === 'online' ? '现在没有在线同学，换个范围试试。' : '这个范围里还没有同学，换个范围试试。');
      return;
    }
    const remaining = remainingMembers();
    if (remaining.length === 0) {
      resetDisplay('都抽过啦', '点「重置名单」开始新一轮');
      showToast('这一轮的同学都抽过啦，点「重置名单」再来一轮。');
      return;
    }

    const winner = remaining[randomIndex(remaining.length)];
    state.rolling = true;
    els.pickBtn.disabled = true;
    els.pickBtn.textContent = '正在抽…';
    els.pickDisplay.classList.remove('is-winner');
    els.pickDisplay.classList.add('is-rolling');
    els.pickChip.textContent = '正在抽…';

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const totalSteps = reduceMotion ? 0 : 14 + randomIndex(5);
    let step = 0;

    const tick = () => {
      if (step >= totalSteps) {
        finishPick(winner);
        return;
      }
      step += 1;
      els.pickName.textContent = pool[randomIndex(pool.length)].name;
      state.timer = setTimeout(tick, 46 + step * 10);
    };

    if (totalSteps === 0) finishPick(winner);
    else tick();
  }

  function resetHistory() {
    if (state.rolling) return;
    if (state.history.length === 0) {
      showToast('还没有抽过，先抽一位吧。');
      return;
    }
    state.history = [];
    saveState();
    els.pickBtn.textContent = '抽一位同学';
    resetDisplay();
    updatePoolInfo();
    showToast('名单已重置，大家又都在候选里啦。');
  }

  // ---------- 载入 ----------

  async function loadMembers() {
    state.ready = false;
    applyAuthUI(false);
    showGate('loading');
    els.loadingState.textContent = '正在打开班级名单…';
    const [meResult, membersResult] = await Promise.all([api('/api/auth/me'), api('/api/members')]);
    if (membersResult.status === 401) {
      signedOut();
      return;
    }
    if (!membersResult.ok || !Array.isArray(membersResult.data.members)) {
      els.errorText.textContent = membersResult.data.error || '名单没打开，可能是网络不太稳。';
      showGate('error');
      return;
    }
    state.me =
      meResult.ok && meResult.data && meResult.data.authenticated ? meResult.data : { name: '同学', avatar: '' };
    state.members = membersResult.data.members
      .map((member) => ({
        name: String(member.name || ''),
        registered: Boolean(member.registered),
        online: Boolean(member.online),
        avatar: typeof member.avatar === 'string' ? member.avatar : '',
        vip: typeof member.vip === 'string' ? member.vip : '',
      }))
      .filter((member) => member.name);
    state.ready = true;
    applyAuthUI(true);
    showGate('ready');
    updatePoolInfo();
  }

  function syncControls() {
    document.querySelectorAll('input[name="pickScope"]').forEach((input) => {
      input.checked = input.value === state.scope;
    });
    els.noRepeat.checked = state.noRepeat;
  }

  function bindEvents() {
    els.pickBtn.addEventListener('click', pickWinner);
    els.resetBtn.addEventListener('click', resetHistory);
    els.clearHistoryBtn.addEventListener('click', resetHistory);
    els.retryBtn.addEventListener('click', loadMembers);
    els.noRepeat.addEventListener('change', () => {
      state.noRepeat = Boolean(els.noRepeat.checked);
      saveState();
      if (!state.rolling) updatePoolInfo();
      if (!state.rolling) els.pickBtn.textContent = state.history.length ? '再抽一位' : '抽一位同学';
    });
    document.querySelectorAll('input[name="pickScope"]').forEach((input) => {
      input.addEventListener('change', () => {
        if (!input.checked) return;
        state.scope = input.value;
        saveState();
        if (state.rolling) return;
        resetDisplay();
        els.pickBtn.textContent = '抽一位同学';
        updatePoolInfo();
      });
    });
  }

  function init() {
    setTodayLine();
    loadSaved();
    syncControls();
    bindEvents();
    loadMembers();
  }

  init();
})();
