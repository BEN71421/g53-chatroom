/* ============================================================
   53 公司 · 班级互动中心 前端（原生 JS，无第三方库）
   接龙报名 / 班级课表 / 匿名建议箱
   所有用户内容一律用 textContent 写入，绝不拼 innerHTML。
   ============================================================ */
(() => {
  'use strict';

  const TZ = 'Asia/Shanghai';
  const POLL_MS = 10_000;
  const MIN_PERIOD_ROWS = 8;
  const MAX_PERIOD_ROWS = 12;
  const MAX_SUGGESTION = 500;

  const DAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const STATUS_LABELS = { new: '待处理', planned: '已列入计划', done: '已完成', hidden: '已隐藏' };
  const STATUS_OPTIONS = [
    ['new', '待处理（不公开）'],
    ['planned', '已列入计划（公开）'],
    ['done', '已完成（公开）'],
    ['hidden', '已隐藏（不公开）'],
  ];
  const CATEGORY_LABELS = {
    study: '📚 学习',
    activity: '🎉 活动',
    food: '🍱 餐饮',
    facility: '🛠️ 设施',
    other: '💬 其他',
  };
  const TABS = ['chains', 'timetable', 'suggestions'];

  const state = {
    tab: 'chains',
    me: null,
    admin: false,
    chains: [],
    chainsLoaded: false,
    chainsSignature: '',
    timetable: null,
    editing: false,
    publicSuggestions: [],
    allSuggestions: [],
    suggestionCounts: {},
    serverAdmin: false,
    filter: 'all',
    wallSignature: '',
    adminSignature: '',
    drafts: { reply: new Map(), status: new Map() },
  };

  let toastTimer = null;
  let pollTimer = null;

  // ============================================================
  // 基础工具
  // ============================================================

  function $(id) {
    return document.getElementById(id);
  }

  function appendChildren(node, children) {
    for (const child of children) {
      if (child === null || child === undefined || child === false || child === '') continue;
      if (Array.isArray(child)) {
        appendChildren(node, child);
        continue;
      }
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
  }

  /** 安全地建 DOM：文本一律走 textContent */
  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    if (props) {
      for (const [key, value] of Object.entries(props)) {
        if (value === undefined || value === null || value === false) continue;
        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = String(value);
        else if (key === 'dataset') {
          for (const [k, v] of Object.entries(value)) node.dataset[k] = String(v);
        } else if (key.startsWith('on') && typeof value === 'function') {
          node.addEventListener(key.slice(2).toLowerCase(), value);
        } else if (value === true) {
          node.setAttribute(key, '');
        } else {
          node.setAttribute(key, String(value));
        }
      }
    }
    appendChildren(node, children);
    return node;
  }

  function show(node, visible) {
    if (node) node.hidden = !visible;
  }

  function toast(message, kind = 'ok') {
    const node = $('toast');
    if (!node) return;
    node.textContent = message;
    node.dataset.kind = kind;
    node.hidden = false;
    // 下一帧再加过渡类，保证动画能触发
    requestAnimationFrame(() => node.classList.add('is-on'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      node.classList.remove('is-on');
      node.hidden = true;
    }, 3200);
  }

  async function api(path, { method = 'GET', body } = {}) {
    const init = {
      method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
    };
    if (body !== undefined) init.body = JSON.stringify(body);
    let res;
    try {
      res = await fetch(path, init);
    } catch {
      const err = new Error('连不上服务器，请检查一下网络');
      err.status = 0;
      throw err;
    }
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      const err = new Error((data && typeof data.error === 'string' && data.error) || '刚才那一下没成功，请再试一次');
      err.status = res.status;
      throw err;
    }
    return data || {};
  }

  // ---------- 时间显示（全部按北京时间） ----------

  const partsFmt = new Intl.DateTimeFormat('zh-CN', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  function zonedParts(ms) {
    const out = {};
    for (const part of partsFmt.formatToParts(new Date(ms))) {
      if (part.type !== 'literal') out[part.type] = part.value;
    }
    return out;
  }

  function timeOnly(ms) {
    const p = zonedParts(ms);
    return `${p.hour}:${p.minute}`;
  }

  function dateOnly(ms) {
    const p = zonedParts(ms);
    const nowParts = zonedParts(Date.now());
    const md = `${Number(p.month)}月${Number(p.day)}日`;
    return p.year === nowParts.year ? md : `${p.year}年${md}`;
  }

  function dateKey(ms) {
    const p = zonedParts(ms);
    return `${p.year}-${p.month}-${p.day}`;
  }

  /** 目标日期相对「北京时间的今天」差几天（明天 = 1，昨天 = -1） */
  function dayDiff(ms) {
    const today = Date.parse(`${dateKey(Date.now())}T00:00:00Z`);
    const target = Date.parse(`${dateKey(ms)}T00:00:00Z`);
    return Math.round((target - today) / 86400000);
  }

  function beijingDayOfWeek(ms = Date.now()) {
    const shifted = new Date(ms + 8 * 3600 * 1000);
    const jsDay = shifted.getUTCDay();
    return jsDay === 0 ? 7 : jsDay;
  }

  function timeAgo(iso) {
    const ms = Date.parse(iso || '');
    if (!Number.isFinite(ms)) return '';
    const diff = Date.now() - ms;
    const abs = Math.abs(diff);
    const suffix = diff >= 0 ? '前' : '后';
    if (abs < 60_000) return '刚刚';
    if (abs < 3_600_000) return `${Math.floor(abs / 60_000)} 分钟${suffix}`;
    if (abs < 86_400_000 && dayDiff(ms) === 0) return `${Math.floor(abs / 3_600_000)} 小时${suffix}`;
    const d = dayDiff(ms);
    if (d === 0) return `今天 ${timeOnly(ms)}`;
    if (d === -1) return `昨天 ${timeOnly(ms)}`;
    if (d === 1) return `明天 ${timeOnly(ms)}`;
    return `${dateOnly(ms)} ${timeOnly(ms)}`;
  }

  function formatDeadline(iso) {
    const ms = Date.parse(iso || '');
    if (!Number.isFinite(ms)) return '';
    if (ms <= Date.now()) return `已截止 · ${dateOnly(ms)} ${timeOnly(ms)}`;
    const d = dayDiff(ms);
    const time = timeOnly(ms);
    if (d === 0) return `今天 ${time} 截止`;
    if (d === 1) return `明天 ${time} 截止`;
    if (d === 2) return `后天 ${time} 截止`;
    return `${dateOnly(ms)} ${time} 截止`;
  }

  function formatStamp(iso) {
    const ms = Date.parse(iso || '');
    if (!Number.isFinite(ms)) return '';
    return `${dateOnly(ms)} ${timeOnly(ms)}`;
  }

  // ============================================================
  // 身份（登录学生 / 管理员）
  // ============================================================

  async function refreshHint() {
    try {
      const data = await api('/api/class/admin-hint');
      state.admin = Boolean(data.canManage || data.admin);
      state.me = data.me && data.me.name ? { name: data.me.name } : null;
      return true;
    } catch {
      // 兜底：万一 admin-hint 不可用，至少用 /api/auth/me 认出登录学生
      try {
        const data = await api('/api/auth/me');
        state.me = data && data.authenticated && data.name ? { name: data.name } : null;
      } catch {
        /* 保持现状 */
      }
      return false;
    }
  }

  function renderAccount() {
    const chip = $('userChip');
    const loginLink = $('loginLink');
    const adminChip = $('adminChip');
    if (state.me) {
      show(chip, true);
      show(loginLink, false);
      $('userName').textContent = state.me.name;
      $('userAvatar').textContent = Array.from(state.me.name)[0] || '?';
    } else {
      show(chip, false);
      show(loginLink, true);
    }
    show(adminChip, state.admin);
  }

  function renderLoginState() {
    const loggedIn = Boolean(state.me);
    show($('chainComposeCard'), loggedIn);
    show($('chainLoginCard'), !loggedIn);
    show($('suggComposeCard'), loggedIn);
    show($('suggLoginCard'), !loggedIn);
  }

  function handleError(err) {
    if (err && err.status === 401) {
      state.me = null;
      renderAccount();
      renderLoginState();
      renderChains(true);
      toast('登录状态过期了，请去聊天室重新登录', 'error');
      refreshHint();
      return;
    }
    toast((err && err.message) || '出了点小问题，请再试一次', 'error');
    if (err && (err.status === 404 || err.status === 409)) {
      if (state.tab === 'chains') loadChains({ silent: true, force: true });
      if (state.tab === 'suggestions') loadSuggestions({ silent: true });
    }
  }

  async function withBusy(btn, fn) {
    if (!btn || btn.dataset.busy === '1') return;
    btn.dataset.busy = '1';
    const wasDisabled = btn.disabled;
    btn.disabled = true;
    try {
      await fn();
    } catch (err) {
      handleError(err);
    } finally {
      delete btn.dataset.busy;
      btn.disabled = wasDisabled;
    }
  }

  // ============================================================
  // 一、接龙报名
  // ============================================================

  async function loadChains({ silent = false, force = false } = {}) {
    if (!silent) {
      show($('chainLoading'), true);
      show($('chainErrorState'), false);
    }
    try {
      const data = await api('/api/class/chains');
      state.chains = Array.isArray(data.chains) ? data.chains : [];
      state.chainsLoaded = true;
      show($('chainLoading'), false);
      show($('chainErrorState'), false);
      renderChains(force);
    } catch (err) {
      show($('chainLoading'), false);
      if (!silent || !state.chainsLoaded) {
        $('chainErrorText').textContent = (err && err.message) || '可能是网络不太稳。';
        show($('chainErrorState'), true);
      }
    }
  }

  function chainStatusBadge(chain) {
    if (chain.manuallyClosed) return el('span', { class: 'badge badge-closed', text: '已关闭' });
    if (chain.closed || chain.expired) return el('span', { class: 'badge badge-closed', text: '已截止' });
    if (chain.full) return el('span', { class: 'badge badge-full', text: '名额已满' });
    return el('span', { class: 'badge badge-open', text: '报名中' });
  }

  function renderChainCard(chain) {
    const signups = Array.isArray(chain.signups) ? chain.signups : [];
    const count = Number.isFinite(Number(chain.count)) ? Number(chain.count) : signups.length;
    const capacity = chain.capacity == null ? null : Number(chain.capacity);

    const card = el('article', {
      class: `chain-card${chain.closed ? ' is-closed' : ''}${chain.full ? ' is-full' : ''}`,
      dataset: { id: chain.id },
    });

    card.append(
      el('header', { class: 'chain-head' },
        el('h3', { class: 'chain-title', text: chain.title }),
        chainStatusBadge(chain),
      ),
    );

    if (chain.note) card.append(el('p', { class: 'chain-note', text: chain.note }));

    const meta = el('div', { class: 'chain-meta' },
      el('span', { class: 'chain-meta-item', text: `👤 ${chain.createdBy || '同学'} 发起 · ${timeAgo(chain.createdAt)}` }),
    );
    if (chain.closeAt) {
      meta.append(el('span', { class: 'chain-meta-item', text: `⏰ ${formatDeadline(chain.closeAt)}` }));
    }
    card.append(meta);

    const percent = capacity ? Math.min(100, Math.round((count / capacity) * 100)) : 100;
    card.append(
      el('div', { class: 'chain-progress' },
        el('div', { class: 'progress-track' },
          el('div', { class: 'progress-fill', style: `width:${percent}%` }),
        ),
        el('span', { class: 'progress-text', text: capacity ? `已报 ${count} / ${capacity} 人` : `已报 ${count} 人` }),
      ),
    );

    const signupList = el('ol', { class: 'signup-list' });
    if (!signups.length) {
      signupList.append(el('li', { class: 'signup-empty', text: '还没有人报名，来做第一个吧。' }));
    } else {
      for (const item of signups) {
        signupList.append(
          el('li', { class: `signup-item${item.mine ? ' is-mine' : ''}` },
            el('span', { class: 'signup-pos', text: String(item.position) }),
            el('span', { class: 'signup-name', text: item.name }),
            item.mine ? el('span', { class: 'me-tag', text: '我' }) : null,
          ),
        );
      }
    }
    card.append(
      el('div', { class: 'signup-box' },
        el('p', { class: 'signup-title', text: `报名名单（${count} 人）· 按先后顺序` }),
        signupList,
      ),
    );

    const actions = el('footer', { class: 'chain-actions' });
    if (!state.me) {
      actions.append(el('a', { class: 'btn secondary', href: '/' }, '去登录后报名'));
    } else if (chain.joined) {
      actions.append(
        el('button', { class: 'btn secondary', type: 'button', dataset: { action: 'leave', id: chain.id } }, '取消报名'),
      );
    } else {
      const blocked = Boolean(chain.closed || chain.full);
      actions.append(
        el('button', {
          class: 'btn primary',
          type: 'button',
          dataset: { action: 'join', id: chain.id },
          disabled: blocked || null,
        }, chain.closed ? '已关闭，不能报名' : chain.full ? '名额已满' : '我要报名'),
      );
    }
    if (chain.canManage) {
      actions.append(el('span', { class: 'spacer' }));
      actions.append(
        el('button', {
          class: 'btn ghost',
          type: 'button',
          dataset: { action: chain.manuallyClosed ? 'reopen' : 'close', id: chain.id },
        }, chain.manuallyClosed ? '重新打开' : '关闭接龙'),
      );
      actions.append(
        el('button', { class: 'btn ghost danger', type: 'button', dataset: { action: 'delete', id: chain.id } }, '删除'),
      );
    }
    card.append(actions);

    return card;
  }

  function renderChains(force = false) {
    const chains = state.chains;
    const minute = Math.floor(Date.now() / 60000);
    const sig = JSON.stringify([
      state.me ? state.me.name : '',
      state.admin ? 1 : 0,
      minute,
      chains.map((c) => [
        c.id, c.title, c.note, c.capacity, c.closeAt, c.closed, c.manuallyClosed, c.full,
        c.count, c.joined, c.canManage, (c.signups || []).map((s) => s.name),
      ]),
    ]);
    if (!force && sig === state.chainsSignature) return;
    state.chainsSignature = sig;

    const list = $('chainList');
    list.replaceChildren();
    show($('chainEmpty'), state.chainsLoaded && chains.length === 0);
    for (const chain of chains) list.append(renderChainCard(chain));

    if (state.chainsLoaded) {
      const openCount = chains.filter((c) => !c.closed).length;
      $('stampNum').textContent = String(openCount);
      $('stampText').textContent = '个接龙进行中';
      show($('headStamp'), true);
    }
  }

  async function submitChain(event) {
    event.preventDefault();
    const errBox = $('chainError');
    show(errBox, false);

    const title = $('chainTitle').value.trim();
    const note = $('chainNote').value.trim();
    const capRaw = $('chainCapacity').value.trim();
    const closeRaw = $('chainCloseAt').value;

    if (Array.from(title).length < 1) {
      errBox.textContent = '请先写一个接龙标题。';
      show(errBox, true);
      return;
    }
    if (Array.from(title).length > 60) {
      errBox.textContent = '标题最多 60 个字。';
      show(errBox, true);
      return;
    }
    if (Array.from(note).length > 500) {
      errBox.textContent = '说明最多 500 个字。';
      show(errBox, true);
      return;
    }

    const body = { title };
    if (note) body.note = note;
    if (capRaw !== '') {
      const n = Number(capRaw);
      if (!Number.isInteger(n) || n < 1 || n > 200) {
        errBox.textContent = '名额需要是 1 到 200 的整数，或者留空表示不限。';
        show(errBox, true);
        return;
      }
      body.capacity = n;
    }
    if (closeRaw) {
      const date = new Date(closeRaw);
      if (Number.isNaN(date.getTime())) {
        errBox.textContent = '截止时间没看懂，请重新选一下。';
        show(errBox, true);
        return;
      }
      body.closeAt = date.toISOString();
    }

    const btn = $('chainSubmitBtn');
    btn.disabled = true;
    btn.textContent = '正在发起…';
    try {
      await api('/api/class/chains', { method: 'POST', body });
      $('chainForm').reset();
      toast('接龙已经发起了');
      await loadChains({ silent: true, force: true });
    } catch (err) {
      if (err && err.status === 401) {
        handleError(err);
      } else if (err && err.status && err.status >= 400 && err.status < 500) {
        errBox.textContent = err.message;
        show(errBox, true);
      } else {
        handleError(err);
      }
    } finally {
      btn.disabled = false;
      btn.textContent = '发起接龙';
    }
  }

  function bindChainEvents() {
    $('chainList').addEventListener('click', async (event) => {
      const btn = event.target.closest('button[data-action]');
      if (!btn || btn.disabled) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      if (!id) return;

      if (action === 'join') {
        await withBusy(btn, async () => {
          const data = await api(`/api/class/chains/${encodeURIComponent(id)}/join`, { method: 'POST', body: {} });
          const mine = data.chain && Array.isArray(data.chain.signups) ? data.chain.signups.find((s) => s.mine) : null;
          toast(mine ? `报名成功，你是第 ${mine.position} 位` : '报名成功');
          await loadChains({ silent: true, force: true });
        });
      } else if (action === 'leave') {
        if (!window.confirm('确定取消报名吗？')) return;
        await withBusy(btn, async () => {
          await api(`/api/class/chains/${encodeURIComponent(id)}/leave`, { method: 'POST', body: {} });
          toast('已取消报名');
          await loadChains({ silent: true, force: true });
        });
      } else if (action === 'close' || action === 'reopen') {
        await withBusy(btn, async () => {
          await api(`/api/class/chains/${encodeURIComponent(id)}/close`, {
            method: 'POST',
            body: { closed: action === 'close' },
          });
          toast(action === 'close' ? '接龙已关闭，不能再报名了' : '接龙已重新打开');
          await loadChains({ silent: true, force: true });
        });
      } else if (action === 'delete') {
        if (!window.confirm('删除这个接龙？已报名的名单也会一起删掉。')) return;
        await withBusy(btn, async () => {
          await api(`/api/class/chains/${encodeURIComponent(id)}`, { method: 'DELETE' });
          toast('接龙已删除');
          await loadChains({ silent: true, force: true });
        });
      }
    });

    $('chainRefreshBtn').addEventListener('click', () => {
      loadChains({ force: true });
    });
    $('chainRetryBtn').addEventListener('click', () => {
      loadChains();
    });
    $('chainForm').addEventListener('submit', submitChain);
  }

  // ============================================================
  // 二、班级课表
  // ============================================================

  async function loadTimetable({ silent = false } = {}) {
    try {
      const data = await api('/api/class/timetable');
      state.timetable = data;
      renderTimetableMeta(data);
      if (!state.editing) renderTimetable();
    } catch (err) {
      if (!silent) $('ttMeta').textContent = (err && err.message) || '课表没读到，请刷新试试。';
    }
  }

  function renderTimetableMeta(data) {
    const meta = $('ttMeta');
    const todayEl = $('ttToday');
    if (!data) {
      meta.textContent = '课表还没读到。';
      return;
    }
    if (data.updatedAt) {
      meta.textContent = `最后更新：${formatStamp(data.updatedAt)}${data.updatedBy ? ` · ${data.updatedBy}` : ''}`;
    } else {
      meta.textContent = '还没有人保存过课表，现在是默认的 8 节空课表。';
    }

    const todayDay = Number((data.today && data.today.day) || beijingDayOfWeek());
    const todayWeekday = (data.today && data.today.weekday) || DAY_NAMES[todayDay - 1];
    const todayDate = (data.today && data.today.date) || '';
    const dayData = (data.days || []).find((d) => Number(d.day) === todayDay);
    const lessons = (dayData && Array.isArray(dayData.periods) ? dayData.periods : [])
      .filter((p) => p && String(p.subject || '').trim());
    const head = `今天 ${todayWeekday}${todayDate ? `（${todayDate}）` : ''}`;
    if (lessons.length) {
      const names = lessons.map((p) => `${p.subject}${p.note ? `（${p.note}）` : ''}`).join('、');
      todayEl.textContent = `${head} · 共 ${lessons.length} 节：${names}`;
    } else {
      todayEl.textContent = `${head} · 今天没课，好好休息。`;
    }
    show(todayEl, true);
  }

  function renderTimetable() {
    const table = $('ttTable');
    if (!table) return;
    table.replaceChildren();
    const data = state.timetable;
    if (!data) return;

    const days = Array.isArray(data.days) ? data.days : [];
    const byDay = new Map(days.map((d) => [Number(d.day), d]));
    const todayDay = Number((data.today && data.today.day) || beijingDayOfWeek());

    // 列：周一到周五；周末有课才显示出来
    const columns = [1, 2, 3, 4, 5];
    for (const d of [6, 7]) {
      const day = byDay.get(d);
      if (day && Array.isArray(day.periods) && day.periods.some((p) => p && String(p.subject || '').trim())) columns.push(d);
    }

    let rowCount = MIN_PERIOD_ROWS;
    for (const d of columns) {
      const day = byDay.get(d);
      if (day && Array.isArray(day.periods)) rowCount = Math.max(rowCount, day.periods.length);
    }
    rowCount = Math.min(Math.max(rowCount, MIN_PERIOD_ROWS), MAX_PERIOD_ROWS);

    const thead = el('thead');
    const headRow = el('tr');
    headRow.append(el('th', { class: 'tt-corner', scope: 'col', text: '节次' }));
    for (const d of columns) {
      const isToday = d === todayDay;
      headRow.append(
        el('th', { class: `tt-day${isToday ? ' is-today' : ''}`, scope: 'col', dataset: { day: d } },
          el('span', { class: 'tt-day-name', text: DAY_NAMES[d - 1] }),
          isToday ? el('span', { class: 'tt-today-tag', text: '今天' }) : null,
        ),
      );
    }
    thead.append(headRow);

    const tbody = el('tbody');
    for (let i = 1; i <= rowCount; i += 1) {
      const tr = el('tr');
      tr.append(el('th', { class: 'tt-period', scope: 'row', text: `第 ${i} 节` }));
      for (const d of columns) {
        const day = byDay.get(d);
        const cell = day && Array.isArray(day.periods) ? day.periods.find((p) => Number(p.index) === i) : null;
        const hasClass = Boolean(cell && String(cell.subject || '').trim());
        const td = el('td', {
          class: `tt-cell${hasClass ? ' has-class' : ''}${d === todayDay ? ' is-today' : ''}`,
          dataset: { day: d, index: i },
        });
        if (state.editing) {
          const subjectInput = el('input', {
            type: 'text',
            class: 'tt-input',
            maxlength: '30',
            value: hasClass ? cell.subject : '',
            placeholder: '科目',
            dataset: { field: 'subject', day: d, index: i },
            'aria-label': `${DAY_NAMES[d - 1]}第 ${i} 节科目`,
          });
          const noteInput = el('input', {
            type: 'text',
            class: 'tt-input tt-input-note',
            maxlength: '30',
            value: cell && cell.note ? cell.note : '',
            placeholder: '备注',
            dataset: { field: 'note', day: d, index: i },
            'aria-label': `${DAY_NAMES[d - 1]}第 ${i} 节备注`,
          });
          td.append(subjectInput, noteInput);
        } else if (hasClass) {
          td.append(el('span', { class: 'tt-subject', text: cell.subject }));
          if (cell.note) td.append(el('span', { class: 'tt-note', text: cell.note }));
        } else {
          td.append(el('span', { class: 'tt-empty', text: '—' }));
        }
        tr.append(td);
      }
      tbody.append(tr);
    }

    table.append(thead, tbody);
  }

  function toggleTtEditUi() {
    show($('ttEditBtn'), !state.editing);
    show($('ttSaveBtn'), state.editing);
    show($('ttCancelBtn'), state.editing);
    if (state.editing) {
      show($('ttHint'), false);
      show($('ttError'), false);
    }
  }

  function showTtHint(message) {
    const hint = $('ttHint');
    hint.textContent = message;
    show(hint, true);
  }

  async function saveTimetable() {
    const btn = $('ttSaveBtn');
    if (btn.dataset.busy === '1') return;
    const errBox = $('ttError');
    show(errBox, false);
    show($('ttHint'), false);

    const dayCells = new Map();
    $('ttTable').querySelectorAll('input[data-field]').forEach((input) => {
      const day = Number(input.dataset.day);
      const index = Number(input.dataset.index);
      const field = input.dataset.field;
      if (!dayCells.has(day)) dayCells.set(day, new Map());
      const cells = dayCells.get(day);
      if (!cells.has(index)) cells.set(index, { index, subject: '', note: '' });
      cells.get(index)[field] = input.value.trim();
    });

    const days = [...dayCells.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([day, cells]) => ({
        day,
        periods: [...cells.values()].sort((a, b) => a.index - b.index),
      }));

    if (!days.length) {
      errBox.textContent = '课表是空的，没什么可以保存的。';
      show(errBox, true);
      return;
    }

    btn.dataset.busy = '1';
    btn.disabled = true;
    btn.textContent = '正在保存…';
    try {
      await api('/api/class/timetable', { method: 'PUT', body: { days } });
      state.editing = false;
      toggleTtEditUi();
      await loadTimetable({ silent: true });
      toast('课表已保存，同学们刷新就能看到');
    } catch (err) {
      if (err && (err.status === 401 || err.status === 403)) {
        showTtHint('请先到 /admin 用管理员密码登录后再编辑。');
        refreshHint();
      } else {
        errBox.textContent = (err && err.message) || '保存没成功，请再试一次。';
        show(errBox, true);
      }
    } finally {
      delete btn.dataset.busy;
      btn.disabled = false;
      btn.textContent = '保存课表';
    }
  }

  function bindTimetableEvents() {
    $('ttEditBtn').addEventListener('click', () => {
      if (!state.admin) {
        showTtHint('请先到 /admin 用管理员密码登录后再编辑。');
        return;
      }
      if (state.editing) return;
      state.editing = true;
      toggleTtEditUi();
      renderTimetable();
      const first = $('ttTable').querySelector('input');
      if (first) first.focus({ preventScroll: true });
    });

    $('ttCancelBtn').addEventListener('click', () => {
      state.editing = false;
      show($('ttError'), false);
      toggleTtEditUi();
      renderTimetable();
    });

    $('ttSaveBtn').addEventListener('click', saveTimetable);
  }

  // ============================================================
  // 三、匿名建议箱
  // ============================================================

  async function loadSuggestions({ silent = false } = {}) {
    try {
      const data = await api('/api/class/suggestions');
      const all = Array.isArray(data.suggestions) ? data.suggestions : [];
      state.allSuggestions = all;
      state.publicSuggestions = all.filter((s) => s.status === 'planned' || s.status === 'done');
      state.suggestionCounts = data.counts || {};
      state.serverAdmin = Boolean(data.admin);
      show($('suggWallLoading'), false);
      renderPublicWall();
      renderAdminPanel();
    } catch (err) {
      show($('suggWallLoading'), false);
      if (err && err.status === 401) {
        state.allSuggestions = [];
        state.publicSuggestions = [];
        state.serverAdmin = false;
        state.wallSignature = '';
        state.adminSignature = '';
        renderPublicWall(true);
        renderAdminPanel();
      } else if (!silent) {
        toast((err && err.message) || '建议箱没打开，请稍后再试', 'error');
      }
    }
  }

  function categoryChip(category) {
    return el('span', { class: 'cat-chip', text: CATEGORY_LABELS[category] || CATEGORY_LABELS.other });
  }

  function statusBadge(status) {
    return el('span', {
      class: `status-badge status-${status}`,
      text: STATUS_LABELS[status] || status,
    });
  }

  function renderPublicCard(item) {
    const card = el('article', { class: `sugg-card status-${item.status}`, dataset: { id: String(item.id) } });
    card.append(
      el('header', { class: 'sugg-head' },
        el('span', { class: 'sugg-no', text: `#${item.id}` }),
        categoryChip(item.category),
        statusBadge(item.status),
        el('span', { class: 'sugg-time', text: timeAgo(item.createdAt) }),
      ),
      el('p', { class: 'sugg-content', text: item.content }),
    );
    if (item.reply) {
      card.append(
        el('div', { class: 'sugg-reply' },
          el('span', { class: 'sugg-reply-label', text: '管理员回复' }),
          el('p', { text: item.reply }),
          item.repliedAt ? el('span', { class: 'sugg-reply-time', text: timeAgo(item.repliedAt) }) : null,
        ),
      );
    }
    return card;
  }

  function renderPublicWall(force = false) {
    const list = $('suggWallList');
    const items = state.publicSuggestions;
    const sig = JSON.stringify(items.map((s) => [s.id, s.status, s.reply, s.repliedAt]));
    if (!force && sig === state.wallSignature) {
      show($('suggWallEmpty'), items.length === 0);
      return;
    }
    state.wallSignature = sig;
    list.replaceChildren();
    show($('suggWallEmpty'), items.length === 0);
    for (const item of items) list.append(renderPublicCard(item));
  }

  function renderAdminCard(item) {
    const key = String(item.id);
    const draftStatus = state.drafts.status.get(key);
    const draftReply = state.drafts.reply.get(key);
    const currentStatus = draftStatus !== undefined ? draftStatus : item.status;
    const currentReply = draftReply !== undefined ? draftReply : item.reply || '';

    const card = el('article', { class: `sugg-card admin-card status-${item.status}`, dataset: { id: key } });
    card.append(
      el('header', { class: 'sugg-head' },
        el('span', { class: 'sugg-no', text: `#${item.id}` }),
        categoryChip(item.category),
        statusBadge(item.status),
        el('span', { class: 'sugg-time', text: `匿名提交 · ${timeAgo(item.createdAt)}` }),
      ),
      el('p', { class: 'sugg-content', text: item.content }),
    );

    const select = el('select', { class: 'sugg-status-select', 'aria-label': `建议 #${item.id} 的状态` });
    for (const [value, label] of STATUS_OPTIONS) select.append(el('option', { value, text: label }));
    select.value = currentStatus;
    select.addEventListener('change', () => {
      state.drafts.status.set(key, select.value);
    });

    const textarea = el('textarea', {
      class: 'sugg-reply-input',
      rows: '2',
      maxlength: '500',
      placeholder: '写一句公开回复（可不填），比如：下周五起加一节自习。',
      'aria-label': `建议 #${item.id} 的管理员回复`,
    });
    textarea.value = currentReply;
    textarea.addEventListener('input', () => {
      state.drafts.reply.set(key, textarea.value);
    });

    const actions = el('div', { class: 'sugg-admin-actions' },
      el('button', { class: 'btn primary small', type: 'button', dataset: { action: 'save' } }, '保存'),
      el('button', { class: 'btn ghost danger small', type: 'button', dataset: { action: 'delete' } }, '删除'),
    );

    card.append(el('div', { class: 'sugg-admin-form' }, select, textarea, actions));
    return card;
  }

  function renderAdminPanel(force = false) {
    const panel = $('suggAdminPanel');
    if (!state.serverAdmin) {
      panel.hidden = true;
      state.adminSignature = '';
      return;
    }
    panel.hidden = false;

    const counts = state.suggestionCounts || {};
    panel.querySelectorAll('.filter-btn').forEach((btn) => {
      const key = btn.dataset.filter;
      const span = btn.querySelector('[data-count]');
      const value = key === 'all' ? Number(counts.total) || 0 : Number(counts[key]) || 0;
      if (span) span.textContent = String(value);
      const active = key === state.filter;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    const items = state.allSuggestions.filter((s) => state.filter === 'all' || s.status === state.filter);
    const sig = JSON.stringify([state.filter, items.map((s) => [s.id, s.status, s.reply, s.repliedAt])]);
    if (!force && sig === state.adminSignature) return;
    state.adminSignature = sig;

    const list = $('suggAdminList');
    list.replaceChildren();
    show($('suggAdminEmpty'), items.length === 0);
    for (const item of items) list.append(renderAdminCard(item));
  }

  function updateSuggestionCounter() {
    const textarea = $('suggContent');
    const counter = $('suggCounter');
    if (!textarea || !counter) return;
    const len = Array.from(textarea.value.trim()).length;
    counter.textContent = `${len} / ${MAX_SUGGESTION}`;
    counter.classList.toggle('is-over', len > MAX_SUGGESTION);
  }

  async function submitSuggestion(event) {
    event.preventDefault();
    const errBox = $('suggError');
    show(errBox, false);
    const content = $('suggContent').value.trim();
    const category = $('suggCategory').value;
    const len = Array.from(content).length;
    if (len < 5) {
      errBox.textContent = '建议内容至少写 5 个字。';
      show(errBox, true);
      return;
    }
    if (len > MAX_SUGGESTION) {
      errBox.textContent = `建议内容最多 ${MAX_SUGGESTION} 个字。`;
      show(errBox, true);
      return;
    }

    const btn = $('suggSubmitBtn');
    btn.disabled = true;
    btn.textContent = '正在提交…';
    try {
      const data = await api('/api/class/suggestions', { method: 'POST', body: { content, category } });
      $('suggestionForm').reset();
      updateSuggestionCounter();
      toast(`已匿名提交，编号 #${data.id}。管理员看到后会回复，被采纳会出现在公开墙。`);
      await loadSuggestions({ silent: true });
    } catch (err) {
      if (err && err.status === 401) {
        handleError(err);
      } else if (err && (err.status === 400 || err.status === 429)) {
        errBox.textContent = err.message;
        show(errBox, true);
      } else {
        handleError(err);
      }
    } finally {
      btn.disabled = false;
      btn.textContent = '匿名提交';
    }
  }

  function bindSuggestionEvents() {
    $('suggestionForm').addEventListener('submit', submitSuggestion);
    $('suggContent').addEventListener('input', updateSuggestionCounter);

    $('suggFilters').addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-filter]');
      if (!btn) return;
      state.filter = btn.dataset.filter;
      renderAdminPanel(true);
    });

    $('suggAdminList').addEventListener('click', async (event) => {
      const btn = event.target.closest('button[data-action]');
      if (!btn || btn.disabled) return;
      const card = btn.closest('article[data-id]');
      if (!card) return;
      const id = btn.dataset.id || card.dataset.id;
      const action = btn.dataset.action;

      if (action === 'save') {
        const select = card.querySelector('.sugg-status-select');
        const textarea = card.querySelector('.sugg-reply-input');
        const status = select ? select.value : 'new';
        const reply = textarea ? textarea.value.trim() : '';
        await withBusy(btn, async () => {
          await api(`/api/class/suggestions/${encodeURIComponent(id)}/reply`, {
            method: 'POST',
            body: { status, reply },
          });
          state.drafts.reply.delete(String(id));
          state.drafts.status.delete(String(id));
          if (status === 'hidden') toast('已隐藏，公开墙上不再显示');
          else if (!reply && status === 'new') toast('已改回待处理');
          else toast('回复已保存');
          await loadSuggestions({ silent: true });
          renderAdminPanel(true);
          renderPublicWall(true);
        });
      } else if (action === 'delete') {
        if (!window.confirm(`删除建议 #${id}？删掉就找不回来了。`)) return;
        await withBusy(btn, async () => {
          await api(`/api/class/suggestions/${encodeURIComponent(id)}`, { method: 'DELETE' });
          state.drafts.reply.delete(String(id));
          state.drafts.status.delete(String(id));
          toast('建议已删除');
          await loadSuggestions({ silent: true });
          renderAdminPanel(true);
          renderPublicWall(true);
        });
      }
    });
  }

  // ============================================================
  // 标签页 / 轮询 / 启动
  // ============================================================

  function refreshCurrentTab(silent) {
    if (state.tab === 'chains') loadChains({ silent });
    else if (state.tab === 'timetable') loadTimetable({ silent });
    else if (state.tab === 'suggestions') loadSuggestions({ silent });
  }

  function switchTab(name, { push = true, load = true } = {}) {
    const next = TABS.includes(name) ? name : 'chains';
    state.tab = next;

    document.querySelectorAll('.tab').forEach((btn) => {
      const active = btn.dataset.tab === next;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.tabIndex = active ? 0 : -1;
    });
    document.querySelectorAll('.panel').forEach((panel) => {
      panel.hidden = panel.id !== `panel-${next}`;
    });
    if (push) {
      try {
        history.replaceState(null, '', `#${next}`);
      } catch {
        /* 忽略 */
      }
    }
    if (load) refreshCurrentTab(true);
  }

  function bindTabs() {
    document.querySelectorAll('.tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
      btn.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const tabs = [...document.querySelectorAll('.tab')];
        const index = tabs.indexOf(btn);
        const step = event.key === 'ArrowRight' ? 1 : tabs.length - 1;
        const target = tabs[(index + step) % tabs.length];
        target.focus();
        switchTab(target.dataset.tab);
      });
    });
    window.addEventListener('hashchange', () => {
      const name = location.hash.replace('#', '');
      if (TABS.includes(name) && name !== state.tab) switchTab(name, { push: false });
    });
  }

  function applyIdentity() {
    renderAccount();
    renderLoginState();
    renderChains(true);
    if (state.tab === 'timetable' && !state.editing) renderTimetable();
  }

  function startPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (document.hidden) return; // 页面隐藏时暂停刷新
      refreshCurrentTab(true);
    }, POLL_MS);
  }

  async function boot() {
    bindTabs();
    bindChainEvents();
    bindTimetableEvents();
    bindSuggestionEvents();

    const hash = location.hash.replace('#', '');
    switchTab(TABS.includes(hash) ? hash : 'chains', { push: false, load: false });

    await refreshHint();
    renderAccount();
    renderLoginState();

    await Promise.all([
      loadChains(),
      loadTimetable({ silent: true }),
      loadSuggestions({ silent: true }),
    ]);
    updateSuggestionCounter();
    startPolling();

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      refreshHint().then(() => {
        applyIdentity();
        refreshCurrentTab(true);
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
