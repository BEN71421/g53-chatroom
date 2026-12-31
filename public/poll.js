// 53 公司 · 五三投票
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
    openCount: $('openCount'),
    composeCard: $('composeCard'),
    pollForm: $('pollForm'),
    pollQuestion: $('pollQuestion'),
    optionInputs: $('optionInputs'),
    addOptionBtn: $('addOptionBtn'),
    pollError: $('pollError'),
    createPollBtn: $('createPollBtn'),
    filters: $('filters'),
    loadingState: $('loadingState'),
    signedOutState: $('signedOutState'),
    errorState: $('errorState'),
    errorText: $('errorText'),
    retryBtn: $('retryBtn'),
    emptyState: $('emptyState'),
    emptyTitle: $('emptyTitle'),
    emptyText: $('emptyText'),
    pollList: $('pollList'),
    toast: $('toast'),
  };

  const MAX_OPTIONS = 8;
  const MIN_OPTIONS = 2;
  const REFRESH_MS = 5000;
  const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

  const state = {
    polls: [],
    me: null,
    filter: 'open',
    ready: false,
    creating: false,
    voting: new Set(),
    managing: new Set(),
  };

  let toastTimer = null;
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

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 2300);
  }

  function setPollError(message) {
    els.pollError.textContent = message || '';
    els.pollError.hidden = !message;
  }

  function setTodayLine() {
    const now = new Date();
    els.todayLine.textContent = `${now.getMonth() + 1}月${now.getDate()}日 · 星期${WEEKDAYS[now.getDay()]}`;
  }

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function formatWhen(ts) {
    const date = new Date(Number(ts) || 0);
    if (!Number.isFinite(date.getTime()) || !ts) return '';
    const now = new Date();
    const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
    const sameDay = (a, b) =>
      a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    if (sameDay(date, now)) return `今天 ${time}`;
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (sameDay(date, yesterday)) return `昨天 ${time}`;
    if (date.getFullYear() === now.getFullYear()) return `${date.getMonth() + 1}月${date.getDate()}日 ${time}`;
    return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${time}`;
  }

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

  function applyAuthUI(loggedIn) {
    els.composeCard.hidden = !loggedIn;
    els.filters.hidden = !loggedIn;
    els.countStamp.hidden = !loggedIn;
    els.userChip.hidden = !loggedIn;
    els.loginLink.hidden = loggedIn;
    if (loggedIn) {
      renderAccount();
    } else {
      els.userName.textContent = '';
      els.userAvatar.textContent = '?';
      els.userChip.title = '';
    }
  }

  function showState(mode) {
    els.loadingState.hidden = mode !== 'loading';
    els.signedOutState.hidden = mode !== 'signedOut';
    els.errorState.hidden = mode !== 'error';
    els.emptyState.hidden = mode !== 'empty';
    els.pollList.hidden = mode !== 'polls';
  }

  // ---------- 发起投票表单 ----------

  function optionRows() {
    return [...els.optionInputs.querySelectorAll('.option-input-input')];
  }

  function syncOptionRows() {
    const rows = optionRows();
    rows.forEach((input, index) => {
      input.placeholder = `选项 ${index + 1}`;
      const remove = input.parentElement.querySelector('.option-remove');
      if (remove) remove.hidden = rows.length <= MIN_OPTIONS;
    });
    els.addOptionBtn.disabled = rows.length >= MAX_OPTIONS;
    els.addOptionBtn.textContent = rows.length >= MAX_OPTIONS ? '已经是 8 个选项啦' : '＋ 再加一个选项';
  }

  function addOptionRow(value = '') {
    const row = document.createElement('div');
    row.className = 'option-input-row';
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 60;
    input.className = 'option-input-input';
    input.autocomplete = 'off';
    input.value = value;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'option-remove';
    remove.textContent = '×';
    remove.title = '去掉这个选项';
    remove.setAttribute('aria-label', '去掉这个选项');
    remove.addEventListener('click', () => {
      if (optionRows().length <= MIN_OPTIONS) return;
      row.remove();
      syncOptionRows();
      const last = optionRows().pop();
      if (last) last.focus();
    });
    row.append(input, remove);
    els.optionInputs.appendChild(row);
    syncOptionRows();
    return input;
  }

  function resetPollForm() {
    els.pollForm.reset();
    els.optionInputs.replaceChildren();
    addOptionRow();
    addOptionRow();
    setPollError('');
  }

  function setCreateBusy(busy) {
    els.createPollBtn.disabled = busy;
    els.createPollBtn.textContent = busy ? '正在发起…' : '发起投票';
  }

  async function createPoll(event) {
    event.preventDefault();
    if (state.creating) return;
    const question = els.pollQuestion.value.replace(/\s+/g, ' ').trim();
    const options = optionRows()
      .map((input) => input.value.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (!question) {
      setPollError('先写下要投票的问题吧。');
      els.pollQuestion.focus();
      return;
    }
    if (options.length < MIN_OPTIONS) {
      setPollError('至少需要 2 个不一样的选项。');
      return;
    }
    setPollError('');
    state.creating = true;
    setCreateBusy(true);
    const result = await api('/api/polls', { method: 'POST', body: { question, options } });
    state.creating = false;
    setCreateBusy(false);

    if (result.status === 401) {
      sessionExpired();
      return;
    }
    if (!result.ok || !result.data.poll) {
      setPollError(result.data.error || '投票没有发起来，再试一次。');
      return;
    }
    state.polls.unshift(result.data.poll);
    if (state.filter === 'closed') state.filter = 'open';
    resetPollForm();
    render();
    showToast('投票已发起，等大家来选吧！');
    els.pollQuestion.focus();
  }

  // ---------- 投票卡片 ----------

  function replacePoll(poll) {
    const index = state.polls.findIndex((item) => item.id === poll.id);
    if (index === -1) state.polls.unshift(poll);
    else state.polls[index] = poll;
  }

  async function vote(pollId, option) {
    if (state.voting.has(pollId)) return;
    const poll = state.polls.find((item) => item.id === pollId);
    if (!poll || poll.closed) return;
    const previous = poll.myVote;
    state.voting.add(pollId);
    const result = await api(`/api/polls/${encodeURIComponent(pollId)}/vote`, {
      method: 'POST',
      body: { option },
    });
    state.voting.delete(pollId);
    if (result.status === 401) {
      sessionExpired();
      return;
    }
    if (!result.ok || !result.data.poll) {
      showToast(result.data.error || '这一票没有记上，再试一次。');
      return;
    }
    replacePoll(result.data.poll);
    render();
    if (previous === option) showToast('你已经投过这个选项啦，这一票还算数。');
    else if (previous >= 0) showToast('已改成你新选的选项。');
    else showToast('投票成功！');
  }

  async function managePoll(pollId, action) {
    if (state.managing.has(pollId)) return;
    const poll = state.polls.find((item) => item.id === pollId);
    if (!poll) return;
    if (action === 'delete' && !window.confirm(`确定要删除「${poll.question}」这个投票吗？删除后结果也会一起消失。`)) {
      return;
    }
    state.managing.add(pollId);
    let result;
    if (action === 'delete') {
      result = await api(`/api/polls/${encodeURIComponent(pollId)}`, { method: 'DELETE' });
    } else {
      result = await api(`/api/polls/${encodeURIComponent(pollId)}/${action}`, { method: 'POST', body: {} });
    }
    state.managing.delete(pollId);
    if (result.status === 401) {
      sessionExpired();
      return;
    }
    if (action === 'delete') {
      if (!result.ok) {
        showToast(result.data.error || '投票没有删掉，再试一次。');
        return;
      }
      state.polls = state.polls.filter((item) => item.id !== pollId);
      render();
      showToast('投票已删除。');
      return;
    }
    if (!result.ok || !result.data.poll) {
      showToast(result.data.error || '操作没有成功，再试一次。');
      return;
    }
    replacePoll(result.data.poll);
    render();
    showToast(action === 'close' ? '投票已结束。' : '投票已重新开放。');
  }

  function createPollItem(poll) {
    const item = document.createElement('li');
    item.className = `poll-item${poll.closed ? ' is-closed' : ''}`;
    item.dataset.id = poll.id;

    const top = document.createElement('div');
    top.className = 'poll-top';
    const question = document.createElement('h3');
    question.className = 'poll-question';
    question.textContent = poll.question;
    const status = document.createElement('span');
    status.className = `poll-status ${poll.closed ? 'status-closed' : 'status-open'}`;
    status.textContent = poll.closed ? '已结束' : '进行中';
    top.append(question, status);

    const meta = document.createElement('p');
    meta.className = 'poll-meta';
    meta.textContent = `由 ${poll.createdBy} 发起 · ${formatWhen(poll.createdAt)} · ${
      poll.totalVotes > 0 ? `已投 ${poll.totalVotes} 票` : '还没有人投票'
    }`;

    const options = document.createElement('div');
    options.className = 'poll-options';
    const total = Math.max(0, Number(poll.totalVotes) || 0);
    poll.options.forEach((option, index) => {
      const votes = Math.max(0, Number(option.votes) || 0);
      const pct = total > 0 ? Math.round((votes / total) * 100) : 0;
      const isMine = poll.myVote === index;

      const button = document.createElement('button');
      button.type = 'button';
      button.className = `poll-option${isMine ? ' is-mine' : ''}`;
      button.disabled = Boolean(poll.closed);
      button.style.setProperty('--pct', `${pct}%`);
      button.setAttribute('aria-pressed', String(isMine));
      button.setAttribute(
        'aria-label',
        `${option.text}，${votes} 票，占 ${pct}%${isMine ? '，我投的' : ''}${poll.closed ? '，投票已结束' : ''}`,
      );

      const bar = document.createElement('span');
      bar.className = 'poll-bar';
      bar.setAttribute('aria-hidden', 'true');

      const main = document.createElement('span');
      main.className = 'poll-option-main';
      const text = document.createElement('span');
      text.className = 'poll-option-text';
      text.textContent = option.text;
      main.appendChild(text);
      if (isMine) {
        const mineTag = document.createElement('span');
        mineTag.className = 'poll-mine-tag';
        mineTag.textContent = '我投的';
        main.appendChild(mineTag);
      }

      const count = document.createElement('span');
      count.className = 'poll-option-count';
      count.textContent = `${votes} 票 · ${pct}%`;

      button.append(bar, main, count);
      button.addEventListener('click', () => vote(poll.id, index));
      options.appendChild(button);
    });

    const foot = document.createElement('div');
    foot.className = 'poll-foot';
    const hint = document.createElement('span');
    hint.className = 'poll-hint';
    hint.textContent = poll.closed
      ? `${poll.closedBy || '发起人'} 结束了这个投票 · ${formatWhen(poll.closedAt)}`
      : poll.myVote >= 0
        ? '已投票，点别的选项可以改选'
        : '点选项投票，一人一票，可以改选';

    foot.appendChild(hint);

    if (poll.canManage) {
      const actions = document.createElement('div');
      actions.className = 'poll-actions';
      if (poll.closed) {
        const reopen = document.createElement('button');
        reopen.type = 'button';
        reopen.className = 'poll-action';
        reopen.textContent = '重新开放';
        reopen.addEventListener('click', () => managePoll(poll.id, 'reopen'));
        actions.appendChild(reopen);
      } else {
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'poll-action';
        close.textContent = '结束投票';
        close.addEventListener('click', () => managePoll(poll.id, 'close'));
        actions.appendChild(close);
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'poll-action danger';
      remove.textContent = '删除';
      remove.addEventListener('click', () => managePoll(poll.id, 'delete'));
      actions.appendChild(remove);
      foot.appendChild(actions);
    }

    item.append(top, meta, options, foot);
    return item;
  }

  function updateCounts() {
    const total = state.polls.length;
    const open = state.polls.filter((poll) => !poll.closed).length;
    const closed = total - open;
    els.openCount.textContent = String(open);
    document.querySelectorAll('[data-count]').forEach((element) => {
      const key = element.dataset.count;
      element.textContent = String(key === 'open' ? open : key === 'closed' ? closed : total);
    });
  }

  function setEmptyMessage() {
    const total = state.polls.length;
    if (total === 0) {
      els.emptyTitle.textContent = '还没有投票';
      els.emptyText.textContent = '在左边发起第一个投票吧，让大家一起选。';
    } else if (state.filter === 'open') {
      els.emptyTitle.textContent = '现在没有进行中的投票';
      els.emptyText.textContent = '可以新发起一个投票，或者切到「全部」看看以前的。';
    } else if (state.filter === 'closed') {
      els.emptyTitle.textContent = '还没有结束的投票';
      els.emptyText.textContent = '等投票结束后，结果会留在这里。';
    } else {
      els.emptyTitle.textContent = '还没有投票';
      els.emptyText.textContent = '在左边发起第一个投票吧。';
    }
  }

  function visiblePolls() {
    if (state.filter === 'open') return state.polls.filter((poll) => !poll.closed);
    if (state.filter === 'closed') return state.polls.filter((poll) => poll.closed);
    return state.polls;
  }

  function render() {
    if (!state.ready) return;
    updateCounts();
    document.querySelectorAll('.filter-btn').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.filter === state.filter));
    });
    const list = visiblePolls();
    if (list.length === 0) {
      setEmptyMessage();
      showState('empty');
      return;
    }
    els.pollList.replaceChildren();
    const fragment = document.createDocumentFragment();
    list.forEach((poll) => fragment.appendChild(createPollItem(poll)));
    els.pollList.appendChild(fragment);
    showState('polls');
  }

  // ---------- 载入与刷新 ----------

  function signedOut() {
    state.polls = [];
    state.me = null;
    state.ready = false;
    state.voting.clear();
    state.managing.clear();
    state.creating = false;
    setCreateBusy(false);
    stopRefresh();
    applyAuthUI(false);
    showState('signedOut');
  }

  function sessionExpired() {
    signedOut();
    showToast('登录过期了，重新登录后再来投票。');
  }

  function stopRefresh() {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }

  function startRefresh() {
    stopRefresh();
    refreshTimer = setInterval(refreshPolls, REFRESH_MS);
  }

  async function refreshPolls() {
    if (!state.ready || document.hidden) return;
    if (state.creating || state.voting.size || state.managing.size) return;
    const result = await api('/api/polls');
    if (result.status === 401) {
      sessionExpired();
      return;
    }
    if (!result.ok || !Array.isArray(result.data.polls)) return;
    if (JSON.stringify(result.data.polls) !== JSON.stringify(state.polls)) {
      state.polls = result.data.polls;
      render();
    }
  }

  async function loadPolls() {
    state.ready = false;
    stopRefresh();
    applyAuthUI(false);
    showState('loading');
    els.loadingState.textContent = '正在打开投票…';

    const [meResult, pollsResult] = await Promise.all([api('/api/auth/me'), api('/api/polls')]);
    if (pollsResult.status === 401) {
      signedOut();
      return;
    }
    if (!pollsResult.ok || !Array.isArray(pollsResult.data.polls)) {
      state.me = null;
      state.ready = false;
      applyAuthUI(false);
      els.errorText.textContent = pollsResult.data.error || '投票没打开，可能是网络不太稳。';
      showState('error');
      return;
    }
    state.me =
      meResult.ok && meResult.data && meResult.data.authenticated
        ? meResult.data
        : { name: '同学', avatar: '' };
    state.polls = pollsResult.data.polls;
    state.ready = true;
    applyAuthUI(true);
    render();
    startRefresh();
  }

  function bindEvents() {
    els.pollForm.addEventListener('submit', createPoll);
    els.addOptionBtn.addEventListener('click', () => {
      if (optionRows().length >= MAX_OPTIONS) return;
      const input = addOptionRow();
      input.focus();
    });
    els.retryBtn.addEventListener('click', loadPolls);
    els.filters.addEventListener('click', (event) => {
      const button = event.target.closest('.filter-btn');
      if (!button) return;
      const filter = button.dataset.filter;
      if (!['open', 'all', 'closed'].includes(filter)) return;
      state.filter = filter;
      render();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshPolls();
    });
  }

  function init() {
    setTodayLine();
    resetPollForm();
    bindEvents();
    loadPolls();
  }

  init();
})();
