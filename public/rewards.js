// 53 公司 · 五三币奖励中心
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const els = {
    todayLine: $('todayLine'),
    userChip: $('userChip'),
    userAvatar: $('userAvatar'),
    userName: $('userName'),
    loginLink: $('loginLink'),
    gateCard: $('gateCard'),
    loadingState: $('loadingState'),
    signedOutState: $('signedOutState'),
    errorState: $('errorState'),
    errorText: $('errorText'),
    retryBtn: $('retryBtn'),
    rewardsApp: $('rewardsApp'),
    coinBalance: $('coinBalance'),
    balanceDelta: $('balanceDelta'),
    tierChip: $('tierChip'),
    balanceDay: $('balanceDay'),
    dailyMeter: $('dailyMeter'),
    dailyEarned: $('dailyEarned'),
    dailyCap: $('dailyCap'),
    dailyMeterFill: $('dailyMeterFill'),
    dailyMeterTip: $('dailyMeterTip'),
    refreshBtn: $('refreshBtn'),
    taskProgressChip: $('taskProgressChip'),
    taskList: $('taskList'),
    tasksFoot: $('tasksFoot'),
    shopGrid: $('shopGrid'),
    backpackEmpty: $('backpackEmpty'),
    backpackList: $('backpackList'),
    couponBlock: $('couponBlock'),
    couponList: $('couponList'),
    ledgerError: $('ledgerError'),
    ledgerRetryBtn: $('ledgerRetryBtn'),
    ledgerEmpty: $('ledgerEmpty'),
    ledgerList: $('ledgerList'),
    ledgerCount: $('ledgerCount'),
    ledgerMoreBtn: $('ledgerMoreBtn'),
    confirmDialog: $('confirmDialog'),
    confirmKicker: $('confirmKicker'),
    confirmTitle: $('confirmTitle'),
    confirmText: $('confirmText'),
    confirmError: $('confirmError'),
    confirmOkBtn: $('confirmOkBtn'),
    confirmCancelBtn: $('confirmCancelBtn'),
    confirmCloseBtn: $('confirmCloseBtn'),
    toast: $('toast'),
  };

  const TASK_EMOJI = { checkin: '📅', todo3: '✅', chat5: '💬', ai1: '🤖', vote1: '🗳️' };
  const TYPE_LABEL = { badge: '徽章', theme: '聊天主题', cosmetic: '昵称装扮', coupon: '兑换券' };
  const TIER_NAME = { white: '白钻', gold: '金钻', red: '红钻' };
  const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
  const POLL_MS = 15000;
  const LEDGER_PAGE = 50;
  const LEDGER_MORE = 100;

  const state = {
    me: null,
    summary: null,
    signature: '',
    lastCoins: null,
    ledger: [],
    ledgerTotal: 0,
    ledgerHasMore: false,
    ledgerLoading: false,
    ledgerLoaded: false,
    ledgerError: false,
    busy: new Set(),
    refreshing: false,
    pollTimer: null,
    dialog: null,
    dialogPending: false,
  };

  let toastTimer = null;
  let coinTimer = null;

  // ---------- 小工具 ----------
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function formatNumber(value) {
    const n = Math.trunc(Number(value) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function formatDateTime(ms) {
    const date = new Date(Number(ms) || 0);
    if (!Number.isFinite(date.getTime()) || date.getTime() <= 0) return '';
    const now = new Date();
    const year = date.getFullYear() === now.getFullYear() ? '' : `${date.getFullYear()}年`;
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${year}${date.getMonth() + 1}月${date.getDate()}日 ${hh}:${mm}`;
  }

  function formatDate(ms) {
    const date = new Date(Number(ms) || 0);
    if (!Number.isFinite(date.getTime()) || date.getTime() <= 0) return '';
    const now = new Date();
    const year = date.getFullYear() === now.getFullYear() ? '' : `${date.getFullYear()}年`;
    return `${year}${date.getMonth() + 1}月${date.getDate()}日`;
  }

  function safeHref(value) {
    const href = String(value || '');
    if (!href.startsWith('/') || href.startsWith('//')) return '';
    return href;
  }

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
    els.toast.textContent = String(message || '');
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 2600);
  }

  function setTodayLine() {
    const now = new Date();
    els.todayLine.textContent = `${now.getMonth() + 1}月${now.getDate()}日 · 星期${WEEKDAYS[now.getDay()]}`;
  }

  // ---------- 登录态 ----------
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
    els.gateCard.hidden = mode === 'app';
    els.loadingState.hidden = mode !== 'loading';
    els.signedOutState.hidden = mode !== 'signedOut';
    els.errorState.hidden = mode !== 'error';
    els.rewardsApp.hidden = mode !== 'app';
  }

  function handleSignedOut() {
    stopPolling();
    state.me = null;
    state.summary = null;
    state.signature = '';
    state.lastCoins = null;
    state.ledger = [];
    state.ledgerTotal = 0;
    state.ledgerHasMore = false;
    state.ledgerLoaded = false;
    state.ledgerError = false;
    els.userChip.hidden = true;
    els.loginLink.hidden = false;
    state.busy.clear();
    showGate('signedOut');
  }

  // ---------- 数据变化签名（轮询静默刷新时避免无意义重绘） ----------
  function signatureOf(summary) {
    return JSON.stringify({
      day: summary.day,
      coins: summary.coins,
      tier: summary.tier,
      dailyEarned: summary.dailyEarned,
      dailyCap: summary.dailyCap,
      tasks: (summary.tasks || []).map((task) => [task.task, task.progress, task.target, task.claimed, task.claimable, task.available]),
      items: (summary.items || []).map((item) => [item.id, item.owned, item.equipped, item.canAfford, item.shortfall]),
      owned: summary.owned || [],
      equipped: summary.equipped || {},
      coupons: (summary.coupons || []).map((coupon) => [coupon.id, coupon.status, coupon.expired]),
    });
  }

  function clearDelta() {
    els.balanceDelta.hidden = true;
    els.balanceDelta.classList.remove('is-float');
    els.coinBalance.classList.remove('is-bump');
  }

  function animateCoins(from, to) {
    const delta = to - from;
    if (!delta) return;
    clearTimeout(coinTimer);
    clearDelta();
    // 重新触发 CSS 动画
    void els.coinBalance.offsetWidth;
    els.coinBalance.classList.add('is-bump');
    els.balanceDelta.textContent = `${delta > 0 ? '+' : ''}${formatNumber(delta)}`;
    els.balanceDelta.className = `balance-delta ${delta > 0 ? 'plus' : 'minus'}`;
    els.balanceDelta.hidden = false;
    void els.balanceDelta.offsetWidth;
    els.balanceDelta.classList.add('is-float');
    coinTimer = setTimeout(() => {
      clearDelta();
    }, 1100);
  }

  function applySummary(summary) {
    const previousCoins = state.lastCoins;
    state.summary = summary;
    state.signature = signatureOf(summary);
    state.lastCoins = Math.max(0, Math.trunc(Number(summary.coins) || 0));
    renderAll(summary);
    if (previousCoins !== null && previousCoins !== state.lastCoins) {
      animateCoins(previousCoins, state.lastCoins);
    }
  }

  // ---------- 余额卡 ----------
  function renderBalance(summary) {
    const coins = Math.max(0, Math.trunc(Number(summary.coins) || 0));
    els.coinBalance.textContent = formatNumber(coins);
    els.balanceDelta.textContent = '';

    const tierKey = String(summary.tier || '');
    const tierName = String(summary.tierName || '');
    let tierLabel = '普通同学';
    if (tierKey) {
      const zh = TIER_NAME[tierKey] || (tierName && tierName !== tierKey ? tierName : tierKey);
      tierLabel = `${zh} VIP`;
    }
    els.tierChip.textContent = tierLabel;
    els.balanceDay.textContent = summary.day ? `${summary.day} · 北京时间` : '今天';

    const earned = Math.max(0, Math.trunc(Number(summary.dailyEarned) || 0));
    const cap = Math.max(0, Math.trunc(Number(summary.dailyCap) || 0));
    els.dailyEarned.textContent = formatNumber(earned);
    els.dailyCap.textContent = formatNumber(cap);
    const ratio = cap > 0 ? Math.min(100, Math.round((earned / cap) * 100)) : 0;
    els.dailyMeterFill.style.width = `${ratio}%`;
    els.dailyMeter.setAttribute('aria-valuemin', '0');
    els.dailyMeter.setAttribute('aria-valuemax', String(cap));
    els.dailyMeter.setAttribute('aria-valuenow', String(Math.min(earned, cap)));
    const full = cap > 0 && earned >= cap;
    els.dailyMeter.classList.toggle('is-full', full);
    els.dailyMeterTip.textContent = full ? '今天的任务都领完啦，明天北京时间 0 点再来' : '每天北京时间 0 点重置';

    els.tasksFoot.textContent = `每天北京时间 0 点重置 · 每个任务每天只能领一次 · 全部做完一天最多 ${formatNumber(cap)} 五三币`;
  }

  // ---------- 今日任务 ----------
  function buildTaskButton(task) {
    if (task.claimed) {
      return el('span', 'task-btn is-claimed', '已领取');
    }
    if (task.claimable) {
      const button = el('button', 'primary-btn task-btn', '领取');
      button.type = 'button';
      button.addEventListener('click', () => claimTask(task.task, button));
      return button;
    }
    const href = safeHref(task.href);
    if (href) {
      const link = el('a', 'secondary-btn task-btn', '去完成');
      link.href = href;
      return link;
    }
    const button = el('button', 'secondary-btn task-btn is-waiting', '未完成');
    button.type = 'button';
    button.disabled = true;
    return button;
  }

  function buildTaskRow(task) {
    const target = Math.max(1, Math.trunc(Number(task.target) || 1));
    const done = Math.max(0, Math.min(target, Math.trunc(Number(task.progress) || 0)));
    const row = el('li', 'task-row');
    row.dataset.task = String(task.task);
    if (task.claimed) row.classList.add('is-claimed');
    if (!task.claimed && task.claimable) row.classList.add('is-ready');

    const icon = el('span', 'task-icon', TASK_EMOJI[task.task] || '🎯');
    icon.setAttribute('aria-hidden', 'true');

    const body = el('div', 'task-body');
    const top = el('div', 'task-top');
    top.append(el('h3', 'task-title', task.title || task.task), el('span', 'task-reward', `+${formatNumber(task.reward)} 币`));

    const desc = el('p', 'task-desc', task.desc || '');

    const progress = el('div', 'task-progress');
    const meter = el('div', 'meter meter-thin');
    meter.setAttribute('role', 'progressbar');
    meter.setAttribute('aria-label', `${task.title || task.task} 进度`);
    meter.setAttribute('aria-valuemin', '0');
    meter.setAttribute('aria-valuemax', String(target));
    meter.setAttribute('aria-valuenow', String(done));
    const fill = el('span', 'meter-fill');
    fill.style.width = `${Math.round((done / target) * 100)}%`;
    meter.append(fill);
    progress.append(meter, el('span', 'task-progress-text', `${done}/${target}`));

    body.append(top, desc, progress);

    const action = el('div', 'task-action');
    action.append(buildTaskButton(task));

    row.append(icon, body, action);
    return row;
  }

  function renderTasks(summary) {
    const tasks = (Array.isArray(summary.tasks) ? summary.tasks : []).filter((task) => task.available !== false);
    const claimedCount = tasks.filter((task) => task.claimed).length;
    const readyCount = tasks.filter((task) => !task.claimed && task.claimable).length;
    els.taskProgressChip.textContent =
      readyCount > 0 ? `可领 ${readyCount} 个 · 已领 ${claimedCount}/${tasks.length}` : `已领 ${claimedCount}/${tasks.length}`;
    els.taskList.replaceChildren(...tasks.map((task) => buildTaskRow(task)));
  }

  async function claimTask(taskId, button) {
    if (state.busy.size > 0) return;
    const key = `claim:${taskId}`;
    state.busy.add(key);
    if (button) {
      button.disabled = true;
      button.textContent = '领取中…';
    }
    try {
      const result = await api('/api/rewards/claim', { method: 'POST', body: { task: taskId } });
      if (result.status === 401) {
        handleSignedOut();
        return;
      }
      if (result.ok && result.data.summary) {
        applySummary(result.data.summary);
        showToast(`领取成功，+${formatNumber(result.data.gain)} 五三币`);
        await loadLedger(true);
        return;
      }
      showToast(result.data.error || (result.status === 409 ? '今天已经领过啦' : '领取失败，请稍后再试'));
      await refreshSummary({ silent: true, force: true });
    } finally {
      state.busy.delete(key);
    }
  }

  // ---------- 兑换商店 ----------
  function onBuyClick(item) {
    const price = Math.max(0, Math.trunc(Number(item.price) || 0));
    if (!item.canAfford) {
      const shortfall = Math.max(0, Math.trunc(Number(item.shortfall) || 0));
      openDialog({
        kicker: '五三币不够',
        title: `还差 ${formatNumber(shortfall)} 枚五三币`,
        text: `兑换「${item.name}」需要 ${formatNumber(price)} 五三币，你现在有 ${formatNumber(Number(state.summary?.coins) || 0)} 枚，还差 ${formatNumber(shortfall)} 枚。先去签到或做今日任务，攒够了再来。`,
        cancelLabel: '知道了',
        okLabel: '',
      });
      return;
    }
    const isCoupon = item.kind === 'consumable';
    openDialog({
      kicker: '确认兑换',
      title: `兑换「${item.name}」？`,
      text: isCoupon
        ? `将立即扣除 ${formatNumber(price)} 五三币，得到一张 7 天内有效的兑换券（带兑换码，交给管理员在后台兑换展示）。兑换后立即扣币，不可退款。`
        : `将立即扣除 ${formatNumber(price)} 五三币，永久拥有「${item.name}」。兑换后立即扣币，不可退款。`,
      okLabel: '确认兑换',
      busyLabel: '兑换中…',
      cancelLabel: '再想想',
      onOk: async () => {
        const result = await api('/api/rewards/buy', { method: 'POST', body: { itemId: item.id } });
        if (result.status === 401) {
          handleSignedOut();
          return { ok: true };
        }
        if (result.ok) {
          if (result.data.summary) applySummary(result.data.summary);
          const coupon = result.data.coupon;
          showToast(
            coupon && coupon.code ? `兑换成功！兑换码 ${coupon.code}，7 天内有效` : `兑换成功，「${item.name}」已放进背包`,
          );
          await loadLedger(true);
          return { ok: true };
        }
        if (result.status === 409) await refreshSummary({ silent: true, force: true });
        return { ok: false, message: result.data.error || '兑换失败，请稍后再试' };
      },
    });
  }

  function buildShopItem(item) {
    const owned = Boolean(item.owned);
    const equipped = Boolean(item.equipped);
    const li = el('li', 'shop-item');
    li.dataset.item = String(item.id);
    if (owned) li.classList.add('is-owned');
    if (equipped) li.classList.add('is-equipped');

    const top = el('div', 'shop-top');
    const emoji = el('span', 'shop-emoji', item.emoji || '🎁');
    emoji.setAttribute('aria-hidden', 'true');
    const badge = el(
      'span',
      `shop-badge ${item.kind === 'consumable' ? 'kind-coupon' : 'kind-permanent'}`,
      item.badge || (item.kind === 'consumable' ? '7 天券' : '永久'),
    );
    top.append(emoji, badge);

    const name = el('h3', 'shop-name', item.name || item.id);
    const desc = el('p', 'shop-desc', item.desc || '');

    const foot = el('div', 'shop-foot');
    const price = el('span', 'shop-price');
    price.append(el('span', 'shop-price-num', formatNumber(item.price)), document.createTextNode(' 五三币'));
    const button = el('button', 'shop-btn');
    button.type = 'button';
    foot.append(price, button);

    li.append(top, name, desc, foot);

    if (owned && item.slot) {
      button.className = 'secondary-btn shop-btn';
      button.textContent = equipped ? '取消佩戴' : '佩戴';
      button.addEventListener('click', () => toggleEquip(item, button));
      li.append(el('p', 'shop-state', equipped ? '已佩戴中 · 再点一下可以取消' : '已拥有 · 点「佩戴」就能用上'));
    } else if (owned) {
      button.className = 'secondary-btn shop-btn';
      button.textContent = '已拥有';
      button.disabled = true;
      li.append(el('p', 'shop-state', '已拥有'));
    } else {
      button.className = 'primary-btn shop-btn';
      button.textContent = '兑换';
      if (!item.canAfford) {
        button.classList.add('is-short');
        li.append(el('p', 'shop-short', `还差 ${formatNumber(item.shortfall)} 五三币`));
      }
      button.addEventListener('click', () => onBuyClick(item));
    }
    return li;
  }

  function renderShop(summary) {
    const items = Array.isArray(summary.items) ? summary.items : [];
    els.shopGrid.replaceChildren(...items.map((item) => buildShopItem(item)));
  }

  async function toggleEquip(item, button) {
    if (state.busy.size > 0) return;
    const slot = String(item.slot || '');
    if (!slot) return;
    const equippedNow = Boolean(state.summary && state.summary.equipped && state.summary.equipped[slot] === item.id);
    const key = `equip:${slot}:${item.id}`;
    state.busy.add(key);
    if (button) {
      button.disabled = true;
      button.textContent = '处理中…';
    }
    try {
      const result = await api('/api/rewards/equip', {
        method: 'POST',
        body: { slot, itemId: equippedNow ? '' : item.id },
      });
      if (result.status === 401) {
        handleSignedOut();
        return;
      }
      if (result.ok && result.data.summary) {
        applySummary(result.data.summary);
        showToast(equippedNow ? `已取消佩戴「${item.name}」` : `已佩戴「${item.name}」`);
        return;
      }
      showToast(result.data.error || '操作失败，请稍后再试');
      await refreshSummary({ silent: true, force: true });
    } finally {
      state.busy.delete(key);
    }
  }

  // ---------- 我的背包 ----------
  function buildBackpackItem(item, entry, equipped) {
    const li = el('li', 'backpack-item');
    const emoji = el('span', 'backpack-emoji', item.emoji || '🎁');
    emoji.setAttribute('aria-hidden', 'true');

    const body = el('div', 'backpack-body');
    const nameLine = el('p', 'backpack-name');
    nameLine.append(el('span', '', item.name || item.id));
    nameLine.append(el('span', 'backpack-type', TYPE_LABEL[item.type] || '物品'));
    const isEquipped = Boolean(item.slot) && equipped[item.slot] === item.id;
    if (isEquipped) nameLine.append(el('span', 'backpack-equipped', '佩戴中'));

    const acquired = formatDate(entry.acquiredAt);
    body.append(nameLine, el('p', 'backpack-meta', acquired ? `${acquired} 换到的` : '已拥有'));
    li.append(emoji, body);

    if (item.slot) {
      const button = el('button', 'secondary-btn backpack-btn', isEquipped ? '取消佩戴' : '佩戴');
      button.type = 'button';
      button.addEventListener('click', () => toggleEquip(item, button));
      li.append(button);
    }
    return li;
  }

  function buildCouponItem(coupon) {
    const used = Boolean(coupon.used);
    const expired = Boolean(coupon.expired);
    const inactive = used || expired;
    const li = el('li', `coupon-item${inactive ? ' is-inactive' : ''}`);

    const line = el('div', 'coupon-line');
    line.append(el('span', 'coupon-code', coupon.code || '（兑换码缺失）'));
    const statusText = used ? '已使用' : expired ? '已过期' : '有效';
    const statusClass = used ? ' is-used' : expired ? ' is-expired' : '';
    line.append(el('span', `coupon-status${statusClass}`, statusText));

    const meta = el('p', 'coupon-meta', `「${coupon.itemName || '全班置顶卡'}」 · 有效期至 ${formatDateTime(coupon.expiresAt)}`);
    li.append(line, meta);
    return li;
  }

  function renderBackpack(summary) {
    const items = Array.isArray(summary.items) ? summary.items : [];
    const inventory = Array.isArray(summary.inventory) ? summary.inventory : [];
    const equipped = summary.equipped || {};
    const rows = [];
    for (const entry of inventory) {
      const item = items.find((candidate) => candidate.id === entry.itemId);
      if (!item) continue;
      rows.push(buildBackpackItem(item, entry, equipped));
    }
    els.backpackList.replaceChildren(...rows);

    const coupons = Array.isArray(summary.coupons) ? summary.coupons : [];
    els.couponBlock.hidden = coupons.length === 0;
    els.couponList.replaceChildren(...coupons.map((coupon) => buildCouponItem(coupon)));
    els.backpackEmpty.hidden = rows.length > 0 || coupons.length > 0;
  }

  // ---------- 五三币流水 ----------
  function buildLedgerRow(entry) {
    const li = el('li', 'ledger-row');
    const main = el('div', 'ledger-main');
    main.append(el('p', 'ledger-reason', entry.reason || '五三币变动'), el('p', 'ledger-time', formatDateTime(entry.createdAt)));
    const delta = Math.trunc(Number(entry.delta) || 0);
    const amount = el('span', `ledger-delta ${delta < 0 ? 'minus' : 'plus'}`, `${delta > 0 ? '+' : ''}${formatNumber(delta)}`);
    li.append(main, amount);
    return li;
  }

  function renderLedger() {
    els.ledgerError.hidden = !state.ledgerError;
    els.ledgerEmpty.hidden = state.ledgerError || !state.ledgerLoaded || state.ledger.length > 0;
    els.ledgerList.replaceChildren(...state.ledger.map((entry) => buildLedgerRow(entry)));
    if (!state.ledgerLoaded) {
      els.ledgerCount.textContent = '';
    } else if (state.ledgerTotal > 0) {
      els.ledgerCount.textContent = `共 ${formatNumber(state.ledgerTotal)} 条 · 已显示 ${formatNumber(state.ledger.length)} 条`;
    } else {
      els.ledgerCount.textContent = '';
    }
    els.ledgerMoreBtn.hidden = !state.ledgerHasMore || state.ledgerError;
    els.ledgerMoreBtn.disabled = state.ledgerLoading;
    els.ledgerMoreBtn.textContent = state.ledgerLoading ? '加载中…' : '展开更多';
  }

  async function loadLedger(reset) {
    if (state.ledgerLoading) return;
    state.ledgerLoading = true;
    if (reset) renderLedger();
    try {
      const offset = reset ? 0 : state.ledger.length;
      const limit = reset ? LEDGER_PAGE : LEDGER_MORE;
      const result = await api(`/api/rewards/ledger?limit=${limit}&offset=${offset}`);
      if (result.status === 401) {
        handleSignedOut();
        return;
      }
      if (!result.ok) {
        if (reset) {
          state.ledger = [];
          state.ledgerTotal = 0;
          state.ledgerHasMore = false;
          state.ledgerLoaded = true;
          state.ledgerError = true;
        } else {
          showToast(result.data.error || '流水加载失败，请稍后再试');
        }
        return;
      }
      const entries = Array.isArray(result.data.entries) ? result.data.entries : [];
      state.ledger = reset ? entries : state.ledger.concat(entries);
      state.ledgerTotal = Number(result.data.total) || 0;
      state.ledgerHasMore = Boolean(result.data.hasMore);
      state.ledgerLoaded = true;
      state.ledgerError = false;
    } finally {
      state.ledgerLoading = false;
      renderLedger();
    }
  }

  // ---------- 确认弹窗 ----------
  function openDialog(config) {
    state.dialog = config;
    els.confirmKicker.textContent = config.kicker || '';
    els.confirmTitle.textContent = config.title || '';
    els.confirmText.textContent = config.text || '';
    els.confirmError.hidden = true;
    els.confirmError.textContent = '';
    const hasOk = Boolean(config.okLabel);
    els.confirmOkBtn.hidden = !hasOk;
    els.confirmOkBtn.textContent = config.okLabel || '';
    els.confirmOkBtn.disabled = false;
    els.confirmCancelBtn.textContent = config.cancelLabel || '取消';
    els.confirmDialog.classList.toggle('is-notice', !hasOk);
    if (typeof els.confirmDialog.showModal === 'function') {
      if (!els.confirmDialog.open) els.confirmDialog.showModal();
    } else {
      els.confirmDialog.setAttribute('open', '');
    }
    if (hasOk) els.confirmOkBtn.focus();
    else els.confirmCancelBtn.focus();
  }

  function closeDialog() {
    if (state.dialogPending) return;
    state.dialog = null;
    if (els.confirmDialog.open && typeof els.confirmDialog.close === 'function') {
      els.confirmDialog.close();
    } else {
      els.confirmDialog.removeAttribute('open');
    }
  }

  async function onDialogOk() {
    const config = state.dialog;
    if (!config || !config.onOk || state.dialogPending) return;
    state.dialogPending = true;
    els.confirmError.hidden = true;
    els.confirmOkBtn.disabled = true;
    els.confirmCancelBtn.disabled = true;
    els.confirmCloseBtn.disabled = true;
    const idleLabel = config.okLabel || '确认';
    els.confirmOkBtn.textContent = config.busyLabel || '处理中…';
    let outcome = { ok: false, message: '操作失败，请稍后再试' };
    try {
      outcome = await config.onOk();
    } catch {
      outcome = { ok: false, message: '网络不太稳，请稍后再试' };
    }
    state.dialogPending = false;
    els.confirmCancelBtn.disabled = false;
    els.confirmCloseBtn.disabled = false;
    if (state.dialog !== config) return;
    if (outcome && outcome.ok) {
      state.dialog = null;
      if (els.confirmDialog.open && typeof els.confirmDialog.close === 'function') els.confirmDialog.close();
      else els.confirmDialog.removeAttribute('open');
      return;
    }
    els.confirmOkBtn.disabled = false;
    els.confirmOkBtn.textContent = idleLabel;
    els.confirmError.textContent = (outcome && outcome.message) || '操作失败，请稍后再试';
    els.confirmError.hidden = false;
  }

  // ---------- 渲染总入口 ----------
  function renderAll(summary) {
    renderBalance(summary);
    renderTasks(summary);
    renderShop(summary);
    renderBackpack(summary);
  }

  // ---------- 刷新 / 轮询 ----------
  async function refreshSummary({ silent = false, force = false } = {}) {
    if (state.refreshing) return;
    state.refreshing = true;
    try {
      const result = await api('/api/rewards/summary');
      if (result.status === 401) {
        handleSignedOut();
        return;
      }
      if (!result.ok) {
        if (!silent) showToast(result.data.error || '刷新失败，请稍后再试');
        return;
      }
      const signature = signatureOf(result.data);
      if (force || signature !== state.signature) {
        applySummary(result.data);
        await loadLedger(true);
      } else {
        state.summary = result.data;
      }
    } finally {
      state.refreshing = false;
    }
  }

  function startPolling() {
    stopPolling();
    state.pollTimer = setInterval(() => {
      if (document.hidden) return;
      if (state.busy.size > 0 || state.dialog || state.dialogPending || state.refreshing) return;
      refreshSummary({ silent: true });
    }, POLL_MS);
  }

  function stopPolling() {
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
  }

  async function onRefreshClick() {
    if (els.refreshBtn.disabled) return;
    els.refreshBtn.disabled = true;
    try {
      await refreshSummary({ force: true });
      if (state.summary) {
        await loadLedger(true);
        showToast('已经刷新到最新余额');
      }
    } finally {
      els.refreshBtn.disabled = false;
    }
  }

  // ---------- 启动 ----------
  async function boot() {
    setTodayLine();
    showGate('loading');
    stopPolling();

    const meResult = await api('/api/auth/me');
    if (meResult.ok && meResult.data && meResult.data.authenticated) {
      state.me = meResult.data;
      els.userChip.hidden = false;
      els.loginLink.hidden = true;
      renderAccount();
    } else {
      state.me = null;
      els.userChip.hidden = true;
      els.loginLink.hidden = false;
    }

    const result = await api('/api/rewards/summary');
    if (result.status === 401) {
      handleSignedOut();
      return;
    }
    if (!result.ok) {
      els.errorText.textContent = result.data.error || '可能是网络不太稳。';
      showGate('error');
      return;
    }
    state.lastCoins = null;
    applySummary(result.data);
    showGate('app');
    await loadLedger(true);
    startPolling();
  }

  // ---------- 事件绑定 ----------
  els.retryBtn.addEventListener('click', () => {
    boot();
  });
  els.refreshBtn.addEventListener('click', onRefreshClick);
  els.ledgerMoreBtn.addEventListener('click', () => {
    if (state.ledgerLoading) return;
    loadLedger(false);
  });
  els.ledgerRetryBtn.addEventListener('click', () => {
    loadLedger(true);
  });
  els.confirmOkBtn.addEventListener('click', onDialogOk);
  els.confirmCancelBtn.addEventListener('click', closeDialog);
  els.confirmCloseBtn.addEventListener('click', closeDialog);
  els.confirmDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeDialog();
  });
  els.confirmDialog.addEventListener('click', (event) => {
    if (event.target === els.confirmDialog) closeDialog();
  });
  els.confirmDialog.addEventListener('close', () => {
    if (!state.dialogPending) state.dialog = null;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (state.summary && !state.dialog && !state.dialogPending) refreshSummary({ silent: true });
  });
  window.addEventListener('pagehide', stopPolling);

  boot();
})();
