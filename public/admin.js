// G5-3 聊天室 · 管理后台
const $ = (id) => document.getElementById(id);

const els = {
  loginView: $('loginView'),
  loginForm: $('loginForm'),
  nameInput: $('nameInput'),
  passwordInput: $('passwordInput'),
  loginError: $('loginError'),
  loginBtn: $('loginBtn'),
  fileWarning: $('fileWarning'),
  backLink: $('backLink'),
  dashboard: $('dashboard'),
  logoutBtn: $('logoutBtn'),
  refreshBtn: $('refreshBtn'),
  openUserModeBtn: $('openUserModeBtn'),
  reloadVipBtn: $('reloadVipBtn'),
  vipApplicationsList: $('vipApplicationsList'),
  resetUserForm: $('resetUserForm'),
  resetUserName: $('resetUserName'),
  resetUserPassword: $('resetUserPassword'),
  resetUserSubmit: $('resetUserSubmit'),
  walletUserForm: $('walletUserForm'),
  walletUserName: $('walletUserName'),
  walletCoins: $('walletCoins'),
  walletTier: $('walletTier'),
  walletSaveBtn: $('walletSaveBtn'),
  todoUserName: $('todoUserName'),
  todoAdminSummary: $('todoAdminSummary'),
  todoAdminList: $('todoAdminList'),
  reloadOnlineBtn: $('reloadOnlineBtn'),
  updatedAt: $('updatedAt'),
  statOnline: $('statOnline'),
  statMessages: $('statMessages'),
  statMuted: $('statMuted'),
  statBanned: $('statBanned'),
  signupPolicyBadge: $('signupPolicyBadge'),
  signupPolicyForm: $('signupPolicyForm'),
  signupCodeRow: $('signupCodeRow'),
  signupCodeInput: $('signupCodeInput'),
  generateSignupCodeBtn: $('generateSignupCodeBtn'),
  signupPolicyNote: $('signupPolicyNote'),
  signupPolicySaveBtn: $('signupPolicySaveBtn'),
  signupApplicationsList: $('signupApplicationsList'),
  signupPendingCount: $('signupPendingCount'),
  onlineBody: $('onlineBody'),
  mutedList: $('mutedList'),
  bannedList: $('bannedList'),
  adminMessages: $('adminMessages'),
  searchInput: $('searchInput'),
  clearBtn: $('clearBtn'),
  pinnedNoticeForm: $('pinnedNoticeForm'),
  pinnedNoticeInput: $('pinnedNoticeInput'),
  pinnedNoticeState: $('pinnedNoticeState'),
  clearPinnedNoticeBtn: $('clearPinnedNoticeBtn'),
  recycleList: $('recycleList'),
  clearRecycleBtn: $('clearRecycleBtn'),
  auditList: $('auditList'),
  reloadAuditBtn: $('reloadAuditBtn'),
  backupMeta: $('backupMeta'),
  downloadBackupBtn: $('downloadBackupBtn'),
  restoreFileInput: $('restoreFileInput'),
  restoreConfirmInput: $('restoreConfirmInput'),
  restoreBackupBtn: $('restoreBackupBtn'),
  adminRolesList: $('adminRolesList'),
  adminSessionsList: $('adminSessionsList'),
  reloadSessionsBtn: $('reloadSessionsBtn'),
  toast: $('toast'),
};

let state = null;
let pollTimer = null;
let toastTimer = null;
let loading = false;
let lastStateJson = '';
const userOptionKeys = { reset: null, wallet: null, todo: null };
let walletFormDirty = false;
let walletFormSyncedName = '';
let signupPolicyDirty = false;

const CONFIRM_TEXTS = {
  approveSignup: (name) => `确定通过「${name}」的注册申请吗？通过后 TA 就能用自己设置的密码登录了。`,
  rejectSignup: (name) => `确定拒绝「${name}」的注册申请吗？TA 填的密码会被丢弃，需要重新申请。`,
  approveVip: (name) => `确定批准「${name}」的 VIP 申请并扣除解锁费用吗？`,
  rejectVip: (name) => `确定拒绝「${name}」的 VIP 申请吗？不会扣币。`,
  mute: (name) => `确定要禁言「${name}」吗？禁言后 TA 将不能发言。`,
  unmute: (name) => `确定要解除「${name}」的禁言吗？`,
  kick: (name) => `确定把「${name}」请出聊天室吗？TA 需要等 1 分钟并刷新页面才能再进来。`,
  ban: (name) => `确定要封禁「${name}」吗？封禁后 TA 将无法再进入聊天室，可在封禁名单里解除。`,
  unban: (name) => `确定要解除对「${name}」的封禁吗？`,
  deleteMessage: (name) => `确定删除「${name}」的这条消息吗？所有同学那里都会同步删除。`,
  clearMessages: () => '确定要清空全部聊天记录吗？消息会移入回收站，可以之后恢复。',
  restoreMessage: () => '确定把这条消息恢复到聊天室吗？所有在线同学会重新看到它。',
  deleteRecycle: () => '确定彻底删除这条消息吗？删除后无法找回。',
  clearRecycle: () => '确定清空回收站吗？里面的消息将被彻底删除，无法找回。',
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function toast(message) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 2800);
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function formatTime(timestamp) {
  const d = new Date(timestamp);
  const now = new Date();
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const day = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const today = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  if (day === today) return `今天 ${hm}`;
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
}

function formatClock(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

async function api(path, { method = 'GET', body } = {}) {
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `请求失败（${response.status}）`);
    error.status = response.status;
    throw error;
  }
  return data;
}

function showLogin() {
  state = null;
  lastStateJson = '';
  userOptionKeys.reset = null;
  userOptionKeys.wallet = null;
  userOptionKeys.todo = null;
  walletFormDirty = false;
  walletFormSyncedName = '';
  signupPolicyDirty = false;
  els.dashboard.hidden = true;
  els.loginView.hidden = false;
  els.logoutBtn.hidden = true;
  els.openUserModeBtn.hidden = true;
  els.passwordInput.value = '';
  els.loginError.hidden = true;
  stopPolling();
  setTimeout(() => els.passwordInput.focus(), 60);
}

function showDashboard() {
  els.loginView.hidden = true;
  els.dashboard.hidden = false;
  els.logoutBtn.hidden = false;
  els.openUserModeBtn.hidden = false;
  startPolling();
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(() => {
    if (document.hidden || els.dashboard.hidden) return;
    loadState();
  }, 3000);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

async function loadState(showError = false) {
  if (loading) return;
  loading = true;
  try {
    const data = await api('/api/admin/state');
    // now 每次请求都会变，只比较真正的业务状态，避免无意义的整页重绘
    const { now: _now, ...comparable } = data;
    const nextJson = JSON.stringify(comparable);
    if (nextJson === lastStateJson && !els.dashboard.hidden) {
      els.updatedAt.textContent = `更新于 ${formatClock(new Date())}`;
      return;
    }
    lastStateJson = nextJson;
    state = data;
    if (els.dashboard.hidden) showDashboard();
    render();
  } catch (error) {
    if (error.status === 401) showLogin();
    else if (els.dashboard.hidden) {
      // 打不开接口时不要停在空白页：回到登录框并说明原因
      showLogin();
      els.loginError.textContent = error.status
        ? `${error.message}。请确认是通过聊天室服务器的地址打开后台。`
        : '无法连接服务器。请先启动聊天室服务器，再通过服务器地址打开 /admin。';
      els.loginError.hidden = false;
    } else if (showError) {
      toast(error.message || '刷新失败');
    }
  } finally {
    loading = false;
  }
}

function render() {
  if (!state) return;
  const saved = captureUiState();
  els.updatedAt.textContent = `更新于 ${formatClock(new Date())}`;
  els.statOnline.textContent = state.online.length;
  els.statMessages.textContent = state.messageCount ?? state.messages.length;
  els.statMuted.textContent = state.muted.length;
  els.statBanned.textContent = state.banned.length;
  renderOnline();
  renderMuted();
  renderBanned();
  renderMessages();
  renderSignupPolicy();
  renderSignupApplications();
  renderVipApplications();
  renderResetUsers();
  renderWalletUsers();
  renderTodoUsers();
  renderPinnedNotice();
  renderRecycle();
  renderAudit();
  renderBackupMeta();
  renderAdminRoles();
  renderAdminSessions();
  restoreUiState(saved);
}

function captureUiState() {
  const active = document.activeElement;
  const focus = active && active.dataset && active.dataset.action
    ? {
        action: active.dataset.action,
        id: active.dataset.id || '',
        uid: active.dataset.uid || '',
        name: active.dataset.name || '',
      }
    : null;
  const scroll = new Map();
  [els.adminMessages, els.vipApplicationsList, els.signupApplicationsList, els.mutedList, els.bannedList, els.todoAdminList]
    .forEach((node) => {
      if (node) scroll.set(node, node.scrollTop);
    });
  return { focus, scroll };
}

function restoreUiState(saved) {
  if (!saved) return;
  for (const [node, top] of saved.scroll) node.scrollTop = top;
  const focus = saved.focus;
  if (!focus) return;
  const target = [...document.querySelectorAll('button[data-action]')].find((button) => (
    button.dataset.action === focus.action
    && (button.dataset.id || '') === focus.id
    && (button.dataset.uid || '') === focus.uid
    && (button.dataset.name || '') === focus.name
  ));
  if (target) target.focus({ preventScroll: true });
}

function renderResetUsers() {
  if (!els.resetUserName) return;
  syncUserOptions(els.resetUserName, state.users || [], 'reset');
}

// 用户列表没变化时不重建下拉框，避免每 3 秒轮询时把正在选择的下拉菜单关掉
function syncUserOptions(select, users, keyName) {
  if (!select) return false;
  const key = users.map((user) => user.name).join('\u001f');
  if (userOptionKeys[keyName] === key) return false;
  userOptionKeys[keyName] = key;
  const previous = select.value;
  select.innerHTML = '';
  for (const user of users) {
    const option = el('option', '', user.name);
    option.value = user.name;
    select.appendChild(option);
  }
  if (users.some((user) => user.name === previous)) select.value = previous;
  return true;
}

function findAdminUser(name) {
  return (state.users || []).find((user) => user.name === name) || null;
}

function renderWalletUsers() {
  if (!els.walletUserName || !els.walletCoins || !els.walletTier) return;
  const users = state.users || [];
  const previousSelection = els.walletUserName.value;
  if (syncUserOptions(els.walletUserName, users, 'wallet')) {
    // 用户列表因新注册而变化时，只要当前选中的同学还在，就保留尚未保存的草稿
    if (!users.some((user) => user.name === previousSelection)) walletFormDirty = false;
  }
  if (users.length && !els.walletUserName.value) els.walletUserName.value = users[0].name;
  if (!users.length) els.walletUserName.value = '';
  syncWalletForm();
}

function syncWalletForm(force = false) {
  if (!els.walletUserName || !els.walletCoins || !els.walletTier) return;
  const name = els.walletUserName.value;
  // 管理员正在改数字时，定时刷新不要把还没保存的输入覆盖掉
  if (!force && walletFormDirty && name === walletFormSyncedName) return;
  const user = findAdminUser(name);
  if (!user) {
    els.walletCoins.value = '0';
    els.walletTier.value = 'none';
    walletFormSyncedName = '';
    walletFormDirty = false;
    return;
  }
  els.walletCoins.value = String(user.coins || 0);
  els.walletTier.value = user.tier || 'none';
  walletFormSyncedName = name;
  walletFormDirty = false;
}

function formatTodoDate(value) {
  if (!value) return '没定日期';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[1]}年${Number(match[2])}月${Number(match[3])}日` : value;
}

function renderTodoUsers() {
  if (!els.todoUserName) return;
  const users = state.users || [];
  syncUserOptions(els.todoUserName, users, 'todo');
  if (users.length && !els.todoUserName.value) els.todoUserName.value = users[0].name;
  if (!users.length) els.todoUserName.value = '';
  renderTodoUser();
}

function renderTodoUser() {
  if (!els.todoUserName || !els.todoAdminList || !els.todoAdminSummary) return;
  const user = findAdminUser(els.todoUserName.value);
  els.todoAdminList.innerHTML = '';
  if (!user) {
    els.todoAdminSummary.textContent = '还没有已注册用户';
    return;
  }
  const todos = Array.isArray(user.todos) ? user.todos : [];
  const openCount = todos.filter((todo) => !todo.completed).length;
  const doneCount = todos.length - openCount;
  els.todoAdminSummary.textContent = `${user.name} · 未完成 ${openCount} 条 · 已完成 ${doneCount} 条`;
  if (!todos.length) {
    els.todoAdminList.appendChild(el('li', 'todo-admin-empty', '这个同学还没有待办'));
    return;
  }
  for (const todo of todos) {
    const li = el('li', `todo-admin-item ${todo.completed ? 'done' : ''}`);
    const copy = el('div', 'todo-admin-copy');
    copy.append(
      el('strong', 'todo-admin-title', todo.title),
      el('span', 'todo-admin-detail', `${formatTodoDate(todo.dueDate)} · ${todo.priority === 'high' ? '要紧' : todo.priority === 'low' ? '不急' : '一般'} · ${todo.completed ? '已完成' : '未完成'}`),
    );
    if (todo.notes) copy.appendChild(el('span', 'todo-admin-notes', todo.notes));
    li.appendChild(copy);
    els.todoAdminList.appendChild(li);
  }
}

function signupModeLabel(mode) {
  return mode === 'approval' ? '需要管理员审批' : mode === 'code' ? '需要注册口令' : '开放注册';
}

function selectedSignupMode() {
  const checked = document.querySelector('input[name="signupMode"]:checked');
  return checked ? checked.value : 'open';
}

function updateSignupPolicyUI() {
  if (!els.signupPolicyBadge) return;
  const mode = selectedSignupMode();
  els.signupPolicyBadge.textContent = signupModeLabel(mode);
  if (els.signupCodeRow) els.signupCodeRow.hidden = mode !== 'code';
  if (els.signupPolicyNote) {
    els.signupPolicyNote.textContent =
      mode === 'open'
        ? '现在：名单里的人只要知道英文名就能直接注册。想防止别人拿没注册的名字来注册，请选「需要管理员审批」或「需要注册口令」。'
        : mode === 'code'
          ? '现在：注册时必须填对注册口令，不知道口令的人不能注册。口令可以自己改，也可以点「随机生成」。'
          : '现在：新注册的同学会出现在下面的「注册申请审核」里，管理员点通过后才能登录。推荐用这个。';
  }
}

function renderSignupPolicy() {
  if (!els.signupPolicyForm) return;
  const policy = (state && state.signupPolicy) || { mode: 'open', code: '' };
  if (!signupPolicyDirty) {
    document.querySelectorAll('input[name="signupMode"]').forEach((radio) => {
      radio.checked = radio.value === policy.mode;
    });
    if (els.signupCodeInput) els.signupCodeInput.value = policy.code || '';
  }
  updateSignupPolicyUI();
}

function renderSignupApplications() {
  if (!els.signupApplicationsList) return;
  const applications = state.signupApplications || [];
  if (els.signupPendingCount) els.signupPendingCount.textContent = `${applications.length} 个待审核`;
  els.signupApplicationsList.innerHTML = '';
  if (!applications.length) {
    els.signupApplicationsList.appendChild(el('li', 'vip-admin-empty', '目前没有等待审核的注册申请'));
    return;
  }
  for (const application of applications) {
    const li = el('li', 'vip-admin-item');
    const copy = el('div', 'vip-admin-copy');
    copy.append(
      el('strong', 'vip-admin-name', application.name),
      el('span', 'vip-admin-detail', '申请注册账号'),
      el('span', 'muted-text', `申请于 ${formatTime(application.createdAt)}${application.ip ? ` · 来自 ${application.ip}` : ''}`),
    );
    const actions = el('div', 'row-actions');
    const approve = el('button', 'mini-btn', '通过');
    approve.type = 'button';
    approve.dataset.action = 'approveSignup';
    approve.dataset.id = application.id;
    approve.dataset.name = application.name;
    approve.setAttribute('aria-label', `通过 ${application.name} 的注册申请`);
    const reject = el('button', 'mini-btn danger', '拒绝');
    reject.type = 'button';
    reject.dataset.action = 'rejectSignup';
    reject.dataset.id = application.id;
    reject.dataset.name = application.name;
    reject.setAttribute('aria-label', `拒绝 ${application.name} 的注册申请`);
    actions.append(approve, reject);
    li.append(copy, actions);
    els.signupApplicationsList.appendChild(li);
  }
}

async function saveSignupPolicy(event) {
  event.preventDefault();
  if (!els.signupPolicyForm || !els.signupPolicySaveBtn) return;
  const mode = selectedSignupMode();
  const code = els.signupCodeInput.value.trim();
  if (mode === 'code' && code.length < 3) {
    toast('注册口令至少需要 3 个字');
    els.signupCodeInput.focus();
    return;
  }
  const labels = { open: '开放注册', code: '需要注册口令', approval: '需要管理员审批' };
  if (!window.confirm(`确定把注册方式改为「${labels[mode]}」吗？保存后立即生效。`)) return;
  els.signupPolicySaveBtn.disabled = true;
  try {
    const data = await api('/api/admin/action', {
      method: 'POST',
      body: { action: 'setSignupPolicy', mode, code },
    });
    signupPolicyDirty = false;
    if (data.state) {
      state = data.state;
      render();
    }
    toast('注册设置已保存');
  } catch (error) {
    if (error.status === 401) {
      showLogin();
      toast('登录已过期，请重新登录');
    } else {
      toast(error.message || '保存注册设置失败');
    }
  } finally {
    els.signupPolicySaveBtn.disabled = false;
  }
}

function generateSignupCode() {
  if (!els.signupCodeInput) return;
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const values = new Uint32Array(8);
  crypto.getRandomValues(values);
  let code = '';
  for (let i = 0; i < values.length; i += 1) code += chars[values[i] % chars.length];
  els.signupCodeInput.value = code;
  signupPolicyDirty = true;
  updateSignupPolicyUI();
}

function renderVipApplications() {
  els.vipApplicationsList.innerHTML = '';
  const applications = state.vipApplications || [];
  if (!applications.length) {
    const li = el('li', 'vip-admin-empty', '目前没有待审核的 VIP 申请');
    els.vipApplicationsList.appendChild(li);
    return;
  }
  for (const application of applications) {
    const li = el('li', 'vip-admin-item');
    const copy = el('div', 'vip-admin-copy');
    copy.append(
      el('strong', 'vip-admin-name', application.name),
      el('span', 'vip-admin-detail', `${application.tierName} · 提交 ${application.cost} 五三币`),
      el('span', 'muted-text', `申请于 ${formatTime(application.createdAt)}`),
    );
    const actions = el('div', 'row-actions');
    const approve = el('button', 'mini-btn', '批准');
    approve.type = 'button';
    approve.dataset.action = 'approveVip';
    approve.dataset.id = application.id;
    approve.dataset.name = application.name;
    approve.setAttribute('aria-label', `批准 ${application.name} 的 ${application.tierName} 申请`);
    const reject = el('button', 'mini-btn danger', '拒绝');
    reject.type = 'button';
    reject.dataset.action = 'rejectVip';
    reject.dataset.id = application.id;
    reject.dataset.name = application.name;
    reject.setAttribute('aria-label', `拒绝 ${application.name} 的 ${application.tierName} 申请`);
    actions.append(approve, reject);
    li.append(copy, actions);
    els.vipApplicationsList.appendChild(li);
  }
}

function renderOnline() {
  els.onlineBody.innerHTML = '';
  if (!state.online.length) {
    const tr = el('tr', 'empty-row');
    const td = el('td', '', '现在没有人在线');
    td.colSpan = 4;
    tr.appendChild(td);
    els.onlineBody.appendChild(tr);
    return;
  }

  for (const user of state.online) {
    const tr = el('tr');

    const nameTd = el('td');
    const nameWrap = el('div', 'user-cell');
    const avatar = el('span', 'mini-avatar', [...String(user.name || '?')][0] || '?');
    nameWrap.append(avatar, el('span', 'user-name', user.name));
    if (user.connections > 1) nameWrap.appendChild(el('span', 'tiny-tag', `${user.connections} 个页面`));
    nameTd.appendChild(nameWrap);

    const timeTd = el('td', 'muted-text', formatTime(user.joinedAt));

    const statusTd = el('td');
    statusTd.appendChild(el('span', `badge ${user.muted ? 'badge-warn' : 'badge-ok'}`, user.muted ? '已禁言' : '正常'));

    const actionsTd = el('td');
    const actions = el('div', 'row-actions');

    const muteBtn = el('button', `mini-btn ${user.muted ? '' : 'warn'}`, user.muted ? '解除禁言' : '禁言');
    muteBtn.type = 'button';
    muteBtn.dataset.action = user.muted ? 'unmute' : 'mute';
    muteBtn.dataset.uid = user.uid;
    muteBtn.dataset.name = user.name;
    muteBtn.setAttribute('aria-label', `${user.muted ? '解除' : '禁言'} ${user.name}`);

    const kickBtn = el('button', 'mini-btn', '请出');
    kickBtn.type = 'button';
    kickBtn.dataset.action = 'kick';
    kickBtn.dataset.uid = user.uid;
    kickBtn.dataset.name = user.name;
    kickBtn.setAttribute('aria-label', `请出 ${user.name}`);

    const banBtn = el('button', 'mini-btn danger', '封禁');
    banBtn.type = 'button';
    banBtn.dataset.action = 'ban';
    banBtn.dataset.uid = user.uid;
    banBtn.dataset.name = user.name;
    banBtn.setAttribute('aria-label', `封禁 ${user.name}`);

    actions.append(muteBtn, kickBtn, banBtn);
    actionsTd.appendChild(actions);
    tr.append(nameTd, timeTd, statusTd, actionsTd);
    els.onlineBody.appendChild(tr);
  }
}

function renderNameList(listEl, items, emptyText, action, buttonText, sinceLabel) {
  listEl.innerHTML = '';
  if (!items.length) {
    listEl.appendChild(el('li', 'name-empty', emptyText));
    return;
  }
  for (const item of items) {
    const li = el('li', 'name-item');
    const info = el('div', 'name-info');
    info.append(el('span', 'name-text', item.name), el('span', 'name-sub', `${sinceLabel} ${formatTime(item.since)}`));
    const btn = el('button', 'mini-btn', buttonText);
    btn.type = 'button';
    btn.dataset.action = action;
    btn.dataset.uid = item.uid;
    btn.dataset.name = item.name;
    btn.setAttribute('aria-label', `${buttonText} ${item.name}`);
    li.append(info, btn);
    listEl.appendChild(li);
  }
}

function renderMuted() {
  renderNameList(els.mutedList, state.muted, '目前没有人被禁言', 'unmute', '解除禁言', '禁言于');
}

function renderBanned() {
  renderNameList(els.bannedList, state.banned, '目前没有人被封禁', 'unban', '解除封禁', '封禁于');
}

function renderMessages() {
  const keyword = els.searchInput.value.trim().toLowerCase();
  const list = [...state.messages]
    .reverse()
    .filter((msg) => {
      if (!keyword) return true;
      return String(msg.name).toLowerCase().includes(keyword) || String(msg.text).toLowerCase().includes(keyword);
    });

  els.adminMessages.innerHTML = '';
  if (!list.length) {
    els.adminMessages.appendChild(
      el('li', 'empty-note', keyword ? '没有找到匹配的消息' : '还没有任何消息'),
    );
    return;
  }

  for (const msg of list) {
    const li = el('li', 'admin-message');
    const head = el('div', 'admin-msg-head');
    head.append(el('span', 'admin-msg-name', msg.name), el('span', 'admin-msg-time', formatTime(msg.time)));
    const text = el('div', 'admin-msg-text', msg.text);
    const del = el('button', 'mini-btn danger', '删除');
    del.type = 'button';
    del.dataset.action = 'deleteMessage';
    del.dataset.id = msg.id;
    del.dataset.name = msg.name;
    del.setAttribute('aria-label', `删除 ${msg.name} 的消息`);
    li.append(head, text, del);
    els.adminMessages.appendChild(li);
  }
}

const ROLE_PERM_LABELS = {
  moderation: '内容管理（禁言/删消息/回收站/公告）',
  accounts: '账号管理（注册审批/重置密码）',
  wallet: '五三币与 VIP',
  system: '系统（备份恢复/角色/部署）',
};

function adminHasPerm(perm) {
  const me = state && state.me;
  if (!me) return false;
  if (me.super) return true;
  return Array.isArray(me.permissions) && me.permissions.includes(perm);
}

function renderPinnedNotice() {
  if (!els.pinnedNoticeInput) return;
  const pinned = state.pinnedNotice || { text: '', by: '', at: 0 };
  if (document.activeElement !== els.pinnedNoticeInput) els.pinnedNoticeInput.value = pinned.text || '';
  els.pinnedNoticeState.textContent = pinned.text ? `已置顶 · ${pinned.by || '管理员'}` : '未设置';
}

function renderRecycle() {
  if (!els.recycleList) return;
  const list = Array.isArray(state.recycle) ? state.recycle : [];
  els.recycleList.replaceChildren();
  if (!list.length) {
    els.recycleList.append(el('li', 'empty-note', '回收站是空的。'));
    return;
  }
  const canMod = adminHasPerm('moderation');
  for (const item of list) {
    const li = el('li', 'recycle-item');
    const head = el('div', 'msg-admin-head');
    head.append(el('strong', '', item.name || '未知'), el('span', '', `${formatTime(item.deletedAt)} 删除 · ${item.deletedBy || '管理员'} · ${item.reason || ''}`));
    const text = el('div', 'msg-admin-text', item.text || '');
    li.append(head, text);
    if (canMod) {
      const actions = el('div', 'msg-admin-actions');
      const restore = el('button', 'mini-btn', '恢复');
      restore.type = 'button';
      restore.dataset.action = 'restoreMessage';
      restore.dataset.id = item.id;
      const forever = el('button', 'ghost-btn danger', '彻底删除');
      forever.type = 'button';
      forever.dataset.action = 'deleteRecycle';
      forever.dataset.id = item.id;
      actions.append(restore, forever);
      li.append(actions);
    }
    els.recycleList.append(li);
  }
}

function renderAudit() {
  if (!els.auditList) return;
  const list = Array.isArray(state.audit) ? state.audit : [];
  els.auditList.replaceChildren();
  if (!list.length) {
    els.auditList.append(el('li', 'empty-note', '还没有操作记录。'));
    return;
  }
  for (const item of list.slice(0, 100)) {
    const li = el('li', 'audit-item');
    li.append(
      el('span', 'audit-time', formatTime(item.time)),
      el('strong', '', item.actor || '系统'),
      el('span', 'audit-action', item.action || ''),
      el('span', 'audit-detail', item.detail || ''),
    );
    els.auditList.append(li);
  }
}

function renderBackupMeta() {
  if (!els.backupMeta) return;
  const s = state.storage || {};
  const mb = (n) => `${(Number(n || 0) / 1048576).toFixed(1)} MB`;
  const parts = [`数据目录占用 ${mb(s.dirBytes)}`];
  if (s.totalBytes) parts.push(`卷剩余 ${mb(s.freeBytes)} / 共 ${mb(s.totalBytes)}（已用 ${s.usedPct || 0}%）`);
  parts.push(s.lastBackupAt ? `上次导出 ${formatTime(s.lastBackupAt)}` : '还没有导出过备份');
  if (s.lastRestoreAt) parts.push(`上次恢复 ${formatTime(s.lastRestoreAt)}`);
  if (s.warning) parts.push('⚠️ 存储空间偏紧，请尽快备份或清理');
  els.backupMeta.textContent = parts.join(' · ');
}

function renderAdminRoles() {
  if (!els.adminRolesList) return;
  const roles = state.adminRoles || {};
  const canEdit = adminHasPerm('system');
  els.adminRolesList.replaceChildren();
  for (const [key, info] of Object.entries(roles)) {
    const row = el('div', 'role-row');
    row.append(el('strong', 'role-name', info.name || key));
    const perms = Array.isArray(info.permissions) ? info.permissions : [];
    const checks = el('div', 'role-checks');
    for (const [perm, label] of Object.entries(ROLE_PERM_LABELS)) {
      const lab = el('label', 'role-check');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = perms.includes('all') || perms.includes(perm);
      input.disabled = !canEdit;
      input.dataset.perm = perm;
      lab.append(input, document.createTextNode(label));
      checks.append(lab);
    }
    const save = el('button', 'mini-btn', '保存权限');
    save.type = 'button';
    save.disabled = !canEdit;
    save.addEventListener('click', async () => {
      const selected = [...checks.querySelectorAll('input:checked')].map((input) => input.dataset.perm);
      try {
        const data = await api('/api/admin/action', { method: 'POST', body: { action: 'setAdminRoles', name: info.name || key, permissions: selected } });
        if (data.state) { state = data.state; render(); }
        toast('权限已保存');
      } catch (error) {
        toast(error.message || '保存权限失败');
      }
    });
    row.append(checks, save);
    els.adminRolesList.append(row);
  }
}

function renderAdminSessions() {
  if (!els.adminSessionsList) return;
  const list = Array.isArray(state.adminSessions) ? state.adminSessions : [];
  els.adminSessionsList.replaceChildren();
  if (!list.length) {
    els.adminSessionsList.append(el('li', 'empty-note', '没有管理员登录会话。'));
    return;
  }
  for (const item of list) {
    const li = el('li', 'audit-item');
    const who = item.super ? '管理员总密码' : (item.actor || '管理员');
    li.append(
      el('strong', '', `${who}${item.current ? '（当前设备）' : ''}`),
      el('span', 'audit-detail', `登录 ${formatTime(item.createdAt)} · 到期 ${formatTime(item.expiresAt)} · ${item.ip || ''}`),
    );
    if (!item.current && adminHasPerm('system')) {
      const btn = el('button', 'ghost-btn danger', '下线');
      btn.type = 'button';
      btn.addEventListener('click', async () => {
        if (!window.confirm('下线这个管理员登录会话？')) return;
        try {
          const data = await api('/api/admin/action', { method: 'POST', body: { action: 'revokeAdminSession', token: item.token } });
          if (data.state) { state = data.state; render(); }
          toast('已下线');
        } catch (error) {
          toast(error.message || '下线失败');
        }
      });
      li.append(btn);
    }
    els.adminSessionsList.append(li);
  }
}

async function doAction(action, options = {}) {
  const { uid = '', id = '', name = '' } = options;
  const confirmFn = CONFIRM_TEXTS[action];
  const promptText = confirmFn ? confirmFn(name) : '确定执行这个操作吗？';
  if (!window.confirm(promptText)) return;

  try {
    const data = await api('/api/admin/action', {
      method: 'POST',
      body: { action, uid, id },
    });
    if (data.state) {
      state = data.state;
      render();
    } else {
      await loadState();
    }
    toast('操作成功');
  } catch (error) {
    if (error.status === 401) {
      showLogin();
      toast('登录已过期，请重新登录');
    } else {
      toast(error.message || '操作失败');
      loadState();
    }
  }
}

function handleDelegatedClick(event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  doAction(button.dataset.action, {
    uid: button.dataset.uid || '',
    id: button.dataset.id || '',
    name: button.dataset.name || '这位同学',
  });
}

async function savePinnedNotice(text) {
  try {
    const data = await api('/api/admin/action', { method: 'POST', body: { action: 'setPinnedNotice', notice: text } });
    if (data.state) { state = data.state; render(); }
    toast(text ? '置顶公告已保存' : '已取消置顶公告');
  } catch (error) {
    toast(error.message || '保存公告失败');
  }
}

async function downloadBackup() {
  try {
    const response = await fetch('/api/admin/backup', { credentials: 'same-origin', cache: 'no-store' });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || `导出失败（${response.status}）`);
    }
    const blob = await response.blob();
    const disposition = response.headers.get('content-disposition') || '';
    const match = /filename="?([^";]+)"?/.exec(disposition);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = match ? match[1] : 'g53-backup.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    toast('备份已开始下载，请妥善保管备份文件');
    loadState(true);
  } catch (error) {
    toast(error.message || '导出备份失败');
  }
}

async function restoreBackup() {
  const file = els.restoreFileInput?.files && els.restoreFileInput.files[0];
  if (!file) {
    toast('请先选择一个备份文件（g53-backup-*.json）');
    return;
  }
  const confirmText = (els.restoreConfirmInput?.value || '').trim();
  if (confirmText !== 'RESTORE') {
    toast('请在确认框里输入大写 RESTORE');
    return;
  }
  if (file.size > 60 * 1024 * 1024) {
    toast('备份文件太大了（超过 60 MB）');
    return;
  }
  if (!window.confirm('恢复备份会覆盖当前全部数据（账号、消息、待办、小 AI 配置等），确定继续吗？')) return;
  try {
    const text = await file.text();
    let backup;
    try {
      backup = JSON.parse(text);
    } catch {
      toast('这个文件不是有效的备份 JSON');
      return;
    }
    const data = await api('/api/admin/restore', { method: 'POST', body: { backup, confirm: confirmText } });
    if (data.state) { state = data.state; render(); }
    els.restoreConfirmInput.value = '';
    els.restoreFileInput.value = '';
    toast('备份已恢复');
    loadState(true);
  } catch (error) {
    toast(error.message || '恢复备份失败');
  }
}

function bindEvents() {
  els.loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = els.nameInput.value.replace(/\s+/g, ' ').trim();
    const password = els.passwordInput.value;
    if (!password) {
      els.loginError.textContent = '请输入管理员密码';
      els.loginError.hidden = false;
      return;
    }
    els.loginBtn.disabled = true;
    els.loginError.hidden = true;
    try {
      await api('/api/admin/login', { method: 'POST', body: { name, password } });
      els.passwordInput.value = '';
      await loadState(true);
    } catch (error) {
      els.loginError.textContent = error.status
        ? error.message || '登录失败'
        : '无法连接服务器，请确认服务器已启动，并通过正确的后台地址打开本页。';
      els.loginError.hidden = false;
    } finally {
      els.loginBtn.disabled = false;
    }
  });

  els.logoutBtn.addEventListener('click', async () => {
    try {
      await api('/api/admin/logout', { method: 'POST' });
    } catch (error) {
      toast('退出登录失败，请检查网络后再试');
      return;
    }
    showLogin();
    toast('已退出登录');
  });

  els.refreshBtn.addEventListener('click', () => loadState(true));
  els.openUserModeBtn.addEventListener('click', () => {
    window.location.href = '/';
  });
  els.reloadVipBtn.addEventListener('click', () => loadState(true));
  els.reloadOnlineBtn.addEventListener('click', () => loadState(true));
  els.signupPolicyForm?.addEventListener('submit', saveSignupPolicy);
  els.signupPolicyForm?.addEventListener('change', (event) => {
    if (event.target && event.target.matches && event.target.matches('input[name="signupMode"]')) {
      signupPolicyDirty = true;
      updateSignupPolicyUI();
    }
  });
  els.signupCodeInput?.addEventListener('input', () => {
    signupPolicyDirty = true;
    updateSignupPolicyUI();
  });
  els.generateSignupCodeBtn?.addEventListener('click', generateSignupCode);
  els.signupApplicationsList?.addEventListener('click', handleDelegatedClick);
  els.clearBtn.addEventListener('click', () => doAction('clearMessages'));
  if (els.recycleList) {
    // 回收站里的“恢复 / 彻底删除”直接处理：恢复立即执行，彻底删除再确认一次
    els.recycleList.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      event.stopImmediatePropagation();
      const action = button.dataset.action;
      const run = async () => {
        try {
          const data = await api('/api/admin/action', { method: 'POST', body: { action, id: button.dataset.id || '' } });
          if (data.state) { state = data.state; render(); }
          toast(action === 'restoreMessage' ? '已恢复这条消息' : '已彻底删除');
        } catch (error) {
          toast(error.message || '操作失败');
        }
      };
      if (action === 'deleteRecycle' && !window.confirm('彻底删除这条消息？删除后无法找回。')) return;
      run();
    }, true);
  }
  els.clearRecycleBtn?.addEventListener('click', () => doAction('clearRecycle'));
  els.reloadAuditBtn?.addEventListener('click', () => loadState(true));
  els.reloadSessionsBtn?.addEventListener('click', () => loadState(true));
  els.pinnedNoticeForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    savePinnedNotice((els.pinnedNoticeInput?.value || '').trim());
  });
  els.clearPinnedNoticeBtn?.addEventListener('click', () => {
    if (els.pinnedNoticeInput) els.pinnedNoticeInput.value = '';
    savePinnedNotice('');
  });
  els.downloadBackupBtn?.addEventListener('click', downloadBackup);
  els.restoreBackupBtn?.addEventListener('click', restoreBackup);
  els.resetUserForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = els.resetUserName.value;
    const password = els.resetUserPassword.value;
    if (!name) {
      toast('请先选择用户');
      return;
    }
    if (password.length < 6) {
      toast('新密码至少需要 6 位');
      return;
    }
    if (!window.confirm(`确定把「${name}」的密码重置为新密码吗？旧密码会立即失效。`)) return;
    els.resetUserSubmit.disabled = true;
    try {
      const data = await api('/api/admin/action', {
        method: 'POST',
        body: { action: 'resetUserPassword', name, password },
      });
      if (data.state) {
        state = data.state;
        render();
      }
      els.resetUserPassword.value = '';
      toast(`已重置「${name}」的密码`);
    } catch (error) {
      toast(error.message || '重置密码失败');
    } finally {
      els.resetUserSubmit.disabled = false;
    }
  });
  els.walletUserName.addEventListener('change', () => {
    walletFormDirty = false;
    syncWalletForm(true);
  });
  els.walletCoins.addEventListener('input', () => {
    walletFormDirty = true;
  });
  els.walletTier.addEventListener('change', () => {
    walletFormDirty = true;
  });
  els.todoUserName.addEventListener('change', renderTodoUser);
  els.walletUserForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = els.walletUserName.value;
    const rawCoins = els.walletCoins.value.trim();
    const coins = Number(rawCoins);
    const tier = els.walletTier.value;
    if (!name) {
      toast('请先选择用户');
      return;
    }
    if (!rawCoins || !Number.isInteger(coins) || coins < 0 || coins > 100000000) {
      toast('五三币数量需要是 0 到 100000000 的整数');
      return;
    }
    if (!window.confirm(`确定把「${name}」的五三币改为 ${coins}，VIP 设为 ${tier === 'none' ? '未开通' : tier === 'white' ? '白钻' : tier === 'gold' ? '金钻' : '红钻'} 吗？`)) return;
    walletFormDirty = true;
    els.walletSaveBtn.disabled = true;
    try {
      const data = await api('/api/admin/action', {
        method: 'POST',
        body: { action: 'setUserWallet', name, coins, tier },
      });
      walletFormDirty = false;
      if (data.state) {
        state = data.state;
        render();
      }
      toast(`已更新「${name}」的五三币和 VIP`);
    } catch (error) {
      if (error.status === 401) {
        showLogin();
        toast('登录已过期，请重新登录');
      } else {
        toast(error.message || '更新失败');
      }
    } finally {
      els.walletSaveBtn.disabled = false;
    }
  });
  els.searchInput.addEventListener('input', renderMessages);

  els.onlineBody.addEventListener('click', handleDelegatedClick);
  els.mutedList.addEventListener('click', handleDelegatedClick);
  els.bannedList.addEventListener('click', handleDelegatedClick);
  els.adminMessages.addEventListener('click', handleDelegatedClick);
  els.vipApplicationsList.addEventListener('click', handleDelegatedClick);
}

function init() {
  bindEvents();
  if (location.protocol === 'file:') {
    // 直接双击 admin.html：CSS/JS 能加载，但后台接口在 file:// 下不可用，给出明确提示
    els.logoutBtn.hidden = true;
    els.refreshBtn.hidden = true;
    els.backLink.hidden = true;
    showLogin();
    els.loginForm.hidden = true;
    els.fileWarning.hidden = false;
    els.loginError.hidden = true;
    return;
  }
  loadState();
}

init();
