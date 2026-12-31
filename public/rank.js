// 53 公司 · 五三荣誉榜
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
    studentCount: $('studentCount'),
    gateCard: $('gateCard'),
    loadingState: $('loadingState'),
    signedOutState: $('signedOutState'),
    errorState: $('errorState'),
    errorText: $('errorText'),
    retryBtn: $('retryBtn'),
    rankBoard: $('rankBoard'),
    podium: $('podium'),
    rankStats: $('rankStats'),
    myRank: $('myRank'),
    rankList: $('rankList'),
  };

  const REFRESH_MS = 10000;
  const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
  const MEDALS = ['🥇', '🥈', '🥉'];

  const state = {
    ranking: [],
    me: null,
    stats: null,
    updatedAt: 0,
    signature: '',
    ready: false,
    account: null,
  };

  let refreshTimer = null;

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

  function setTodayLine() {
    const now = new Date();
    els.todayLine.textContent = `${now.getMonth() + 1}月${now.getDate()}日 · 星期${WEEKDAYS[now.getDay()]}`;
  }

  function firstChar(name) {
    return [...String(name || '?')][0]?.toUpperCase() || '?';
  }

  function fillAvatar(container, name, avatar) {
    container.textContent = '';
    if (avatar) {
      const img = document.createElement('img');
      img.src = avatar;
      img.alt = '';
      img.addEventListener('error', () => {
        container.textContent = firstChar(name);
      });
      container.appendChild(img);
    } else {
      container.textContent = firstChar(name);
    }
  }

  function renderAccount() {
    const me = state.account || {};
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
        els.userAvatar.textContent = firstChar(name);
      });
      els.userAvatar.appendChild(img);
    } else {
      els.userAvatar.textContent = firstChar(name);
    }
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

  function showGate(mode) {
    els.gateCard.hidden = mode === 'ready';
    els.loadingState.hidden = mode !== 'loading';
    els.signedOutState.hidden = mode !== 'signedOut';
    els.errorState.hidden = mode !== 'error';
    els.rankBoard.hidden = mode !== 'ready';
  }

  // ---------- 渲染 ----------

  function renderPodium() {
    els.podium.replaceChildren();
    const top = state.ranking.slice(0, 3);
    const fragment = document.createDocumentFragment();
    top.forEach((row) => {
      const item = document.createElement('div');
      item.className = `podium-item place-${row.rank}`;

      const medal = document.createElement('div');
      medal.className = 'podium-medal';
      medal.textContent = MEDALS[row.rank - 1] || '🏅';
      medal.setAttribute('aria-hidden', 'true');

      const avatar = document.createElement('div');
      avatar.className = 'podium-avatar';
      fillAvatar(avatar, row.name, row.avatar);

      const name = document.createElement('div');
      name.className = 'podium-name';
      name.textContent = row.name;

      const coins = document.createElement('div');
      coins.className = 'podium-coins';
      coins.textContent = String(row.coins);
      const unit = document.createElement('small');
      unit.textContent = '五三币';
      coins.appendChild(unit);

      const tier = document.createElement('span');
      if (row.tierName) {
        tier.className = `podium-tier tier-badge tier-${row.tier}`;
        tier.textContent = `${row.tierName} VIP`;
      } else {
        tier.className = 'podium-tier';
        tier.textContent = '普通同学';
      }

      item.append(medal, avatar, name, coins, tier);
      fragment.appendChild(item);
    });
    els.podium.appendChild(fragment);
  }

  function renderStats() {
    const stats = state.stats || {};
    els.rankStats.replaceChildren();
    const entries = [
      ['同学', `${stats.students ?? state.ranking.length} 人`],
      ['总五三币', `${stats.totalCoins ?? 0}`],
      ['平均', `${stats.averageCoins ?? 0}`],
      ['VIP', `${stats.vipCount ?? 0} 人`],
    ];
    entries.forEach(([label, value]) => {
      const chip = document.createElement('span');
      chip.className = 'rank-stat';
      chip.append(document.createTextNode(label));
      const strong = document.createElement('strong');
      strong.textContent = value;
      chip.appendChild(strong);
      els.rankStats.appendChild(chip);
    });
  }

  function renderMyRank() {
    const me = state.me;
    if (!me) {
      els.myRank.hidden = true;
      return;
    }
    els.myRank.hidden = false;
    els.myRank.replaceChildren();
    const label = document.createElement('span');
    label.textContent = '我的排名';
    const pos = document.createElement('strong');
    pos.className = 'my-rank-pos';
    pos.textContent = `第 ${me.rank} 名`;
    const detail = document.createElement('span');
    detail.textContent = `${me.name} · ${me.coins} 五三币`;
    els.myRank.append(label, pos, detail);
    if (me.tierName) {
      const badge = document.createElement('span');
      badge.className = `tier-badge tier-${me.tier}`;
      badge.textContent = `${me.tierName} VIP`;
      els.myRank.appendChild(badge);
    }
  }

  function renderRankList() {
    els.rankList.replaceChildren();
    const fragment = document.createDocumentFragment();
    state.ranking.forEach((row) => {
      const item = document.createElement('li');
      item.className = `rank-item${row.rank <= 3 ? ` place-${row.rank}` : ''}${row.isMe ? ' is-me' : ''}`;

      const number = document.createElement('span');
      number.className = 'rank-number';
      number.textContent = row.rank <= 3 ? MEDALS[row.rank - 1] : `#${row.rank}`;
      if (row.rank <= 3) number.setAttribute('aria-label', `第 ${row.rank} 名`);

      const avatar = document.createElement('span');
      avatar.className = 'rank-avatar';
      fillAvatar(avatar, row.name, row.avatar);

      const name = document.createElement('span');
      name.className = 'rank-name';
      name.textContent = row.name;
      if (row.isMe) {
        const tag = document.createElement('span');
        tag.className = 'rank-me-tag';
        tag.textContent = '我';
        name.appendChild(tag);
      }

      const coins = document.createElement('span');
      coins.className = 'rank-coins';
      coins.textContent = String(row.coins);
      const unit = document.createElement('small');
      unit.textContent = '五三币';
      coins.appendChild(unit);

      const tier = document.createElement('span');
      if (row.tierName) {
        tier.className = `tier-badge tier-${row.tier} tier-badge-inline`;
        tier.textContent = row.tierName;
      } else {
        tier.className = 'rank-tier-placeholder';
        tier.textContent = '';
      }

      item.append(number, avatar, name, coins, tier);
      fragment.appendChild(item);
    });
    els.rankList.appendChild(fragment);
  }

  function render() {
    if (!state.ready) return;
    els.studentCount.textContent = String((state.stats && state.stats.students) ?? state.ranking.length);
    renderPodium();
    renderStats();
    renderMyRank();
    renderRankList();
  }

  // ---------- 载入与刷新 ----------

  function stopRefresh() {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }

  function signedOut() {
    state.ranking = [];
    state.me = null;
    state.stats = null;
    state.ready = false;
    state.signature = '';
    stopRefresh();
    applyAuthUI(false);
    showGate('signedOut');
  }

  function applyBoardData(data) {
    const ranking = Array.isArray(data.ranking) ? data.ranking : [];
    const stats = data.stats && typeof data.stats === 'object' ? data.stats : {};
    state.ranking = ranking.map((row, index) => ({
      rank: Number(row.rank) || index + 1,
      name: String(row.name || ''),
      coins: Math.max(0, Number(row.coins) || 0),
      tier: typeof row.tier === 'string' ? row.tier : '',
      tierName: typeof row.tierName === 'string' ? row.tierName : '',
      avatar: typeof row.avatar === 'string' ? row.avatar : '',
      isMe: Boolean(row.isMe),
    }));
    state.me = data.me && typeof data.me === 'object' ? data.me : null;
    state.stats = {
      students: Number(stats.students) || state.ranking.length,
      totalCoins: Math.max(0, Number(stats.totalCoins) || 0),
      averageCoins: Math.max(0, Number(stats.averageCoins) || 0),
      vipCount: Math.max(0, Number(stats.vipCount) || 0),
    };
    state.updatedAt = Number(data.updatedAt) || Date.now();
    state.signature = JSON.stringify([state.ranking, state.me, state.stats]);
  }

  async function refreshBoard() {
    if (!state.ready || document.hidden) return;
    const result = await api('/api/leaderboard');
    if (result.status === 401) {
      signedOut();
      return;
    }
    if (!result.ok || !Array.isArray(result.data.ranking)) return;
    const before = state.signature;
    applyBoardData(result.data);
    if (state.signature !== before) render();
  }

  async function loadBoard() {
    state.ready = false;
    stopRefresh();
    applyAuthUI(false);
    showGate('loading');
    els.loadingState.textContent = '正在打开荣誉榜…';
    const [meResult, boardResult] = await Promise.all([api('/api/auth/me'), api('/api/leaderboard')]);
    if (boardResult.status === 401) {
      signedOut();
      return;
    }
    if (!boardResult.ok || !Array.isArray(boardResult.data.ranking)) {
      els.errorText.textContent = boardResult.data.error || '荣誉榜没打开，可能是网络不太稳。';
      showGate('error');
      return;
    }
    state.account =
      meResult.ok && meResult.data && meResult.data.authenticated ? meResult.data : { name: '同学', avatar: '' };
    applyBoardData(boardResult.data);
    state.ready = true;
    applyAuthUI(true);
    showGate('ready');
    render();
    stopRefresh();
    refreshTimer = setInterval(refreshBoard, REFRESH_MS);
  }

  function bindEvents() {
    els.retryBtn.addEventListener('click', loadBoard);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshBoard();
    });
  }

  function init() {
    setTodayLine();
    bindEvents();
    loadBoard();
  }

  init();
})();
