// G5-3 聊天室 · 浏览器端
const $ = (id) => document.getElementById(id);

const els = {
  app: $('app'),
  landingView: $('landingView'),
  showSignupBtn: $('showSignupBtn'),
  showLoginBtn: $('showLoginBtn'),
  welcomeAccount: $('welcomeAccount'),
  welcomeAccountName: $('welcomeAccountName'),
  welcomeAccountTier: $('welcomeAccountTier'),
  welcomeAccountCoins: $('welcomeAccountCoins'),
  welcomeActions: $('welcomeActions'),
  welcomeNote: $('welcomeNote'),
  enterChatBtn: $('enterChatBtn'),
  landingLogoutBtn: $('landingLogoutBtn'),
  landingVipBtn: $('landingVipBtn'),
  landingVipQuickBtn: $('landingVipQuickBtn'),
  landingVipQuickTitle: $('landingVipQuickTitle'),
  landingVipQuickValue: $('landingVipQuickValue'),
  landingVipStatus: $('landingVipStatus'),
  landingTierList: $('landingTierList'),
  goHomeBtn: $('goHomeBtn'),
  vipChip: $('vipChip'),
  vipChipTier: $('vipChipTier'),
  vipChipCoins: $('vipChipCoins'),
  meVipBtn: $('meVipBtn'),
  meVipTier: $('meVipTier'),
  meVipCoins: $('meVipCoins'),
  vipModal: $('vipModal'),
  vipCloseBtn: $('vipCloseBtn'),
  vipGuest: $('vipGuest'),
  vipMember: $('vipMember'),
  vipGuestLoginBtn: $('vipGuestLoginBtn'),
  vipGuestSignupBtn: $('vipGuestSignupBtn'),
  vipName: $('vipName'),
  vipTierBadge: $('vipTierBadge'),
  vipCoins: $('vipCoins'),
  vipDaily: $('vipDaily'),
  vipNext: $('vipNext'),
  vipTasksEarned: $('vipTasksEarned'),
  vipTaskState: $('vipTaskState'),
  vipTaskStateText: $('vipTaskStateText'),
  vipTaskRetryBtn: $('vipTaskRetryBtn'),
  vipTaskList: $('vipTaskList'),
  vipTierOptions: $('vipTierOptions'),
  authView: $('authView'),
  authBackBtn: $('authBackBtn'),
  authTitle: $('authTitle'),
  authSub: $('authSub'),
  authRoleChoice: $('authRoleChoice'),
  authRoleUser: $('authRoleUser'),
  authRoleAdmin: $('authRoleAdmin'),
  authRoleNote: $('authRoleNote'),
  signupForm: $('signupForm'),
  signupName: $('signupName'),
  signupPassword: $('signupPassword'),
  signupConfirm: $('signupConfirm'),
  signupError: $('signupError'),
  signupSubmit: $('signupSubmit'),
  signupCodeField: $('signupCodeField'),
  signupCode: $('signupCode'),
  signupPolicyNote: $('signupPolicyNote'),
  signupSuccess: $('signupSuccess'),
  toLoginBtn: $('toLoginBtn'),
  authLoginForm: $('authLoginForm'),
  loginName: $('loginName'),
  loginPassword: $('loginPassword'),
  loginError: $('loginError'),
  loginSubmit: $('loginSubmit'),
  toSignupBtn: $('toSignupBtn'),
  logoutBtn: $('logoutBtn'),
  deleteAccountBtn: $('deleteAccountBtn'),
  deleteAccountModal: $('deleteAccountModal'),
  deleteAccountForm: $('deleteAccountForm'),
  deleteAccountPassword: $('deleteAccountPassword'),
  deleteAccountError: $('deleteAccountError'),
  deleteAccountSubmit: $('deleteAccountSubmit'),
  deleteAccountCancelBtn: $('deleteAccountCancelBtn'),
  sidebar: $('sidebar'),
  sidebarBackdrop: $('sidebarBackdrop'),
  menuBtn: $('menuBtn'),
  onlineCount: $('onlineCount'),
  mobileOnlineCount: $('mobileOnlineCount'),
  onlineList: $('onlineList'),
  meAvatar: $('meAvatar'),
  avatarEditBtn: $('avatarEditBtn'),
  meName: $('meName'),
  changeNameBtn: $('changeNameBtn'),
  connPill: $('connPill'),
  connText: $('connText'),
  chatSub: $('chatSub'),
  demoBanner: $('demoBanner'),
  muteBanner: $('muteBanner'),
  pinnedNotice: $('pinnedNotice'),
  pinnedNoticeText: $('pinnedNoticeText'),
  pinnedNoticeBy: $('pinnedNoticeBy'),
  pinnedNoticeClose: $('pinnedNoticeClose'),
  replyPreview: $('replyPreview'),
  replyPreviewText: $('replyPreviewText'),
  replyPreviewCancel: $('replyPreviewCancel'),
  chatSearchBtn: $('chatSearchBtn'),
  chatSearch: $('chatSearch'),
  chatSearchInput: $('chatSearchInput'),
  chatSearchClose: $('chatSearchClose'),
  chatSearchResults: $('chatSearchResults'),
  atAllBanner: $('atAllBanner'),
  messages: $('messages'),
  messageList: $('messageList'),
  emptyState: $('emptyState'),
  newMsgBtn: $('newMsgBtn'),
  input: $('input'),
  sendBtn: $('sendBtn'),
  emojiBtn: $('emojiBtn'),
  emojiPanel: $('emojiPanel'),
  mentionPicker: $('mentionPicker'),
  membersHead: $('membersHead'),
  membersCount: $('membersCount'),
  memberList: $('memberList'),
  privateChatPanel: $('privateChatPanel'),
  privateChatAvatar: $('privateChatAvatar'),
  privateChatTitle: $('privateChatTitle'),
  privateChatStatus: $('privateChatStatus'),
  privateChatCloseBtn: $('privateChatCloseBtn'),
  privateChatMessages: $('privateChatMessages'),
  privateChatNotice: $('privateChatNotice'),
  privateChatInput: $('privateChatInput'),
  privateChatSendBtn: $('privateChatSendBtn'),
  nameModal: $('nameModal'),
  nameForm: $('nameForm'),
  nameInput: $('nameInput'),
  nameError: $('nameError'),
  cancelNameBtn: $('cancelNameBtn'),
  blockedModal: $('blockedModal'),
  blockedTitle: $('blockedTitle'),
  blockedText: $('blockedText'),
  blockedRefreshBtn: $('blockedRefreshBtn'),
  avatarFileInput: $('avatarFileInput'),
  avatarRemoveBtn: $('avatarRemoveBtn'),
  toast: $('toast'),
  publicSettingsBtn: $('publicSettingsBtn'),
  chatSettingsBtn: $('chatSettingsBtn'),
  settingsModal: $('settingsModal'),
  settingsCloseBtn: $('settingsCloseBtn'),
  settingsDoneBtn: $('settingsDoneBtn'),
  settingsResetBtn: $('settingsResetBtn'),
  themeGrid: $('themeGrid'),
  customThemeColor: $('customThemeColor'),
  customThemeHex: $('customThemeHex'),
  customColorRow: $('customColorRow'),
  languageGroup: $('languageGroup'),
  fontSizeGroup: $('fontSizeGroup'),
  soundToggle: $('soundToggle'),
  enterToSendToggle: $('enterToSendToggle'),
  reduceMotionToggle: $('reduceMotionToggle'),
  composerTip: $('composerTip'),
  voiceBtn: $('voiceBtn'),
  privateVoiceBtn: $('privateVoiceBtn'),
  voiceRecorder: $('voiceRecorder'),
  voiceRecTime: $('voiceRecTime'),
  voiceSendBtn: $('voiceSendBtn'),
  voiceCancelBtn: $('voiceCancelBtn'),
  privateCallBtn: $('privateCallBtn'),
  callOverlay: $('callOverlay'),
  callAvatar: $('callAvatar'),
  callEyebrow: $('callEyebrow'),
  callTitle: $('callTitle'),
  callStatus: $('callStatus'),
  callActions: $('callActions'),
  callInCallActions: $('callInCallActions'),
  callAcceptBtn: $('callAcceptBtn'),
  callDeclineBtn: $('callDeclineBtn'),
  callMuteBtn: $('callMuteBtn'),
  callHangupBtn: $('callHangupBtn'),
  callTip: $('callTip'),
  callAudio: $('callAudio'),
  pushToggle: $('pushToggle'),
  pushStatusText: $('pushStatusText'),
};

const NAME_KEY = 'g5-3-chat-name';
const CID_KEY = 'g5-3-chat-cid';
const UID_KEY = 'g5-3-chat-uid';
const SETTINGS_KEY = 'g5-3-settings-v1';
const MAX_NAME_LENGTH = 32;
const MAX_TEXT_LENGTH = 500;
const RECALL_LIMIT_MS = 2 * 60 * 1000;
const NOTIFY_MIN_INTERVAL_MS = 250; // 短时间内连续来消息时，只播放一次提示音
const AVATAR_SIZE = 256; // 自定义头像统一裁剪成 256 × 256
const AVATAR_MAX_FILE_BYTES = 8 * 1024 * 1024;
const AVATAR_MAX_BYTES = 512 * 1024;
const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];

// VIP 等级（服务端会做最终校验，这里用于界面展示和临时样式）
const VIP_TIERS = Object.freeze({
  white: { id: 'white', name: '白钻', dailyCoins: 20, unlockCost: 500 },
  gold: { id: 'gold', name: '金钻', dailyCoins: 50, unlockCost: 2000 },
  red: { id: 'red', name: '红钻', dailyCoins: 200, unlockCost: 10000 },
});
const VIP_TIER_ORDER = ['white', 'gold', 'red'];
const VIP_LANDING_PERKS = Object.freeze({
  white: '专属头像框 · 专属名称',
  gold: '白钻全部权益 · 专属文字颜色',
  red: '金钻全部权益 · 更豪华装扮',
});
const VIP_TASK_EMOJI = Object.freeze({
  checkin: '📅',
  todo3: '✅',
  chat5: '💬',
  ai1: '🤖',
  vote1: '🗳️',
});

const DEFAULT_SETTINGS = Object.freeze({
  language: 'zh',
  theme: 'ocean',
  customColor: '#2f5fff',
  fontSize: 'normal',
  sound: true,
  enterToSend: true,
  reduceMotion: false,
});

const THEME_PRESETS = Object.freeze({
  ocean: '#2f5fff',
  mint: '#0f8a78',
  sunset: '#c25a20',
  berry: '#b84066',
  grape: '#6c4bd8',
  graphite: '#475569',
});

const MESSAGE_FONT_SIZES = Object.freeze({ small: '13px', normal: '14.5px', large: '17px' });

const EMOJIS = [
  '😀', '😄', '😂', '🤣', '😊', '😍', '😎', '🤔',
  '😭', '😅', '😉', '🥳', '👍', '👏', '🙏', '🤝',
  '🎉', '❤️', '🔥', '✨', '🌟', '🏆', '💪', '👀',
  '🐶', '🐱', '🌸', '🍬', '🍕', '⚽', '📚', '🎮',
];

const AVATAR_GRADIENTS = [
  ['#2f5fff', '#7c9bff'],
  ['#1f8a7a', '#8fe4d1'],
  ['#b44a31', '#ee9a7e'],
  ['#5946b3', '#a79bf2'],
  ['#1c6b8f', '#8cc6dd'],
  ['#8d3f64', '#e6a0bb'],
  ['#2c6d5d', '#a6d9c0'],
  ['#3e4a75', '#9aa8d0'],
  ['#a66327', '#efbb79'],
  ['#3a5ca8', '#9fb8e6'],
];

let me = { name: '', cid: '', uid: '', avatar: '' };
let source = null;
let connected = false;
let muted = false;
let blocked = false;
let nameSubmitting = false;
let authBusy = false;
let authRechecking = false;
let deleteBusy = false;
let sending = false;
let seenIds = new Set();
let recallButtons = new Map(); // msgId -> { btn, time }
let unread = 0;
let toastTimer = null;
// ---------- 聊天增强：置顶公告 / 回复 / 回应 / 搜索 / 已读 ----------
const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🎉', '👏', '🔥'];
const READ_REPORT_MIN_GAP_MS = 15000;
let pinnedNotice = { text: '', by: '', at: 0 };
let pinnedNoticeDismissedText = ''; // 本次页面里手动收起的公告文本（sessionStorage 不可用时的兜底）
let replyTarget = null; // 正在回复的消息：{ id, name, text }
let messageCache = new Map(); // 公开消息 id -> 消息对象（回复 / 已读 / 回应都要用）
let reactionsByMessage = new Map(); // 消息 id -> [{ emoji, count, names }]
let myReactions = new Set(); // "messageId|emoji"
let reactionPicker = null; // 打开中的 emoji 选择器：{ el, messageId }
let reactionPickerFor = '';
let reactionBusy = new Set();
let reads = new Map(); // 归一化名字 -> { name, at }
let readReportTimer = null;
let readReportBusy = false;
let lastReadReportAt = 0;
let searchTimer = null;
let searchRequestSeq = 0;
let atAllTimer = null;
let documentTitleBase = '';
let currentOnlineNames = [];
let mentionState = null;
let members = []; // 班级名单里的所有人：{ name, registered }
let membersRefreshing = false;
let myVip = null; // 当前登录用户的 VIP 资料：{ tier, coins, dailyCoins, nextRewardAt }
let vipTiers = new Map(); // 其他同学的 VIP 等级：名字 -> white / gold / red
let landingLoggedIn = false; // 从 VIP 窗口登录后停留在起始页查看余额
let vipBusy = false;
let vipCountdownTimer = null;
let vipTasks = [];
let vipTasksTotal = 0;
let vipTasksState = 'idle';
let vipTasksError = '';
let vipTasksOwner = '';
let vipTasksSeq = 0;
let vipTaskClaiming = '';
let myPrivateMessages = []; // 和我有关的私聊记录
let privateChatPeer = '';
let notifyAudio = null;
let lastNotifyAt = 0;
let avatarBusy = false;
let avatarRequestSeq = 0;
let settings = loadSettings();
let connectionPhase = 'connecting';
let authMode = 'signup';
let authRole = 'user';
let settingsReturnFocus = null;
let appliedLanguage = null;
let authSyncChannel = null;
let voiceRec = null; // 正在录音：{ recorder, stream, chunks, startedAt, scope, peer, mime, timer, shouldSend }
let voiceAudioEl = null; // 正在播放的语音 Audio
let voiceAudioId = '';
let voiceAudioBubble = null;
let callState = {
  phase: 'idle', // idle | outgoing | incoming | connecting | active
  callId: '',
  peer: '',
  pc: null,
  localStream: null,
  pendingLocalIce: [],
  pendingRemoteIce: [],
  offerSdp: '',
  timer: null,
  ringTimer: null,
  answeredAt: 0,
  muted: false,
};
let callRingContext = null;
let pushRegistration = null;
let signupInfo = { mode: 'open', requiresCode: false, requiresApproval: false };

// 同一浏览器多个标签页共享登录 Cookie：账号变化时通知其他标签页重新核对身份
try {
  authSyncChannel = new BroadcastChannel('g5-3-auth-sync');
  authSyncChannel.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || data.type !== 'auth-changed') return;
    if (String(data.name || '') !== String(me.name || '')) window.location.reload();
  });
} catch {
  authSyncChannel = null;
}

function notifyAuthChanged(name) {
  try {
    if (authSyncChannel) authSyncChannel.postMessage({ type: 'auth-changed', name: name || '' });
  } catch {
    // ignore
  }
}

// 直接双击打开 HTML 文件时（file://）启用本地预览模式
const IS_LOCAL = location.protocol === 'file:';
const LOCAL_HISTORY_KEY = 'g5-3-chatroom-history';
const LOCAL_CHANNEL_NAME = 'g5-3-chatroom-preview';
const LOCAL_SIGNAL_KEY = 'g5-3-chatroom-signal';
let localChannel = null;
let localHeartbeat = null;
let localPeers = new Map(); // cid -> { name, lastSeen }
let localSeenSignals = new Set();
let localActive = false;

// ---------- 个性化设置 ----------
function isHexColor(value) {
  return /^#[0-9a-f]{6}$/i.test(String(value || ''));
}

function normalizeHex(value) {
  const raw = String(value || '').trim();
  return isHexColor(raw) ? raw.toLowerCase() : '';
}

function normalizeSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const theme = Object.prototype.hasOwnProperty.call(THEME_PRESETS, source.theme)
    ? source.theme
    : source.theme === 'custom'
      ? 'custom'
      : DEFAULT_SETTINGS.theme;
  return {
    language: source.language === 'en' ? 'en' : 'zh',
    theme,
    customColor: normalizeHex(source.customColor) || DEFAULT_SETTINGS.customColor,
    fontSize: Object.prototype.hasOwnProperty.call(MESSAGE_FONT_SIZES, source.fontSize)
      ? source.fontSize
      : DEFAULT_SETTINGS.fontSize,
    sound: typeof source.sound === 'boolean' ? source.sound : DEFAULT_SETTINGS.sound,
    enterToSend:
      typeof source.enterToSend === 'boolean' ? source.enterToSend : DEFAULT_SETTINGS.enterToSend,
    reduceMotion:
      typeof source.reduceMotion === 'boolean' ? source.reduceMotion : DEFAULT_SETTINGS.reduceMotion,
  };
}

function loadSettings() {
  try {
    return normalizeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null'));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // 浏览器禁用本地存储时，设置只在当前页面有效
  }
}

function currentLanguage() {
  return settings.language === 'en' ? 'en' : 'zh';
}

function t(key, vars) {
  const dictionary = window.G53_EN && typeof window.G53_EN === 'object' ? window.G53_EN : {};
  let text =
    currentLanguage() === 'en' && Object.prototype.hasOwnProperty.call(dictionary, key)
      ? String(dictionary[key])
      : String(key);
  if (vars) {
    text = text.replace(/\{(\w+)\}/g, (match, name) =>
      Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
    );
  }
  return text;
}

function localizeMessage(message) {
  const raw = String(message ?? '');
  if (currentLanguage() !== 'en') return raw;
  const dictionary = window.G53_EN && typeof window.G53_EN === 'object' ? window.G53_EN : {};
  if (Object.prototype.hasOwnProperty.call(dictionary, raw)) return String(dictionary[raw]);
  return raw
    .replace(/^(.+?) 撤回了一条消息$/, (_, name) => t('{name} 撤回了一条消息', { name }))
    .replace(/^密码至少需要 (\d+) 位$/, (_, count) => `Password must be at least ${count} characters`)
    .replace(/^密码最多 (\d+) 位$/, (_, count) => `Password must be at most ${count} characters`)
    .replace(/^消息太长了，最多 (\d+) 个字$/, (_, count) => `That message is too long. The limit is ${count} characters.`);
}

function hexToRgb(hex) {
  const value = (normalizeHex(hex) || DEFAULT_SETTINGS.customColor).slice(1);
  return [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16));
}

function rgbToHex(rgb) {
  return (
    '#' +
    rgb
      .map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixColor(from, to, amount) {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  return rgbToHex(a.map((value, index) => value + (b[index] - value) * amount));
}

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((value) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function activeThemeColor() {
  if (settings.theme === 'custom') {
    return normalizeHex(settings.customColor) || DEFAULT_SETTINGS.customColor;
  }
  return THEME_PRESETS[settings.theme] || THEME_PRESETS.ocean;
}

function buildTheme(accent) {
  const base = normalizeHex(accent) || THEME_PRESETS.ocean;
  const accent2 = mixColor(base, '#ffffff', 0.3);
  const lightBase = mixColor(base, '#ffffff', 0.28);
  return {
    accent: base,
    accentRgb: hexToRgb(base).join(', '),
    accent2,
    accent2Rgb: hexToRgb(accent2).join(', '),
    soft: mixColor(base, '#ffffff', 0.9),
    softer: mixColor(base, '#ffffff', 0.94),
    strong: mixColor(base, '#000000', 0.22),
    onAccent: luminance(base) > 0.6 ? '#1f2a37' : '#ffffff',
    pageBg: `linear-gradient(135deg, ${mixColor(base, '#ffffff', 0.91)} 0%, #f8fafc 48%, ${mixColor(lightBase, '#ffffff', 0.9)} 100%)`,
    blob1: mixColor(base, '#ffffff', 0.7),
    blob2: mixColor(lightBase, '#ffffff', 0.84),
    blob3: mixColor(accent2, '#ffffff', 0.68),
  };
}

function prefersReducedMotion() {
  return Boolean(settings.reduceMotion) || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function updateComposerTip() {
  if (!els.composerTip) return;
  els.composerTip.textContent = t(
    settings.enterToSend
      ? 'Enter 发送 · Shift + Enter 换行 · 输入 @ 私聊同学'
      : 'Ctrl + Enter 发送 · Enter 换行 · 输入 @ 私聊同学',
  );
}

function isSendShortcut(event) {
  if (event.key !== 'Enter') return false;
  if (settings.enterToSend) return !event.shiftKey;
  return (event.ctrlKey || event.metaKey) && !event.shiftKey;
}

function updateUnreadLabel() {
  if (els.newMsgBtn && unread > 0) {
    els.newMsgBtn.textContent =
      unread === 1 ? t('↓ 1 条新消息', { count: unread }) : t('↓ {count} 条新消息', { count: unread });
  }
  updateDocumentTitle();
}

// 有未读时在标签页标题前面加 (N)，清零后恢复原标题
function updateDocumentTitle() {
  const base = documentTitleBase || t('G5-3 聊天室');
  document.title = unread > 0 ? `(${unread}) ${base}` : base;
}

function updateAuthHeading() {
  if (!els.authTitle || !els.authSub) return;
  els.authTitle.textContent = authMode === 'signup' ? 'Sign up' : 'Log in';
  els.authSub.textContent = t(
    authMode === 'signup' ? '用你的真实英文名创建一个账号' : '用你的英文名和密码登录',
  );
}

function setAuthRole(role) {
  authRole = role === 'admin' ? 'admin' : 'user';
  if (els.authRoleUser) {
    els.authRoleUser.classList.toggle('current', authRole === 'user');
    els.authRoleUser.setAttribute('aria-pressed', String(authRole === 'user'));
  }
  if (els.authRoleAdmin) {
    els.authRoleAdmin.classList.toggle('current', authRole === 'admin');
    els.authRoleAdmin.setAttribute('aria-pressed', String(authRole === 'admin'));
  }
  if (els.authRoleNote) {
    els.authRoleNote.textContent = authRole === 'admin'
      ? t('管理员身份仅 Benjamin、Andrew、安助可用，登录后可直接进入后台')
      : t('普通用户身份可登录聊天室和查看个人 VIP');
  }
}

function updateSettingsTriggers() {
  if (!els.publicSettingsBtn || !els.app) return;
  els.publicSettingsBtn.hidden = !els.app.hidden;
}

function applyStaticTranslations() {
  document.title = t('G5-3 聊天室');
  documentTitleBase = document.title;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.getAttribute('data-i18n'));
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.getAttribute('data-i18n-html'));
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.setAttribute('title', t(el.getAttribute('data-i18n-title')));
  });
  document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
    el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria-label')));
  });
  document.querySelectorAll('[data-i18n-alt]').forEach((el) => {
    el.setAttribute('alt', t(el.getAttribute('data-i18n-alt')));
  });
}

function renderSettingsUI() {
  if (!els.settingsModal) return;
  const activeColor = activeThemeColor();
  if (els.themeGrid) {
    els.themeGrid.querySelectorAll('.theme-option').forEach((button) => {
      const active = button.dataset.theme === settings.theme;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }
  if (els.customColorRow) els.customColorRow.classList.toggle('active', settings.theme === 'custom');
  if (els.customThemeColor) els.customThemeColor.value = activeColor;
  if (els.customThemeHex) els.customThemeHex.textContent = activeColor.toUpperCase();
  const activate = (group, value) => {
    if (!group) return;
    group.querySelectorAll('.seg-btn').forEach((button) => {
      const active = button.dataset.value === value;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  };
  activate(els.languageGroup, settings.language);
  activate(els.fontSizeGroup, settings.fontSize);
  if (els.soundToggle) els.soundToggle.checked = settings.sound;
  if (els.enterToSendToggle) els.enterToSendToggle.checked = settings.enterToSend;
  if (els.reduceMotionToggle) els.reduceMotionToggle.checked = settings.reduceMotion;
}

function refreshLocalizedUI() {
  buildEmojiPanel();
  updateComposerTip();
  updateUnreadLabel();
  updateAuthHeading();
  if (els.app && !els.app.hidden) {
    setConnected(connected, connectionPhase);
    setMuted(muted);
    renderOnline(currentOnlineNames);
    renderMembers();
    updatePrivateChatPanelState();
    if (privateChatPeer) {
      els.privateChatTitle.textContent = t('与 {name} 的私聊', { name: privateChatPeer });
      renderPrivateChatMessages();
    } else {
      els.privateChatTitle.textContent = t('私聊');
    }
    updateAvatarControls();
  }
  refreshVipDecorations();
  updateVipUI();
  renderVipTasks();
  updateSettingsTriggers();
  renderSettingsUI();
}

function applySettings() {
  const previousLanguage = appliedLanguage;
  appliedLanguage = currentLanguage();
  const theme = buildTheme(activeThemeColor());
  const root = document.documentElement;
  const variables = {
    '--accent': theme.accent,
    '--accent-rgb': theme.accentRgb,
    '--accent-2': theme.accent2,
    '--accent-2-rgb': theme.accent2Rgb,
    '--accent-soft': theme.soft,
    '--accent-softer': theme.softer,
    '--accent-strong': theme.strong,
    '--on-accent': theme.onAccent,
    '--page-bg': theme.pageBg,
    '--blob-1': theme.blob1,
    '--blob-2': theme.blob2,
    '--blob-3': theme.blob3,
    '--message-size': MESSAGE_FONT_SIZES[settings.fontSize] || MESSAGE_FONT_SIZES.normal,
  };
  for (const [name, value] of Object.entries(variables)) root.style.setProperty(name, value);
  root.dataset.theme = settings.theme;
  root.dataset.fontSize = settings.fontSize;
  root.dataset.reduceMotion = String(settings.reduceMotion);
  root.lang = currentLanguage() === 'en' ? 'en' : 'zh-CN';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute(
      'content',
      document.documentElement.classList.contains('ny-on') ? '#8c1720' : '#f3eee3',
    );
  }
  applyStaticTranslations();
  refreshLocalizedUI();
  if (previousLanguage !== null && previousLanguage !== appliedLanguage && connected) {
    if (IS_LOCAL) {
      cleanupLocal();
      connectLocal();
    } else {
      connect();
    }
  }
}

function updateSetting(key, value) {
  settings = normalizeSettings({ ...settings, [key]: value });
  saveSettings();
  applySettings();
  if (key === 'sound' && !settings.sound && notifyAudio) {
    try {
      notifyAudio.pause();
    } catch {
      // ignore
    }
  }
}

function openSettings() {
  if (!els.settingsModal) return;
  settingsReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  renderSettingsUI();
  els.settingsModal.hidden = false;
  refreshPushSettingsUI();
  setTimeout(() => {
    if (els.settingsCloseBtn) els.settingsCloseBtn.focus();
  }, 40);
}

function closeSettings() {
  if (!els.settingsModal || els.settingsModal.hidden) return;
  els.settingsModal.hidden = true;
  const target = settingsReturnFocus;
  settingsReturnFocus = null;
  if (target && document.contains(target) && typeof target.focus === 'function') target.focus();
}

// ---------- 小工具 ----------
function hashName(name) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return hash;
}

function avatarChar(name) {
  return [...String(name || '').trim()][0]?.toUpperCase() || '?';
}

function avatarUrlForName(name) {
  const member = members.find((entry) => entry.name === name);
  if (member && member.avatar) return member.avatar;
  if (name === me.name && me.avatar) return me.avatar;
  return '';
}

function applyAvatar(el, name, urlOverride) {
  if (!el) return;
  el.dataset.avatarFor = name || '';
  applyVipFrame(el, vipTierOf(name));
  const [a, b] = AVATAR_GRADIENTS[hashName(String(name || '')) % AVATAR_GRADIENTS.length];
  el.style.background = `linear-gradient(135deg, ${a}, ${b})`;
  const url = urlOverride !== undefined ? urlOverride : avatarUrlForName(name);
  el.classList.toggle('has-image', Boolean(url));
  el.textContent = url ? '' : avatarChar(name);
  if (!url) return;
  const img = document.createElement('img');
  img.src = url;
  img.alt = '';
  img.draggable = false;
  img.addEventListener('error', () => {
    if (img.parentNode !== el) return;
    el.classList.remove('has-image');
    el.textContent = avatarChar(name);
  });
  el.appendChild(img);
}

function formatTime(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const hm = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const dayOf = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (dayOf(date) === dayOf(now)) return hm;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayOf(date) === dayOf(yesterday)) return t('昨天 {time}', { time: hm });
  if (date.getFullYear() === now.getFullYear()) {
    return t('{month}月{day}日 {time}', { month: date.getMonth() + 1, day: date.getDate(), time: hm });
  }
  return t('{year}年{month}月{day}日 {time}', {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    time: hm,
  });
}

function toast(message) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 2800);
}

// ---------- VIP 会员与 五三币界面 ----------
function tierDisplayName(tier) {
  const info = VIP_TIERS[tier];
  return info ? t(info.name) : '';
}

function tierDailyCoins(tier) {
  const info = VIP_TIERS[tier];
  return info ? info.dailyCoins : 0;
}

function normalizeVipProfile(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const tier = VIP_TIERS[source.tier] ? source.tier : '';
  const coins = Number(source.coins);
  const daily = Number(source.dailyCoins);
  const next = Number(source.nextRewardAt);
  return {
    tier,
    coins: Number.isFinite(coins) ? Math.max(0, Math.floor(coins)) : 0,
    dailyCoins: Number.isFinite(daily) && daily >= 0
      ? daily
      : tier
        ? tierDailyCoins(tier)
        : 20,
    nextRewardAt: Number.isFinite(next) && next > 0 ? next : 0,
    tierSince: Number(source.tierSince) || 0,
    pendingTiers: Array.isArray(source.pendingTiers)
      ? [...new Set(source.pendingTiers.filter((item) => Boolean(VIP_TIERS[item])))]
      : [],
  };
}

function vipTierOf(name) {
  if (!name) return '';
  if (name === me.name && myVip) return myVip.tier || '';
  const tier = vipTiers.get(name) || '';
  return VIP_TIERS[tier] ? tier : '';
}

function applyVipFrame(el, tier) {
  if (!el) return;
  for (const id of VIP_TIER_ORDER) el.classList.toggle(`vip-frame-${id}`, tier === id);
  el.classList.toggle('vip-frame', Boolean(VIP_TIERS[tier]));
}

// 把普通名字渲染成带 VIP 渐变文字（必要时附带钻石徽章）的名字
function renderVipName(el, showBadge) {
  if (!el) return;
  const textValue = el.dataset.vipText ?? '';
  const tier = vipTierOf(el.dataset.vipName || '');
  el.textContent = '';
  const textSpan = document.createElement('span');
  textSpan.className = 'vip-name-text';
  textSpan.textContent = textValue;
  el.appendChild(textSpan);
  for (const id of VIP_TIER_ORDER) el.classList.toggle(`vip-name-${id}`, tier === id);
  el.classList.toggle('vip-named', Boolean(tier));
  if (showBadge && tier) {
    const badge = document.createElement('span');
    badge.className = `vip-name-badge vip-name-badge-${tier}`;
    badge.textContent = tierDisplayName(tier);
    el.appendChild(badge);
  }
}

function setDisplayName(el, textValue, vipName, options = {}) {
  if (!el) return;
  el.dataset.vipText = String(textValue ?? '');
  el.dataset.vipName = vipName !== undefined ? String(vipName ?? '') : '';
  el.dataset.vipBadge = options.badge ? '1' : '0';
  renderVipName(el, Boolean(options.badge));
}

function refreshVipDecorations() {
  document
    .querySelectorAll('.avatar[data-avatar-for]')
    .forEach((el) => applyVipFrame(el, vipTierOf(el.dataset.avatarFor)));
  document
    .querySelectorAll('[data-vip-name]')
    .forEach((el) => renderVipName(el, el.dataset.vipBadge === '1'));
  document.querySelectorAll('[data-vip-sender]').forEach((row) => {
    row.dataset.vip = vipTierOf(row.dataset.vipSender);
  });
}

function formatVipCountdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(total / 3600)).padStart(2, '0');
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function renderLandingAccount() {
  const loggedIn = landingLoggedIn && Boolean(me.name);
  if (els.welcomeAccount) els.welcomeAccount.hidden = !loggedIn;
  if (els.welcomeActions) els.welcomeActions.hidden = loggedIn;
  if (els.welcomeNote) els.welcomeNote.hidden = loggedIn;
  if (!loggedIn) {
    if (els.landingVipQuickValue) {
      els.landingVipQuickValue.textContent = t('登录后查看余额和 VIP 分类');
    }
    return;
  }
  if (els.welcomeAccountName) els.welcomeAccountName.textContent = me.name;
  const tier = myVip ? myVip.tier : '';
  if (els.welcomeAccountTier) {
    els.welcomeAccountTier.textContent = tier ? tierDisplayName(tier) : t('未开通 VIP');
    els.welcomeAccountTier.className = `vip-tier-badge ${tier ? `vip-tier-badge-${tier}` : 'vip-tier-badge-none'}`;
  }
  if (els.welcomeAccountCoins) {
    els.welcomeAccountCoins.textContent = String(myVip ? myVip.coins : 0);
  }
  if (els.landingVipQuickValue) {
    els.landingVipQuickValue.textContent = t('剩余 {coins} 五三币 · {tier}', {
      coins: myVip ? myVip.coins : 0,
      tier: tier ? tierDisplayName(tier) : t('未开通 VIP'),
    });
  }
}

function renderLandingVipSummary() {
  const loggedIn = landingLoggedIn && Boolean(me.name) && Boolean(myVip);
  if (els.landingVipStatus) {
    if (!loggedIn) {
      els.landingVipStatus.textContent = t('登录后查看你的 五三币余额和 VIP 等级');
    } else if (myVip.tier) {
      els.landingVipStatus.textContent = t('当前 {tier} · 每日可领取 {n} 五三币', {
        tier: tierDisplayName(myVip.tier),
        n: myVip.dailyCoins,
      });
    } else if (myVip.dailyCoins > 0) {
      els.landingVipStatus.textContent = t('当前未开通 VIP · 每日仍可领取 {n} 五三币', {
        n: myVip.dailyCoins,
      });
    } else {
      els.landingVipStatus.textContent = t('当前未开通 VIP · 剩余 {coins} 五三币', {
        coins: myVip.coins,
      });
    }
  }
  if (!els.landingTierList) return;
  els.landingTierList.querySelectorAll('[data-landing-tier]').forEach((button) => {
    const optionTier = button.dataset.landingTier;
    const info = VIP_TIERS[optionTier];
    if (!info) return;
    const nameEl = button.querySelector('[data-landing-tier-name]');
    const dailyEl = button.querySelector('[data-landing-tier-daily]');
    const perksEl = button.querySelector('[data-landing-tier-perks]');
    const actionEl = button.querySelector('[data-landing-tier-action]');
    if (nameEl) nameEl.textContent = tierDisplayName(optionTier);
    if (dailyEl) dailyEl.textContent = t('每日 +{n} 五三币 · 解锁 {cost}', { n: info.dailyCoins, cost: info.unlockCost });
    if (perksEl) perksEl.textContent = t(VIP_LANDING_PERKS[optionTier]);
    const current = loggedIn && myVip.tier === optionTier;
    const pending = loggedIn && Array.isArray(myVip.pendingTiers) && myVip.pendingTiers.includes(optionTier);
    button.classList.toggle('current', current);
    button.classList.toggle('pending', pending);
    button.disabled = loggedIn && (current || pending || vipBusy);
    button.setAttribute('aria-pressed', String(current));
    if (actionEl) {
      actionEl.textContent = !loggedIn
        ? t('登录后开通')
        : current
          ? t('当前等级')
          : pending
            ? t('审核中…')
            : vipBusy
              ? t('申请中…')
              : myVip.tier
                ? t('升级')
                : t('申请开通');
    }
  });
}

function updateVipCountdown() {
  if (!els.vipNext || !myVip || !(myVip.dailyCoins > 0)) return;
  let target = myVip.nextRewardAt;
  if (!target) {
    // 以北京时间 0 点为一天的分界
    const dayKey = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
    target = Date.parse(`${dayKey}T00:00:00.000Z`) - 8 * 60 * 60 * 1000 + 24 * 60 * 60 * 1000;
  }
  els.vipNext.textContent = t('距离下一次发放还有 {time}', {
    time: formatVipCountdown(target - Date.now()),
  });
}

function renderVipModal() {
  if (!els.vipModal) return;
  const loggedIn = Boolean(me.name) && Boolean(myVip);
  if (els.vipGuest) els.vipGuest.hidden = loggedIn;
  if (els.vipMember) els.vipMember.hidden = !loggedIn;
  if (!loggedIn) return;

  if (els.vipName) els.vipName.textContent = me.name;
  const tier = myVip.tier;
  if (els.vipTierBadge) {
    els.vipTierBadge.textContent = tier ? tierDisplayName(tier) : t('未开通 VIP');
    els.vipTierBadge.className = `vip-tier-badge ${tier ? `vip-tier-badge-${tier}` : 'vip-tier-badge-none'}`;
  }
  if (els.vipCoins) els.vipCoins.textContent = String(myVip.coins);
  if (els.vipDaily) {
    els.vipDaily.textContent = myVip.dailyCoins > 0
      ? t('每日可领取 {n} 五三币', { n: myVip.dailyCoins })
      : t('开通 VIP 后每天可领取 五三币');
  }
  if (els.vipNext) els.vipNext.hidden = !(myVip.dailyCoins > 0);

  if (els.vipTierOptions) {
    els.vipTierOptions.querySelectorAll('[data-vip-tier]').forEach((button) => {
      const optionTier = button.dataset.vipTier;
      const info = VIP_TIERS[optionTier];
      if (!info) return;
      const nameEl = button.querySelector('[data-vip-option-name]');
      const dailyEl = button.querySelector('[data-vip-option-daily]');
      const actionEl = button.querySelector('[data-vip-action]');
      if (nameEl) nameEl.textContent = tierDisplayName(optionTier);
      if (dailyEl) dailyEl.textContent = t('每日 +{n} 五三币 · 解锁 {cost}', { n: info.dailyCoins, cost: info.unlockCost });
      const current = tier === optionTier;
      const pending = !current && Array.isArray(myVip.pendingTiers) && myVip.pendingTiers.includes(optionTier);
      button.classList.toggle('current', current);
      button.classList.toggle('pending', pending);
      button.disabled = current || pending || vipBusy;
      button.setAttribute('aria-pressed', String(current));
      if (actionEl) {
        actionEl.textContent = current
          ? t('当前等级')
          : pending
            ? t('审核中…')
            : vipBusy
              ? t('申请中…')
              : tier
                ? t('升级')
                : t('申请开通');
      }
    });
  }
  updateVipCountdown();
}

// ---------- VIP 会员中心 · 每日任务栏（复用奖励中心的真实进度与领取接口） ----------

function makeVipTaskEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function safeVipTaskHref(raw) {
  const href = String(raw || '');
  if (!href.startsWith('/') || href.startsWith('//')) return '';
  return href;
}

function buildVipTaskAction(task) {
  const title = t(String(task.title || task.task));
  if (task.claimed) {
    return makeVipTaskEl('span', 'vip-task-btn is-claimed', t('已领取'));
  }
  if (task.claimable) {
    const button = makeVipTaskEl('button', 'vip-task-btn is-claim', t('领取'));
    button.type = 'button';
    button.dataset.vipTaskClaim = String(task.task);
    button.setAttribute('aria-label', t('领取「{name}」奖励', { name: title }));
    return button;
  }
  const href = safeVipTaskHref(task.href);
  if (href) {
    const link = makeVipTaskEl('a', 'vip-task-btn is-go', t('去完成'));
    link.href = href;
    link.setAttribute('aria-label', t('去完成「{name}」', { name: title }));
    return link;
  }
  const waiting = makeVipTaskEl('button', 'vip-task-btn is-waiting', t('未完成'));
  waiting.type = 'button';
  waiting.disabled = true;
  return waiting;
}

function buildVipTaskRow(task) {
  const titleText = t(String(task.title || task.task));
  const target = Math.max(1, Math.trunc(Number(task.target) || 1));
  const done = Math.max(0, Math.min(target, Math.trunc(Number(task.progress) || 0)));
  const reward = Math.max(0, Math.trunc(Number(task.reward) || 0));

  const row = makeVipTaskEl('li', 'vip-task');
  row.dataset.vipTask = String(task.task);
  if (task.claimed) row.classList.add('is-claimed');
  if (task.claimable) row.classList.add('is-ready');

  const icon = makeVipTaskEl('span', 'vip-task-icon', VIP_TASK_EMOJI[task.task] || '🎯');
  icon.setAttribute('aria-hidden', 'true');

  const body = makeVipTaskEl('div', 'vip-task-main');
  const head = makeVipTaskEl('div', 'vip-task-head');
  head.append(
    makeVipTaskEl('h4', 'vip-task-title', titleText),
    makeVipTaskEl('span', 'vip-task-reward', t('+{n} 五三币', { n: reward })),
  );
  const desc = makeVipTaskEl('p', 'vip-task-desc', t(String(task.desc || '')));

  const foot = makeVipTaskEl('div', 'vip-task-foot');
  const meter = makeVipTaskEl('div', 'vip-task-meter');
  meter.setAttribute('role', 'progressbar');
  meter.setAttribute('aria-label', `${titleText} · ${t('进度')}`);
  meter.setAttribute('aria-valuemin', '0');
  meter.setAttribute('aria-valuemax', String(target));
  meter.setAttribute('aria-valuenow', String(done));
  const fill = makeVipTaskEl('span', 'vip-task-meter-fill');
  fill.style.width = `${Math.round((done / target) * 100)}%`;
  meter.appendChild(fill);
  foot.append(meter, makeVipTaskEl('span', 'vip-task-progress', `${done}/${target}`));
  body.append(head, desc, foot);

  const action = makeVipTaskEl('div', 'vip-task-action');
  action.appendChild(buildVipTaskAction(task));
  row.append(icon, body, action);
  return row;
}

function renderVipTasks() {
  const list = els.vipTaskList;
  const stateEl = els.vipTaskState;
  if (!list || !stateEl) return;
  const stateText = els.vipTaskStateText;
  const retryBtn = els.vipTaskRetryBtn;
  const earnedEl = els.vipTasksEarned;

  if (vipTasksState === 'loading' || vipTasksState === 'idle') {
    stateEl.hidden = false;
    list.hidden = true;
    if (stateText) stateText.textContent = t('正在加载今日任务…');
    if (retryBtn) retryBtn.hidden = true;
    if (earnedEl) earnedEl.textContent = t('加载中…');
    return;
  }

  if (vipTasksState === 'error') {
    stateEl.hidden = false;
    list.hidden = true;
    if (stateText) stateText.textContent = vipTasksError || t('任务加载失败，请稍后再试。');
    if (retryBtn) retryBtn.hidden = false;
    if (earnedEl) earnedEl.textContent = '—';
    return;
  }

  const tasks = vipTasks.filter((task) => task && task.available !== false);
  if (!tasks.length) {
    stateEl.hidden = false;
    list.hidden = true;
    if (stateText) stateText.textContent = t('今天没有可做的任务。');
    if (retryBtn) retryBtn.hidden = true;
    if (earnedEl) earnedEl.textContent = t('今日已赚 {earned} / {cap} 五三币', { earned: 0, cap: 0 });
    return;
  }

  const cap = vipTasksTotal > 0
    ? vipTasksTotal
    : tasks.reduce((sum, task) => sum + Math.max(0, Math.trunc(Number(task.reward) || 0)), 0);
  const earned = tasks.reduce(
    (sum, task) => sum + (task.claimed ? Math.max(0, Math.trunc(Number(task.reward) || 0)) : 0),
    0,
  );
  const ready = tasks.filter((task) => !task.claimed && task.claimable).length;
  if (earnedEl) {
    earnedEl.textContent = ready > 0
      ? t('可领 {ready} 个 · 已赚 {earned} / {cap} 五三币', { ready, earned, cap })
      : t('今日已赚 {earned} / {cap} 五三币', { earned, cap });
  }
  stateEl.hidden = true;
  if (retryBtn) retryBtn.hidden = true;
  list.hidden = false;
  list.replaceChildren(...tasks.map((task) => buildVipTaskRow(task)));
}

async function loadVipTasks() {
  if (!els.vipTaskList) return;
  if (IS_LOCAL || !me.name) {
    vipTasksSeq += 1;
    vipTasks = [];
    vipTasksTotal = 0;
    vipTasksState = 'idle';
    vipTasksError = '';
    vipTaskClaiming = '';
    renderVipTasks();
    return;
  }
  const seq = ++vipTasksSeq;
  const owner = me.name;
  vipTasksOwner = owner;
  vipTasks = [];
  vipTasksTotal = 0;
  vipTasksState = 'loading';
  vipTasksError = '';
  vipTaskClaiming = '';
  renderVipTasks();
  try {
    const response = await fetch('/api/rewards/tasks', { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (seq !== vipTasksSeq || me.name !== owner) return;
    if (!response.ok || !data || !Array.isArray(data.tasks)) {
      const error = new Error('vip-tasks-load-failed');
      error.serverMessage = data && data.error ? String(data.error) : '';
      throw error;
    }
    vipTasks = data.tasks.filter(
      (task) => task && typeof task.task === 'string' && task.available !== false,
    );
    const total = Number(data.taskTotal);
    vipTasksTotal = Number.isFinite(total) && total >= 0
      ? Math.trunc(total)
      : vipTasks.reduce((sum, task) => sum + Math.max(0, Math.trunc(Number(task.reward) || 0)), 0);
    vipTasksState = 'ready';
    vipTasksError = '';
    renderVipTasks();
  } catch (error) {
    if (seq !== vipTasksSeq || me.name !== owner) return;
    vipTasks = [];
    vipTasksTotal = 0;
    vipTasksState = 'error';
    vipTasksError = error && error.serverMessage
      ? localizeMessage(error.serverMessage)
      : t('任务加载失败，请稍后再试。');
    renderVipTasks();
  }
}

async function claimVipTask(taskId) {
  const id = String(taskId || '').trim();
  if (!id || vipTaskClaiming || !me.name || IS_LOCAL) return;
  const owner = me.name;
  const seq = vipTasksSeq;
  vipTaskClaiming = id;
  const button = Array.from(els.vipTaskList ? els.vipTaskList.querySelectorAll('[data-vip-task-claim]') : [])
    .find((item) => item.dataset.vipTaskClaim === id);
  if (button) {
    button.disabled = true;
    button.textContent = t('领取中…');
    button.classList.add('is-busy');
  }
  try {
    const response = await fetch('/api/rewards/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: id }),
    });
    const data = await response.json().catch(() => ({}));
    if (seq !== vipTasksSeq || me.name !== owner) return;
    if (!response.ok || !data || !data.summary) {
      throw new Error(data && data.error ? String(data.error) : t('领取失败，请稍后再试。'));
    }
    const summary = data.summary;
    vipTasks = (Array.isArray(summary.tasks) ? summary.tasks : []).filter(
      (task) => task && typeof task.task === 'string' && task.available !== false,
    );
    const cap = Number(summary.dailyCap);
    vipTasksTotal = Number.isFinite(cap) && cap >= 0
      ? Math.trunc(cap)
      : vipTasks.reduce((sum, task) => sum + Math.max(0, Math.trunc(Number(task.reward) || 0)), 0);
    vipTasksState = 'ready';
    vipTasksError = '';
    const coins = Number(summary.coins);
    if (myVip && Number.isFinite(coins)) {
      setMyVip({ ...myVip, coins: Math.max(0, Math.floor(coins)) });
    }
    renderVipTasks();
    const gain = Number(data.gain);
    toast(t('领取成功，+{n} 五三币', { n: Number.isFinite(gain) ? Math.max(0, Math.trunc(gain)) : 0 }));
  } catch (error) {
    if (seq !== vipTasksSeq || me.name !== owner) return;
    toast(localizeMessage(error && error.message ? error.message : t('领取失败，请稍后再试。')));
    await loadVipTasks();
  } finally {
    if (vipTaskClaiming === id) vipTaskClaiming = '';
  }
}

function updateVipUI() {
  const hasProfile = Boolean(me.name) && Boolean(myVip);
  if (els.vipChip) {
    els.vipChip.hidden = IS_LOCAL || !hasProfile;
    if (hasProfile) {
      els.vipChipTier.textContent = myVip.tier ? tierDisplayName(myVip.tier) : t('未开通 VIP');
      els.vipChip.dataset.tier = myVip.tier || 'none';
      els.vipChipCoins.textContent = String(myVip.coins);
      els.vipChip.title = t('VIP 会员中心');
    }
  }
  if (els.meVipBtn) {
    els.meVipBtn.hidden = IS_LOCAL || !hasProfile;
    if (hasProfile) {
      els.meVipTier.textContent = myVip.tier ? tierDisplayName(myVip.tier) : t('未开通 VIP');
      els.meVipCoins.textContent = String(myVip.coins);
    }
  }
  renderLandingAccount();
  renderLandingVipSummary();
  if (els.vipModal && !els.vipModal.hidden) renderVipModal();
}

function setMyVip(raw) {
  myVip = normalizeVipProfile(raw);
  if (me.name) {
    if (myVip.tier) vipTiers.set(me.name, myVip.tier);
    else vipTiers.delete(me.name);
  }
  updateVipUI();
  refreshVipDecorations();
}

async function refreshMyVip() {
  if (IS_LOCAL || !me.name) return;
  try {
    const response = await fetch('/api/vip/me', { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.vip) return;
    setMyVip(data.vip);
  } catch {
    // 静默失败：余额保留上一次显示，不打断聊天
  }
}

async function applyVipTier(tier) {
  if (vipBusy || !VIP_TIERS[tier] || !me.name) return;
  vipBusy = true;
  updateVipUI();
  try {
    const response = await fetch('/api/vip/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tier }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(localizeMessage(data.error || t('VIP 申请失败，请稍后再试')));
    if (data.vip) setMyVip(data.vip);
    const appliedTier = data.vip && data.vip.pendingTiers && data.vip.pendingTiers.includes(tier)
      ? tier
      : data.vip && data.vip.tier
        ? data.vip.tier
        : tier;
    toast(data.duplicate
      ? t('这项 VIP 申请正在后台等待审核：{tier}', { tier: tierDisplayName(appliedTier) })
      : t('VIP 申请已发送到后台，等待管理员批准：{tier}', { tier: tierDisplayName(appliedTier) }));
  } catch (error) {
    toast(localizeMessage(error.message || t('VIP 申请失败，请稍后再试')));
  } finally {
    vipBusy = false;
    updateVipUI();
  }
}

function openVipModal() {
  if (!els.vipModal) return;
  els.vipModal.hidden = false;
  renderVipModal();
  if (me.name && !IS_LOCAL) {
    refreshMyVip();
    loadVipTasks();
  } else {
    loadVipTasks();
  }
  clearInterval(vipCountdownTimer);
  vipCountdownTimer = setInterval(() => {
    if (els.vipModal.hidden || !myVip || !(myVip.dailyCoins > 0)) return;
    updateVipCountdown();
  }, 1000);
}

function closeVipModal() {
  if (!els.vipModal) return;
  els.vipModal.hidden = true;
  clearInterval(vipCountdownTimer);
  vipCountdownTimer = null;
}

function makeRandomId(prefix) {
  const raw =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return raw.replace(/[^A-Za-z0-9_-]/g, '');
}

function getCid() {
  let cid = sessionStorage.getItem(CID_KEY);
  if (!cid) {
    cid = makeRandomId('c');
    sessionStorage.setItem(CID_KEY, cid);
  }
  return cid;
}

// uid 保存在 localStorage 里，用来让管理员能跨标签页识别同一个人
function getUid() {
  let uid = '';
  try {
    uid = localStorage.getItem(UID_KEY) || '';
  } catch {
    // ignore
  }
  if (!uid) {
    uid = makeRandomId('u');
    try {
      localStorage.setItem(UID_KEY, uid);
    } catch {
      // ignore
    }
  }
  return uid;
}

// ---------- 界面状态 ----------
function setConnected(value, phase = value ? 'online' : 'connecting') {
  connected = value;
  connectionPhase = phase;
  els.input.disabled = !value || muted;
  els.connPill.classList.toggle('offline', !value);
  if (value) {
    els.connText.textContent = t('已连接');
    els.chatSub.textContent = t('和同学们一起聊聊吧');
  } else {
    els.connText.textContent = phase === 'reconnecting' ? t('重连中…') : t('连接中…');
    els.chatSub.textContent = t('正在努力连接服务器…');
  }
  const connLabel = els.connText.textContent;
  els.connPill.title = connLabel;
  els.connPill.setAttribute('aria-label', connLabel);
  updateSendButton();
  updatePrivateChatPanelState();
}

function setMuted(value) {
  muted = Boolean(value);
  els.muteBanner.hidden = !muted;
  els.input.placeholder = muted
    ? t('你已被管理员禁言，暂时不能发言')
    : IS_LOCAL
      ? t('说点什么吧…')
      : t('说点什么吧… 输入 @ 可以私聊同学');
  els.input.disabled = !connected || muted;
  updateSendButton();
  updatePrivateChatPanelState();
}

function updateSendButton() {
  els.sendBtn.disabled = !connected || sending || muted || !els.input.value.trim();
}

function updateMeUI() {
  setDisplayName(els.meName, me.name || '…', me.name || '', { badge: Boolean(me.name) });
  els.meAvatar.textContent = avatarChar(me.name);
  applyAvatar(els.meAvatar, me.name);
  updateAvatarControls();
  updateVipUI();
}

function renderEmpty() {
  const hasMessage = [...els.messageList.children].some(
    (el) => el.classList && el.classList.contains('msg'),
  );
  els.emptyState.hidden = hasMessage;
}

function renderOnline(names) {
  const unique = [...new Set((names || []).filter(Boolean))];
  currentOnlineNames = unique;
  els.onlineCount.textContent = unique.length;
  els.mobileOnlineCount.textContent = unique.length;
  els.onlineList.innerHTML = '';

  if (unique.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'online-empty';
    empty.textContent = t('暂时没有人在线');
    els.onlineList.appendChild(empty);
    if (els.mentionPicker && !els.mentionPicker.hidden) updateMentionPicker();
    renderMembers();
    updatePrivateChatPanelState();
    return;
  }

  for (const name of unique) {
    const li = document.createElement('li');
    li.className = 'online-item';

    const avatar = document.createElement('div');
    avatar.className = 'avatar sm';
    avatar.textContent = avatarChar(name);
    applyAvatar(avatar, name);

    const nameEl = document.createElement('span');
    nameEl.className = 'online-name';
    setDisplayName(nameEl, name, name);

    li.append(avatar, nameEl);
    if (name === me.name) {
      const badge = document.createElement('span');
      badge.className = 'badge-me';
      badge.textContent = t('我');
      li.appendChild(badge);
    }
    els.onlineList.appendChild(li);
  }
  if (els.mentionPicker && !els.mentionPicker.hidden) updateMentionPicker();
  renderMembers();
  updatePrivateChatPanelState();
}

// ---------- 全班同学列表 & 私聊窗口 ----------
async function refreshMembers() {
  if (IS_LOCAL || membersRefreshing) return;
  membersRefreshing = true;
  try {
    const response = await fetch('/api/members', { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (response.ok && Array.isArray(data.members)) {
      members = data.members.map((m) => ({
        name: String(m.name),
        registered: Boolean(m.registered),
        avatar: typeof m.avatar === 'string' ? m.avatar : '',
        vip: typeof m.vip === 'string' && VIP_TIERS[m.vip] ? m.vip : '',
      }));
      for (const member of members) {
        if (member.vip) vipTiers.set(member.name, member.vip);
        else vipTiers.delete(member.name);
      }
      renderMembers();
      updateMeUI();
      refreshMessageAvatars();
      refreshVipDecorations();
      if (privateChatPeer) applyAvatar(els.privateChatAvatar, privateChatPeer);
      updatePrivateChatPanelState();
      if (els.mentionPicker && !els.mentionPicker.hidden) updateMentionPicker();
    }
  } catch {
    // ignore
  } finally {
    membersRefreshing = false;
  }
}

function memberStatus(member) {
  if (member.name === me.name) return { text: t('我'), cls: 'tag-me' };
  if (currentOnlineNames.includes(member.name)) return { text: t('在线'), cls: 'tag-online' };
  if (member.registered) return { text: t('离线'), cls: 'tag-offline' };
  return { text: t('未注册'), cls: 'tag-unregistered' };
}

function renderMembers() {
  if (!els.memberList) return;
  els.memberList.innerHTML = '';
  if (els.membersCount) els.membersCount.textContent = String(members.length);
  if (members.length === 0) {
    const li = document.createElement('li');
    li.className = 'online-empty';
    li.textContent = t('班级名单还没加载出来');
    els.memberList.appendChild(li);
    return;
  }
  for (const member of members) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className =
      'member-item' +
      (member.name === me.name ? ' mine' : '') +
      (member.registered ? '' : ' unregistered');
    btn.title =
      member.name === me.name
        ? t('这是你自己')
        : t('点击和 {name} 私聊', { name: member.name });
    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = avatarChar(member.name);
    applyAvatar(avatar, member.name);
    const nameEl = document.createElement('span');
    nameEl.className = 'member-name';
    setDisplayName(nameEl, member.name, member.name);
    const status = memberStatus(member);
    const tag = document.createElement('span');
    tag.className = 'member-tag ' + status.cls;
    tag.textContent = status.text;
    btn.append(avatar, nameEl, tag);
    btn.addEventListener('click', () => {
      if (member.name === me.name) return;
      openPrivateChat(member.name);
    });
    li.appendChild(btn);
    els.memberList.appendChild(li);
  }
}

function addMyPrivateMessage(msg) {
  if (!msg || !msg.id) return;
  if (myPrivateMessages.some((m) => m.id === msg.id)) return;
  myPrivateMessages.push(msg);
  myPrivateMessages.sort((a, b) => a.time - b.time);
  if (myPrivateMessages.length > 500) myPrivateMessages = myPrivateMessages.slice(-500);
}

function updatePrivateChatPanelState() {
  if (!privateChatPeer) return;
  const member = members.find((m) => m.name === privateChatPeer);
  const registered = member ? Boolean(member.registered) : true;
  const online = currentOnlineNames.includes(privateChatPeer);
  const canType = registered && connected && !muted;
  els.privateChatInput.disabled = !canType;
  els.privateChatSendBtn.disabled = !canType || !els.privateChatInput.value.trim();
  els.privateChatStatus.textContent = !registered ? t('未注册') : online ? t('在线') : t('离线');
  if (els.privateCallBtn) {
    const canCall = !IS_LOCAL && registered && online && connected && callState.phase === 'idle';
    els.privateCallBtn.disabled = !canCall;
    els.privateCallBtn.title = IS_LOCAL
      ? '单文件预览版不支持语音通话'
      : !registered
        ? '对方还没注册，暂时不能通话'
        : !online
          ? '对方不在线，不能打电话'
          : callState.phase !== 'idle'
            ? '正在通话中'
            : '和 TA 语音通话';
    els.privateCallBtn.setAttribute('aria-label', els.privateCallBtn.title);
  }
  if (!registered) {
    els.privateChatNotice.hidden = false;
    els.privateChatNotice.textContent = t('{peer} 还没有注册账号，等 TA 完成 Sign up 后才能私聊。', {
      peer: privateChatPeer,
    });
  } else if (muted) {
    els.privateChatNotice.hidden = false;
    els.privateChatNotice.textContent = t('你已被管理员禁言，暂时不能发言。');
  } else if (!connected) {
    els.privateChatNotice.hidden = false;
    els.privateChatNotice.textContent = t('正在连接服务器，请稍等…');
  } else if (!online) {
    els.privateChatNotice.hidden = false;
    els.privateChatNotice.textContent = t('{peer} 现在不在线，消息会保存下来，等 TA 上线后就能看到。', {
      peer: privateChatPeer,
    });
  } else {
    els.privateChatNotice.hidden = true;
  }
}

function openPrivateChat(name) {
  privateChatPeer = name;
  els.privateChatTitle.textContent = t('与 {name} 的私聊', { name });
  els.privateChatAvatar.textContent = avatarChar(name);
  applyAvatar(els.privateChatAvatar, name);
  els.privateChatInput.value = '';
  els.privateChatInput.style.height = 'auto';
  els.privateChatPanel.hidden = false;
  updatePrivateChatPanelState();
  renderPrivateChatMessages();
  closeSidebar();
  setTimeout(() => {
    if (!els.privateChatInput.disabled) els.privateChatInput.focus();
  }, 50);
}

function closePrivateChat() {
  if (!els.privateChatPanel) return;
  els.privateChatPanel.hidden = true;
  privateChatPeer = '';
  els.privateChatInput.value = '';
  els.privateChatInput.style.height = 'auto';
}

function renderPrivateChatMessages() {
  if (!privateChatPeer) return;
  if (voiceAudioId) stopVoicePlayback();
  els.privateChatMessages.innerHTML = '';
  const peer = privateChatPeer;
  const list = myPrivateMessages.filter(
    (m) => (m.from === me.name && m.to === peer) || (m.from === peer && m.to === me.name),
  );
  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'pm-empty';
    empty.textContent = t('还没有和 {peer} 的私聊记录。\n发一条消息打个招呼吧！', { peer });
    els.privateChatMessages.appendChild(empty);
    return;
  }
  for (const msg of list) {
    const row = document.createElement('div');
    row.className = 'pm-row' + (msg.from === me.name ? ' mine' : '');
    row.dataset.vipSender = msg.from;
    row.dataset.vip = vipTierOf(msg.from);
    const bubble = document.createElement('div');
    bubble.className = 'pm-bubble';
    if (msg.kind === 'voice' && msg.voice) fillVoiceBubble(bubble, msg);
    else bubble.textContent = msg.text;
    const time = document.createElement('div');
    time.className = 'pm-time';
    time.textContent = formatTime(msg.time);
    row.append(bubble, time);
    els.privateChatMessages.appendChild(row);
  }
  els.privateChatMessages.scrollTop = els.privateChatMessages.scrollHeight;
}

function autoGrowPrivate() {
  const input = els.privateChatInput;
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 100)}px`;
}

async function sendPrivateChatMessage() {
  if (!privateChatPeer || sending) return;
  const text = els.privateChatInput.value.replace(/\r\n/g, '\n').trim();
  if (!text) return;
  if (!connected || muted) {
    toast(t('现在不能发送消息'));
    return;
  }
  const member = members.find((m) => m.name === privateChatPeer);
  if (member && !member.registered) {
    toast(t('{peer} 还没有注册账号，暂时不能私聊', { peer: privateChatPeer }));
    return;
  }
  const fullText = `@${privateChatPeer} ${text}`;
  if (fullText.length > MAX_TEXT_LENGTH) {
    toast(t('消息太长啦，最多 {max} 个字', { max: MAX_TEXT_LENGTH }));
    return;
  }
  sending = true;
  updateSendButton();
  updatePrivateChatPanelState();
  try {
    const response = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cid: me.cid, text: fullText }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(localizeMessage(data.error || t('消息没发出去，再试一次吧')));
    els.privateChatInput.value = '';
    autoGrowPrivate();
    if (data.message) addMyPrivateMessage(data.message);
    renderPrivateChatMessages();
    els.privateChatInput.focus();
  } catch (error) {
    const message = localizeMessage(error.message || t('发送失败，请检查网络'));
    if (message.includes('禁言') || /\bmuted\b/i.test(message)) setMuted(true);
    toast(message);
  } finally {
    sending = false;
    updateSendButton();
    updatePrivateChatPanelState();
  }
}

// ---------- 消息显示 ----------
function isNearBottom() {
  const el = els.messages;
  return el.scrollHeight - el.scrollTop - el.clientHeight < 90;
}

function scrollToBottom(smooth) {
  const el = els.messages;
  const reduce = prefersReducedMotion();
  el.scrollTo({ top: el.scrollHeight, behavior: smooth && !reduce ? 'smooth' : 'auto' });
}

function hideNewMsgButton() {
  unread = 0;
  els.newMsgBtn.hidden = true;
  updateUnreadLabel();
}

// ---------- 收到新消息的提示音（清泉叮咚） ----------
function playNotifySound() {
  if (!settings.sound) return;
  const now = Date.now();
  if (now - lastNotifyAt < NOTIFY_MIN_INTERVAL_MS) return;
  lastNotifyAt = now;
  try {
    if (!notifyAudio) {
      // 单文件预览版使用内嵌的提示音；服务器模式加载 public/sounds/notify.wav
      const src = window.__G53_NOTIFY_SOUND__ || '/sounds/notify.wav';
      notifyAudio = new window.Audio(src);
      notifyAudio.preload = 'auto';
    }
    try {
      notifyAudio.currentTime = 0;
    } catch {
      // 音频还没准备好时直接播放即可
    }
    const played = notifyAudio.play();
    if (played && typeof played.catch === 'function') played.catch(() => {});
  } catch {
    // 浏览器禁止播放或设备没有声音时，不影响正常聊天
  }
}

// 服务器版的 cid 每次打开页面都会变，自己的消息要按登录账号判断；
// 单文件预览版没有账号系统，继续用当前标签页的 cid。
function isOwnMessage(msg) {
  if (!msg) return false;
  if (!IS_LOCAL && me.name && msg.name) {
    return normalizeNameKey(msg.name) === normalizeNameKey(me.name);
  }
  return Boolean(msg.cid && msg.cid === me.cid);
}

function appendMessage(msg, animate) {
  if (!msg || seenIds.has(msg.id)) return;
  seenIds.add(msg.id);
  const near = isNearBottom();
  const mine = isOwnMessage(msg);
  messageCache.set(msg.id, msg);
  if (Array.isArray(msg.reactions)) {
    if (msg.reactions.length) reactionsByMessage.set(msg.id, msg.reactions);
    else reactionsByMessage.delete(msg.id);
  }

  const row = document.createElement('div');
  row.className = 'msg' + (mine ? ' mine' : '') + (animate ? ' new' : '');
  row.dataset.id = msg.id;
  row.dataset.avatarName = msg.name;
  row.dataset.vipSender = msg.name;
  row.dataset.vip = vipTierOf(msg.name);

  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  avatar.textContent = avatarChar(msg.name);
  applyAvatar(avatar, msg.name);

  const body = document.createElement('div');
  body.className = 'msg-body';

  const meta = document.createElement('div');
  meta.className = 'msg-meta';
  const nameEl = document.createElement('span');
  nameEl.className = 'msg-name';
  setDisplayName(nameEl, msg.name, msg.name, { badge: true });
  const timeEl = document.createElement('span');
  timeEl.className = 'msg-time';
  timeEl.textContent = formatTime(msg.time);
  meta.append(nameEl, timeEl);
  body.appendChild(meta);

  // 回复引用：在气泡上方显示一条小引用（历史消息与实时消息走同一条路径）
  if (msg.replyTo && !IS_LOCAL) body.appendChild(buildQuoteBlock(msg));

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  if (msg.kind === 'voice' && msg.voice) fillVoiceBubble(bubble, msg);
  else bubble.textContent = msg.text; // 用 textContent，天然防止 HTML 注入
  body.appendChild(bubble);

  // 表情回应区（仅服务器模式）
  if (!IS_LOCAL) renderMessageReactions(body, msg.id);

  // 悬停 / 触摸时出现的操作：回复（所有人）+ 撤回（自己的 2 分钟内消息）
  if (!IS_LOCAL || (mine && Date.now() - msg.time < RECALL_LIMIT_MS)) {
    const actions = document.createElement('div');
    actions.className = 'msg-actions';
    if (!IS_LOCAL) {
      const replyBtn = document.createElement('button');
      replyBtn.type = 'button';
      replyBtn.className = 'reply-btn';
      replyBtn.textContent = t('↩ 回复');
      replyBtn.title = t('回复这条消息');
      replyBtn.setAttribute('aria-label', t('回复 {name} 的这条消息', { name: msg.name }));
      replyBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        beginReplyTo(msg);
      });
      actions.appendChild(replyBtn);
    }
    if (mine && Date.now() - msg.time < RECALL_LIMIT_MS) {
      const recallBtn = document.createElement('button');
      recallBtn.type = 'button';
      recallBtn.className = 'recall-btn';
      recallBtn.textContent = t('↩ 撤回');
      recallBtn.title = t('撤回这条消息');
      recallBtn.addEventListener('click', () => recallMessage(msg.id));
      actions.appendChild(recallBtn);
      recallButtons.set(msg.id, { btn: recallBtn, time: msg.time });
    }
    body.appendChild(actions);
  }

  // 自己的消息下方显示「已读 N」（N > 0 才显示）
  if (!IS_LOCAL && mine) updateReadBadge(body, msg.time);

  row.append(avatar, body);
  els.messageList.appendChild(row);
  renderEmpty();

  if (animate) {
    if (mine || near) {
      scrollToBottom(true);
      hideNewMsgButton();
    } else {
      unread += 1;
      updateUnreadLabel();
      els.newMsgBtn.hidden = false;
    }
  }
  // 只有实时收到别人发的公开消息才响；自己发的和历史记录不响
  if (animate && !mine) {
    playNotifySound();
    scheduleReadReport(1500, true);
  }
}

function appendPrivateMessage(msg, animate) {
  if (!msg || seenIds.has(msg.id)) return;
  seenIds.add(msg.id);
  const near = isNearBottom();
  const mine = msg.from === me.name;
  const recipientMe = msg.to === me.name;

  const row = document.createElement('div');
  row.className = 'msg private' + (mine ? ' mine' : '') + (animate ? ' new' : '');
  row.dataset.id = msg.id;
  row.dataset.kind = 'private';
  row.dataset.avatarName = msg.from;
  row.dataset.vipSender = msg.from;
  row.dataset.vip = vipTierOf(msg.from);

  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  avatar.textContent = avatarChar(msg.from);
  applyAvatar(avatar, msg.from);

  const body = document.createElement('div');
  body.className = 'msg-body';

  const meta = document.createElement('div');
  meta.className = 'msg-meta';
  const nameEl = document.createElement('span');
  nameEl.className = 'msg-name';
  setDisplayName(nameEl, mine ? t('你 → {name}', { name: msg.to }) : msg.from, msg.from, { badge: true });
  const badge = document.createElement('span');
  badge.className = 'msg-badge';
  badge.textContent = t('私聊');
  meta.append(nameEl, badge);
  if (recipientMe && !mine) {
    const you = document.createElement('span');
    you.className = 'mention-you';
    you.textContent = t('@你');
    meta.appendChild(you);
  }
  const timeEl = document.createElement('span');
  timeEl.className = 'msg-time';
  timeEl.textContent = formatTime(msg.time);
  meta.appendChild(timeEl);

  const bubble = document.createElement('div');
  bubble.className = 'private-bubble';
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'private-label';
  const textEl = document.createElement('div');
  textEl.className = 'private-text';
  if (msg.kind === 'voice' && msg.voice) fillVoiceBubble(textEl, msg);
  else textEl.textContent = msg.text;
  let expanded = mine; // 自己发的直接展开；接收者先折叠，点击后查看
  const updateToggle = () => {
    textEl.hidden = !expanded;
    toggle.setAttribute('aria-expanded', String(expanded));
    const action = expanded ? t('（点击收起）') : t('（点击查看）');
    if (mine) {
      toggle.textContent = t('🔒 你私聊了 {name}{action}', { name: msg.to, action });
    } else {
      toggle.textContent = t('🔒 {name} 私聊了你{action}', { name: msg.from, action });
    }
  };
  updateToggle();
  toggle.addEventListener('click', () => {
    expanded = !expanded;
    updateToggle();
  });
  bubble.append(toggle, textEl);
  body.append(meta, bubble);
  row.append(avatar, body);
  els.messageList.appendChild(row);
  renderEmpty();

  if (animate) {
    if (mine || near) {
      scrollToBottom(true);
      hideNewMsgButton();
    } else {
      unread += 1;
      updateUnreadLabel();
      els.newMsgBtn.hidden = false;
    }
    if (recipientMe && !mine) toast(t('🔒 {name} 私聊了你', { name: msg.from }));
  }
  // 只有收到别人私聊给自己的实时消息才响
  if (animate && recipientMe && !mine) playNotifySound();
}

function removeMessage(id) {
  if (!id) return;
  if (voiceAudioId === id) stopVoicePlayback();
  if (reactionPickerFor === id) closeReactionPicker();
  for (const row of [...els.messageList.children]) {
    if (row.dataset && row.dataset.id === id) row.remove();
  }
  seenIds.delete(id);
  recallButtons.delete(id);
  messageCache.delete(id);
  reactionsByMessage.delete(id);
  for (const key of [...myReactions]) {
    if (key.startsWith(`${id}|`)) myReactions.delete(key);
  }
  renderEmpty();
}

function addNotice(text) {
  const note = document.createElement('div');
  note.className = 'sys-msg';
  note.textContent = text;
  const near = isNearBottom();
  els.messageList.appendChild(note);
  renderEmpty();
  if (near) scrollToBottom(true);
}

async function recallMessage(id) {
  const entry = recallButtons.get(id);
  if (!entry || Date.now() - entry.time >= RECALL_LIMIT_MS) {
    toast(t('超过 2 分钟的消息不能撤回了'));
    return;
  }
  if (!window.confirm(t('确定要撤回这条消息吗？'))) return;

  if (IS_LOCAL) {
    const history = localLoadHistory();
    const target = history.find((m) => m.id === id);
    if (!target || target.cid !== me.cid) {
      toast(t('只能撤回自己的消息哦'));
      return;
    }
    if (Date.now() - target.time >= RECALL_LIMIT_MS) {
      toast(t('超过 2 分钟的消息不能撤回了'));
      return;
    }
    localSaveHistory(history.filter((m) => m.id !== id));
    removeMessage(id);
    addNotice(t('你撤回了一条消息'));
    localSend({ type: 'recall', id, name: me.name });
    return;
  }

  try {
    const response = await fetch(`/api/messages/${encodeURIComponent(id)}/recall`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cid: me.cid }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(localizeMessage(data.error || t('撤回失败，请稍后再试')));
    // 服务器会通过 delete 事件通知所有人（包括自己）移除这条消息
  } catch (error) {
    toast(localizeMessage(error.message || t('撤回失败，请稍后再试')));
  }
}

function showBlocked(kind, reason) {
  blocked = true;
  if (source) {
    source.close();
    source = null;
  }
  setConnected(false, 'reconnecting');
  els.nameModal.hidden = true;
  els.emojiPanel.hidden = true;
  if (kind === 'banned') {
    els.blockedTitle.textContent = t('你已被移出聊天室');
    els.blockedText.textContent = t('{reason} 如果这是误会，请联系老师或管理员。', {
      reason: localizeMessage(reason || t('管理员已将你移出聊天室，无法继续发言。')),
    });
    els.blockedRefreshBtn.hidden = true;
  } else {
    els.blockedTitle.textContent = t('你已被请出聊天室');
    els.blockedText.textContent = localizeMessage(reason || t('管理员把你请出了聊天室，稍后再来吧。'));
    els.blockedRefreshBtn.hidden = false;
  }
  els.blockedModal.hidden = false;
}

// ---------- 连接服务器 ----------
function connect() {
  if (source) {
    source.close();
    source = null;
  }
  cleanupLocal();
  blocked = false;
  els.blockedModal.hidden = true;
  setConnected(false, 'connecting');
  seenIds = new Set();
  recallButtons.clear();
  messageCache = new Map();
  reactionsByMessage = new Map();
  myReactions = new Set();
  reads = new Map();
  closeReactionPicker();
  clearReplyTarget();
  hideAtAllBanner();
  els.messageList.innerHTML = '';
  renderEmpty();
  hideNewMsgButton();

  if (IS_LOCAL) {
    connectLocal();
    return;
  }

  source = new EventSource(
    `/api/stream?cid=${encodeURIComponent(me.cid)}&uid=${encodeURIComponent(me.uid)}`,
  );

  source.addEventListener('init', (event) => {
    const data = JSON.parse(event.data);
    if (data.vipTiers && typeof data.vipTiers === 'object') {
      vipTiers = new Map(
        Object.entries(data.vipTiers).filter(([, tier]) => Boolean(VIP_TIERS[tier])),
      );
    }
    // 服务器会把名字统一成班级名单里的写法（例如 karl -> Karl）
    if (data.you) {
      if (data.you.name) me.name = data.you.name;
      if (typeof data.you.avatar === 'string') me.avatar = data.you.avatar;
      if (data.you.vip) setMyVip(data.you.vip);
      updateMeUI();
    }
    stopVoicePlayback();
    seenIds = new Set();
    messageCache = new Map();
    closeReactionPicker();
    hideAtAllBanner();
    els.messageList.innerHTML = '';
    // 聊天增强：置顶公告 / 已读进度 / 表情回应
    setPinnedNotice(data.pinnedNotice || { text: '', by: '', at: 0 });
    loadReads(data.reads);
    reactionsByMessage = new Map();
    if (data.reactions && typeof data.reactions === 'object') {
      for (const [id, list] of Object.entries(data.reactions)) {
        const clean = cleanReactionList(list);
        if (clean.length) reactionsByMessage.set(String(id), clean);
      }
    }
    myReactions = new Set(
      (Array.isArray(data.myReactions) ? data.myReactions : []).map((key) => String(key)),
    );
    myPrivateMessages = [];
    (data.privateMessages || []).forEach(addMyPrivateMessage);
    const combined = [
      ...(data.messages || []).map((msg) => ({ ...msg, _kind: 'public' })),
      ...(data.privateMessages || []).map((msg) => ({ ...msg, _kind: 'private' })),
    ].sort((a, b) => a.time - b.time);
    combined.forEach((item) => {
      if (item._kind === 'private') appendPrivateMessage(item, false);
      else appendMessage(item, false);
    });
    renderOnline(data.online || []);
    setMuted(Boolean(data.muted));
    renderEmpty();
    setConnected(true);
    if (privateChatPeer && !els.privateChatPanel.hidden) renderPrivateChatMessages();
    refreshMembers();
    refreshVipDecorations();
    syncPushSubscriptionToAccount();
    scrollToBottom(false);
    els.input.focus();
    scheduleReadReport(1200, false);
  });

  source.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    appendMessage(msg, true);
  });

  // 表情回应：reactions 是该消息的最新全量
  source.addEventListener('reaction', (event) => {
    let data = null;
    try {
      data = JSON.parse(event.data);
    } catch {
      return;
    }
    if (!data || !data.messageId) return;
    if (data.by && me.name && normalizeNameKey(data.by) === normalizeNameKey(me.name)) {
      const key = `${data.messageId}|${data.emoji}`;
      if (data.added) myReactions.add(key);
      else myReactions.delete(key);
    }
    applyReactions(data.messageId, data.reactions);
  });

  // 已读进度：某个同学读到了 at 这个时间
  source.addEventListener('read', (event) => {
    let data = null;
    try {
      data = JSON.parse(event.data);
    } catch {
      return;
    }
    if (!data || !data.name) return;
    setReadEntry(data.name, data.at);
    refreshReadCounts();
  });

  // 置顶公告：管理员设置 / 取消置顶
  source.addEventListener('pinnedNotice', (event) => {
    let data = null;
    try {
      data = JSON.parse(event.data);
    } catch {
      return;
    }
    if (!data) return;
    const text = String(data.text || '');
    setPinnedNotice({
      text,
      by: text && text === pinnedNotice.text ? pinnedNotice.by : '',
      at: Date.now(),
    });
  });

  // @全体成员：管理员发出的公开消息（消息本身会另走 message 事件）
  source.addEventListener('atAll', (event) => {
    let data = null;
    try {
      data = JSON.parse(event.data);
    } catch {
      return;
    }
    if (!data) return;
    if (me.name && data.from && normalizeNameKey(data.from) === normalizeNameKey(me.name)) return;
    const text = `📢 ${data.from || t('管理员')} @全体成员：${String(data.text || '')}`;
    showAtAllBanner(text);
    toast(text);
    playNotifySound();
  });

  // 待办提醒（只推给本人）
  source.addEventListener('todoReminder', (event) => {
    let data = null;
    try {
      data = JSON.parse(event.data);
    } catch {
      return;
    }
    if (!data) return;
    const text = String(data.text || '').trim();
    if (text) toast(text);
    try {
      if (text && typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) {
        const notice = new Notification('五三待办提醒', {
          body: text,
          icon: '/branding/53-logo-icon.png',
          tag: `todo-${data.id || ''}`,
        });
        notice.onclick = () => {
          try {
            window.focus();
          } catch {
            // ignore
          }
        };
      }
    } catch {
      // 浏览器不支持系统通知时忽略（不会主动申请权限）
    }
  });

  // 班级共享任务：新建时如果指派给我或者没指派，就提示一下
  source.addEventListener('sharedTodo', (event) => {
    let data = null;
    try {
      data = JSON.parse(event.data);
    } catch {
      return;
    }
    if (!data || data.action !== 'created' || !data.task) return;
    const task = data.task;
    const assignee = String(task.assignee || '').trim();
    if (assignee && me.name && normalizeNameKey(assignee) !== normalizeNameKey(me.name)) return;
    toast(t('📋 新班级任务：{title}', { title: String(task.title || '') }));
  });

  source.addEventListener('privateMessage', (event) => {
    const msg = JSON.parse(event.data);
    addMyPrivateMessage(msg);
    appendPrivateMessage(msg, true);
    if (!els.privateChatPanel.hidden && privateChatPeer && (msg.from === privateChatPeer || msg.to === privateChatPeer)) {
      renderPrivateChatMessages();
    }
  });

  source.addEventListener('online', (event) => {
    const data = JSON.parse(event.data);
    renderOnline(data.names || []);
    refreshMembers();
  });

  source.addEventListener('avatar', (event) => {
    const data = JSON.parse(event.data);
    if (!data || !data.name) return;
    setAvatarForMember(data.name, data.avatar || '');
  });

  source.addEventListener('vip', (event) => {
    const data = JSON.parse(event.data);
    if (!data || !data.name) return;
    if (VIP_TIERS[data.tier]) vipTiers.set(data.name, data.tier);
    else vipTiers.delete(data.name);
    if (data.name === me.name && myVip && myVip.tier !== (data.tier || '')) {
      myVip.tier = data.tier || '';
      myVip.dailyCoins = myVip.tier ? tierDailyCoins(myVip.tier) : 20;
      updateVipUI();
    }
    renderOnline(currentOnlineNames);
    refreshMessageAvatars();
    refreshVipDecorations();
    if (privateChatPeer) applyAvatar(els.privateChatAvatar, privateChatPeer);
    if (els.vipModal && !els.vipModal.hidden) renderVipModal();
  });

  source.addEventListener('vipSelf', (event) => {
    const data = JSON.parse(event.data);
    if (data && data.vip) setMyVip(data.vip);
  });

  source.addEventListener('vipApplicationStatus', (event) => {
    let data = null;
    try {
      data = JSON.parse(event.data);
    } catch {
      return;
    }
    if (!data || data.name !== me.name || !VIP_TIERS[data.tier]) return;
    if (data.status === 'approved') {
      toast(t('VIP 申请已通过：{tier}', { tier: tierDisplayName(data.tier) }));
    } else if (data.status === 'rejected') {
      toast(t('VIP 申请未通过：{tier}，可以稍后再试。', { tier: tierDisplayName(data.tier) }));
    }
    refreshMyVip();
  });

  source.addEventListener('moderation', (event) => {
    const data = JSON.parse(event.data);
    setMuted(Boolean(data.muted));
    toast(data.muted ? t('你已被管理员禁言') : t('管理员已解除你的禁言'));
  });

  source.addEventListener('delete', (event) => {
    const data = JSON.parse(event.data);
    removeMessage(data.id);
    let notice = localizeMessage(data.notice || t('一条消息已被撤回'));
    const mine =
      (data.cid && data.cid === me.cid) ||
      (me.name && data.name && normalizeNameKey(data.name) === normalizeNameKey(me.name));
    if (mine) notice = t('你撤回了一条消息');
    addNotice(notice);
  });

  source.addEventListener('clear', (event) => {
    const data = JSON.parse(event.data);
    stopVoicePlayback();
    // 管理员清空只影响公开聊天记录，私聊卡片保留
    for (const row of [...els.messageList.children]) {
      if (row.classList && row.classList.contains('msg') && !row.classList.contains('private')) row.remove();
      else if (row.classList && row.classList.contains('sys-msg')) row.remove();
    }
    recallButtons.clear();
    closeReactionPicker();
    messageCache.clear();
    reactionsByMessage.clear();
    myReactions.clear();
    hideNewMsgButton();
    addNotice(localizeMessage(data.notice || t('管理员清空了聊天记录')));
    renderEmpty();
    scrollToBottom(false);
  });

  source.addEventListener('banned', (event) => {
    const data = JSON.parse(event.data);
    showBlocked('banned', data.reason);
  });

  source.addEventListener('kicked', (event) => {
    const data = JSON.parse(event.data);
    showBlocked('kicked', data.reason);
  });

  source.addEventListener('password_reset', (event) => {
    let reason = '你的密码已被管理员重置，请重新登录。';
    try {
      const data = JSON.parse(event.data);
      if (data && data.reason) reason = String(data.reason);
    } catch {
      // ignore malformed payload
    }
    leaveChat();
    showLanding();
    showAuth('login');
    els.loginError.textContent = localizeMessage(reason);
    els.loginError.hidden = false;
    toast(localizeMessage(reason));
  });

  source.addEventListener('callOffer', (event) => {
    try {
      handleCallOffer(JSON.parse(event.data));
    } catch {
      // ignore malformed payload
    }
  });

  source.addEventListener('callAnswer', (event) => {
    try {
      handleCallAnswer(JSON.parse(event.data));
    } catch {
      // ignore malformed payload
    }
  });

  source.addEventListener('callIce', (event) => {
    try {
      handleCallIce(JSON.parse(event.data));
    } catch {
      // ignore malformed payload
    }
  });

  source.addEventListener('callEnded', (event) => {
    try {
      handleCallEnded(JSON.parse(event.data));
    } catch {
      // ignore malformed payload
    }
  });

  source.onopen = () => {
    // 真正连上的标志是收到 init 事件
    if (!connected) els.connText.textContent = t('同步中…');
  };

  source.onerror = async () => {
    if (blocked) return;
    setConnected(false, 'reconnecting');
    if (authRechecking) return;
    authRechecking = true;
    try {
      const response = await fetch('/api/auth/me', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!data.authenticated) {
        leaveChat();
        showLanding();
        toast(t('登录状态已失效，请重新 Log in'));
      }
    } catch {
      // 服务器暂时连不上时保留“重连中”，浏览器会自动重试
    } finally {
      authRechecking = false;
    }
  };
}

// ---------- 单文件本地预览模式 ----------
function localLoadHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_HISTORY_KEY) || '[]');
    return Array.isArray(parsed)
      ? parsed
          .filter(
            (m) =>
              m &&
              typeof m.id === 'string' &&
              typeof m.name === 'string' &&
              typeof m.text === 'string' &&
              typeof m.time === 'number',
          )
          .slice(-300)
      : [];
  } catch {
    return [];
  }
}

function localSaveHistory(list) {
  try {
    localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(list.slice(-300)));
  } catch {
    // 浏览器禁用本地存储时，只在当前标签页保留，不影响实时预览
  }
}

function localOnlineNames() {
  const names = new Set();
  for (const peer of localPeers.values()) names.add(peer.name);
  names.add(me.name);
  return [...names];
}

function localRenderOnline() {
  renderOnline(localOnlineNames());
}

function localMakeId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function localSend(data) {
  if (!me.cid) return;
  const payload = { ...data, cid: me.cid, sig: localMakeId() };
  if (localChannel) {
    try {
      localChannel.postMessage(payload);
    } catch {
      // ignore
    }
  }
  // 同时写一份到 localStorage，用 storage 事件兜底：
  // 有些浏览器在 file:// 下不允许使用 BroadcastChannel
  try {
    localStorage.setItem(LOCAL_SIGNAL_KEY, JSON.stringify({ sender: me.cid, data: payload }));
  } catch {
    // ignore
  }
}

function cleanupLocal() {
  if (localActive && IS_LOCAL) localSend({ type: 'bye' });
  localActive = false;
  if (localHeartbeat) {
    clearInterval(localHeartbeat);
    localHeartbeat = null;
  }
  if (localChannel) {
    try {
      localChannel.close();
    } catch {
      // ignore
    }
    localChannel = null;
  }
  localPeers = new Map();
  localSeenSignals = new Set();
}

function pruneLocalPeers() {
  const now = Date.now();
  let changed = false;
  for (const [cid, peer] of localPeers) {
    if (now - peer.lastSeen > 15000) {
      localPeers.delete(cid);
      changed = true;
    }
  }
  if (changed) localRenderOnline();
}

function localHandleMessage(event) {
  const data = event.data;
  if (!data || typeof data !== 'object' || data.cid === me.cid) return;
  if (data.sig) {
    if (localSeenSignals.has(data.sig)) return;
    localSeenSignals.add(data.sig);
    if (localSeenSignals.size > 500) localSeenSignals = new Set();
  }

  if (data.type === 'hello') {
    if (!data.name) return;
    localPeers.set(data.cid, { name: data.name, lastSeen: Date.now() });
    localRenderOnline();
    localSend({ type: 'here', name: me.name });
  } else if (data.type === 'here') {
    if (!data.name) return;
    localPeers.set(data.cid, { name: data.name, lastSeen: Date.now() });
    localRenderOnline();
  } else if (data.type === 'ping') {
    if (!data.name) return;
    const existed = localPeers.has(data.cid);
    localPeers.set(data.cid, { name: data.name, lastSeen: Date.now() });
    // 休眠标签页的定时器可能被浏览器降速，重新出现时补一下在线名单
    if (!existed) localRenderOnline();
  } else if (data.type === 'bye') {
    if (localPeers.delete(data.cid)) localRenderOnline();
  } else if (data.type === 'message' && data.message) {
    appendMessage(data.message, true);
  } else if (data.type === 'recall' && data.id) {
    removeMessage(data.id);
    addNotice(t('{name} 撤回了一条消息', { name: data.name || t('一位同学') }));
  }
}

function connectLocal() {
  setMuted(false);
  seenIds = new Set();
  recallButtons.clear();
  els.messageList.innerHTML = '';
  localLoadHistory().forEach((msg) => appendMessage(msg, false));
  localRenderOnline();
  renderEmpty();
  setConnected(true);
  els.connText.textContent = t('本地预览');
  els.chatSub.textContent = t('同一浏览器多开标签页即可互聊');
  els.demoBanner.hidden = false;
  scrollToBottom(false);
  els.input.focus();

  localActive = true;
  try {
    localChannel = new BroadcastChannel(LOCAL_CHANNEL_NAME);
    localChannel.onmessage = localHandleMessage;
  } catch {
    // 某些浏览器在 file:// 下不允许 BroadcastChannel，用 localStorage 信号兜底
    localChannel = null;
  }
  localSend({ type: 'hello', name: me.name });
  localHeartbeat = setInterval(() => {
    localSend({ type: 'ping', name: me.name });
    pruneLocalPeers();
  }, 5000);
}

function sendLocalMessage(text) {
  const message = { id: localMakeId(), name: me.name, cid: me.cid, uid: me.uid, text, time: Date.now() };
  const history = localLoadHistory();
  history.push(message);
  localSaveHistory(history);
  appendMessage(message, true);
  localSend({ type: 'message', message });
}

function normalizeFilterText(value) {
  const leet = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i' };
  return [...String(value ?? '').normalize('NFKC').toLowerCase()]
    .filter((ch) => !/[\u200B-\u200D\uFEFF\u00AD]/.test(ch))
    .map((ch) => leet[ch] || ch)
    .join('');
}

// 单文件预览版内嵌了屏蔽词表；服务器模式由服务器检查和拦截
function findBlockedTermLocal(text) {
  const terms = Array.isArray(window.__G53_BLOCKED_TERMS__) ? window.__G53_BLOCKED_TERMS__ : [];
  if (terms.length === 0) return '';
  const normalized = normalizeFilterText(text);
  const compact = normalized.replace(/[^\p{L}\p{N}]/gu, '');
  const spaced = normalized.replace(/[^a-z0-9]+/g, ' ').trim();
  for (const rawTerm of terms) {
    const term = normalizeFilterText(rawTerm).trim();
    if (!term) continue;
    if (/[^a-z0-9\s]/.test(term)) {
      const value = term.replace(/[^\p{L}\p{N}]/gu, '');
      if (value && compact.includes(value)) return rawTerm;
    } else {
      const letters = term.replace(/[^a-z0-9]/g, '');
      if (!letters) continue;
      const pattern = [...letters].join('\\s*');
      if (new RegExp(`(?<![a-z0-9])${pattern}(?![a-z0-9])`).test(spaced)) return rawTerm;
    }
  }
  return '';
}

// ---------- 私聊：输入 @ 选择在线同学 ----------
function hideMentionPicker() {
  mentionState = null;
  if (els.mentionPicker) {
    els.mentionPicker.hidden = true;
    els.mentionPicker.innerHTML = '';
  }
}

function getMentionContext() {
  if (IS_LOCAL || els.input.disabled) return null;
  const input = els.input;
  const pos = input.selectionStart ?? input.value.length;
  const before = input.value.slice(0, pos);
  const at = before.lastIndexOf('@');
  if (at === -1) return null;
  if (at > 0 && !/\s/.test(before[at - 1])) return null;
  const query = before.slice(at + 1);
  if (!/^[A-Za-z\u3400-\u9fff ]*$/.test(query)) return null;
  return { at, pos, query };
}

function renderMentionPicker() {
  if (!mentionState) return;
  els.mentionPicker.innerHTML = '';
  const title = document.createElement('div');
  title.className = 'mention-title';
  title.textContent = t('选择要私聊的同学：');
  els.mentionPicker.appendChild(title);
  mentionState.candidates.forEach((name, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mention-item' + (index === mentionState.activeIndex ? ' active' : '');
    const label = document.createElement('span');
    label.textContent = '@' + name;
    const tag = document.createElement('span');
    tag.className = 'mention-tag';
    tag.textContent = currentOnlineNames.includes(name) ? t('在线 · 私聊') : t('离线 · 私聊');
    btn.append(label, tag);
    btn.addEventListener('click', () => selectMention(name));
    els.mentionPicker.appendChild(btn);
  });
  els.mentionPicker.hidden = false;
}

function updateMentionPicker() {
  const ctx = getMentionContext();
  if (!ctx) {
    hideMentionPicker();
    return;
  }
  const query = normalizeNameKey(ctx.query);
  const pool =
    members.length > 0
      ? members.filter((m) => m.registered && m.name !== me.name).map((m) => m.name)
      : currentOnlineNames.filter((name) => name !== me.name);
  const candidates = pool.filter((name) => !query || normalizeNameKey(name).startsWith(query));
  if (candidates.length === 0) {
    hideMentionPicker();
    return;
  }
  mentionState = { ...ctx, candidates, activeIndex: 0 };
  renderMentionPicker();
}

function selectMention(name) {
  if (!mentionState) return;
  const input = els.input;
  const { at, pos } = mentionState;
  const value = input.value;
  const inserted = `@${name} `;
  input.value = value.slice(0, at) + inserted + value.slice(pos);
  const newPos = at + inserted.length;
  input.focus();
  input.setSelectionRange(newPos, newPos);
  hideMentionPicker();
  autoGrow();
  updateSendButton();
}

// ---------- 自定义头像 ----------
function refreshMessageAvatars() {
  for (const row of els.messageList.children) {
    const name = row.dataset && row.dataset.avatarName;
    if (!name) continue;
    const avatar = row.children && row.children[0];
    if (avatar) applyAvatar(avatar, name);
  }
}

function refreshAllAvatarViews() {
  updateMeUI();
  renderOnline(currentOnlineNames);
  refreshMessageAvatars();
  if (privateChatPeer) applyAvatar(els.privateChatAvatar, privateChatPeer);
}

function setAvatarForMember(name, avatar) {
  const value = typeof avatar === 'string' ? avatar : '';
  const member = members.find((entry) => entry.name === name);
  if (!member && name !== me.name) return;
  if (member) member.avatar = value;
  if (name === me.name) me.avatar = value;
  refreshAllAvatarViews();
}

function updateAvatarControls() {
  if (!els.avatarEditBtn) return;
  const busy = avatarBusy;
  const label = busy ? t('正在更换头像…') : t('点击更换头像');
  els.avatarEditBtn.disabled = busy || IS_LOCAL;
  els.avatarEditBtn.title = label;
  els.avatarEditBtn.setAttribute('aria-label', label);
  els.avatarEditBtn.classList.toggle('busy', busy);
  if (els.avatarFileInput) els.avatarFileInput.disabled = busy || IS_LOCAL;
  if (els.avatarRemoveBtn) {
    els.avatarRemoveBtn.hidden = IS_LOCAL || !me.avatar || busy;
    els.avatarRemoveBtn.disabled = busy;
  }
}

function openAvatarPicker() {
  if (IS_LOCAL || avatarBusy) return;
  // 先清空，保证连续两次选同一张图片也能触发 change
  els.avatarFileInput.value = '';
  els.avatarFileInput.click();
}

function loadAvatarImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = window.URL.createObjectURL(file);
    const img = new window.Image();
    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      window.URL.revokeObjectURL(objectUrl);
    };
    img.onload = () => {
      cleanup();
      resolve(img);
    };
    img.onerror = () => {
      cleanup();
      reject(new Error(t('这张图片打不开，请换一张 JPG、PNG、WebP 或 GIF 图片')));
    };
    img.src = objectUrl;
  });
}

async function prepareAvatarFile(file) {
  if (!file) throw new Error(t('没有选择图片'));
  if (!AVATAR_TYPES.includes(String(file.type || '').toLowerCase())) {
    throw new Error(t('请选择 JPG、PNG、WebP 或 GIF 图片'));
  }
  if (file.size > AVATAR_MAX_FILE_BYTES) {
    throw new Error(t('图片太大了，请选 8 MB 以内的图片'));
  }
  const img = await loadAvatarImage(file);
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  if (!width || !height) throw new Error(t('这张图片的尺寸不对，请换一张试试'));
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(t('这个浏览器暂时不能处理头像，请换一个浏览器试试'));
  const side = Math.min(width, height);
  const sx = (width - side) / 2;
  const sy = (height - side) / 2;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  let dataUrl = canvas.toDataURL('image/webp', 0.86);
  if (!dataUrl.startsWith('data:image/webp;base64,')) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.86);
  }
  if (!/^data:image\/(webp|jpeg);base64,/.test(dataUrl)) {
    throw new Error(t('头像处理失败，请换一张图片试试'));
  }
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  if (base64.length > Math.ceil(AVATAR_MAX_BYTES / 3) * 4) {
    throw new Error(t('处理后的头像还是太大，请换一张更小的图片'));
  }
  return dataUrl;
}

async function handleAvatarFile(file) {
  if (!file || avatarBusy) return;
  const uploaderName = me.name;
  const seq = ++avatarRequestSeq;
  avatarBusy = true;
  updateAvatarControls();
  try {
    const prepared = await prepareAvatarFile(file);
    const response = await fetch('/api/profile/avatar', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: prepared }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(localizeMessage(data.error || t('头像没有更换成功，请再试一次')));
    if (me.name === uploaderName) {
      setAvatarForMember(uploaderName, data.avatar || '');
      toast(t('已更换头像'));
    }
  } catch (error) {
    if (me.name === uploaderName) {
      toast(localizeMessage(avatarRequestError(error, t('连接不上服务器，头像没有更换成功，请稍后再试'))));
    }
  } finally {
    if (seq === avatarRequestSeq) {
      avatarBusy = false;
      els.avatarFileInput.value = '';
      updateAvatarControls();
    }
  }
}

function avatarRequestError(error, fallback) {
  const message = String((error && error.message) || '');
  if (!message || /failed to fetch|networkerror|load failed/i.test(message)) return fallback;
  return message;
}

async function removeAvatar() {
  if (!me.avatar || avatarBusy) return;
  const removerName = me.name;
  const seq = ++avatarRequestSeq;
  avatarBusy = true;
  updateAvatarControls();
  try {
    const response = await fetch('/api/profile/avatar', { method: 'DELETE' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(localizeMessage(data.error || t('头像没有移除成功，请再试一次')));
    if (me.name === removerName) {
      setAvatarForMember(removerName, '');
      toast(t('已移除自定义头像'));
    }
  } catch (error) {
    if (me.name === removerName) {
      toast(localizeMessage(avatarRequestError(error, t('连接不上服务器，头像没有移除成功，请稍后再试'))));
    }
  } finally {
    if (seq === avatarRequestSeq) {
      avatarBusy = false;
      updateAvatarControls();
    }
  }
}

// ============================================================
// 聊天增强（前端）：置顶公告 / 回复引用 / 表情回应 / 搜索 / 已读 / @全体成员
// 这些功能都依赖服务端接口，IS_LOCAL（单文件本地预览）时全部优雅跳过。
// ============================================================

// ---------- 置顶公告 ----------
function hashPinnedText(text) {
  const value = String(text ?? '');
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) hash = ((hash << 5) + hash + value.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}

function pinnedDismissKey(text) {
  return `g5-3-pinned-dismissed:${hashPinnedText(text)}`;
}

function isPinnedNoticeDismissed(text) {
  if (!text) return false;
  if (pinnedNoticeDismissedText && pinnedNoticeDismissedText === text) return true;
  try {
    return sessionStorage.getItem(pinnedDismissKey(text)) === '1';
  } catch {
    return false;
  }
}

function renderPinnedNotice() {
  const box = els.pinnedNotice;
  if (!box) return;
  const text = String((pinnedNotice && pinnedNotice.text) || '').trim();
  const by = String((pinnedNotice && pinnedNotice.by) || '').trim();
  if (!text || isPinnedNoticeDismissed(text)) {
    box.hidden = true;
    return;
  }
  if (els.pinnedNoticeText) els.pinnedNoticeText.textContent = text; // 只用 textContent，公告内容不会变成 HTML
  if (els.pinnedNoticeBy) els.pinnedNoticeBy.textContent = `— ${by || t('管理员')}`;
  box.hidden = false;
}

function setPinnedNotice(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  pinnedNotice = {
    text: String(source.text || ''),
    by: String(source.by || ''),
    at: Number(source.at) || 0,
  };
  renderPinnedNotice();
}

function dismissPinnedNotice() {
  const text = String((pinnedNotice && pinnedNotice.text) || '').trim();
  if (text) {
    pinnedNoticeDismissedText = text;
    try {
      sessionStorage.setItem(pinnedDismissKey(text), '1');
    } catch {
      // 浏览器禁用 sessionStorage 时只用内存里的标记
    }
  }
  renderPinnedNotice();
}

// ---------- 回复引用 ----------
function replySummaryOf(msg) {
  const raw = String((msg && msg.text) ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (raw.length <= 120) return raw;
  return `${raw.slice(0, 120)}…`;
}

function buildQuoteBlock(msg) {
  const quote = document.createElement('div');
  quote.className = 'msg-quote';
  const label = document.createElement('span');
  label.className = 'msg-quote-label';
  label.textContent = `↪ 回复 @${msg.replyName || t('同学')}`;
  const text = document.createElement('span');
  text.className = 'msg-quote-text';
  text.textContent = `：${msg.replyText || ''}`;
  quote.append(label, text);
  return quote;
}

function renderReplyPreview() {
  if (!els.replyPreview) return;
  if (!replyTarget) {
    els.replyPreview.hidden = true;
    if (els.replyPreviewText) els.replyPreviewText.textContent = '';
    return;
  }
  if (els.replyPreviewText) {
    els.replyPreviewText.textContent = t('回复 @{name}：{text}', {
      name: replyTarget.name,
      text: replyTarget.text || '…',
    });
  }
  els.replyPreview.hidden = false;
}

function setReplyTarget(target) {
  replyTarget =
    target && target.id
      ? {
          id: String(target.id),
          name: String(target.name || t('同学')),
          text: replySummaryOf({ text: target.text }),
        }
      : null;
  renderReplyPreview();
  if (replyTarget && els.input && !els.input.disabled) els.input.focus();
}

function clearReplyTarget() {
  if (!replyTarget && (!els.replyPreview || els.replyPreview.hidden)) return;
  replyTarget = null;
  renderReplyPreview();
}

function beginReplyTo(msg) {
  if (!msg || !msg.id) return;
  if (IS_LOCAL) {
    toast(t('本地预览模式暂不支持回复引用'));
    return;
  }
  setReplyTarget({ id: msg.id, name: msg.name || t('同学'), text: msg.text || '' });
}

// ---------- 表情回应 ----------
function directChildByClass(parent, className) {
  if (!parent) return null;
  for (const child of parent.children) {
    if (child.classList && child.classList.contains(className)) return child;
  }
  return null;
}

function cleanReactionList(list) {
  return (Array.isArray(list) ? list : [])
    .filter((item) => item && item.emoji && Number(item.count) > 0)
    .map((item) => ({
      emoji: String(item.emoji),
      count: Number(item.count) || 0,
      names: Array.isArray(item.names) ? item.names.map((name) => String(name)).filter(Boolean) : [],
    }));
}

function reactionsForMessage(messageId) {
  const list = reactionsByMessage.get(messageId);
  return Array.isArray(list) ? list : [];
}

function isMyReaction(messageId, emoji) {
  return myReactions.has(`${messageId}|${emoji}`);
}

function reactionNamesTitle(item) {
  const names = Array.isArray(item.names) ? item.names.filter(Boolean) : [];
  const label = names.slice(0, 8).join('、');
  if (!label) return t('{emoji} 回应', { emoji: item.emoji });
  return item.count > names.length ? `${label} 等 ${item.count} 人` : label;
}

function findMessageRow(id) {
  if (!id) return null;
  for (const row of els.messageList.children) {
    if (row.dataset && row.dataset.id === id) return row;
  }
  return null;
}

function closeReactionPicker() {
  if (reactionPicker && reactionPicker.el && reactionPicker.el.parentNode) {
    reactionPicker.el.parentNode.removeChild(reactionPicker.el);
  }
  reactionPicker = null;
  reactionPickerFor = '';
  for (const btn of els.messageList.querySelectorAll('.msg-react-add')) {
    btn.setAttribute('aria-expanded', 'false');
  }
}

function toggleReactionPicker(messageId, body) {
  if (reactionPickerFor === messageId) {
    closeReactionPicker();
    return;
  }
  closeReactionPicker();
  const zone = directChildByClass(body, 'msg-reactions');
  if (!zone) return;
  const picker = document.createElement('div');
  picker.className = 'reaction-picker';
  picker.setAttribute('role', 'group');
  picker.setAttribute('aria-label', t('选择表情回应'));
  for (const emoji of REACTION_EMOJIS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'reaction-picker-btn' + (isMyReaction(messageId, emoji) ? ' is-mine' : '');
    btn.textContent = emoji;
    btn.title = t('回应 {emoji}', { emoji });
    btn.setAttribute('aria-label', t('回应 {emoji}', { emoji }));
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      closeReactionPicker();
      toggleReaction(messageId, emoji);
    });
    picker.appendChild(btn);
  }
  picker.addEventListener('click', (event) => event.stopPropagation());
  zone.appendChild(picker);
  reactionPicker = { el: picker, messageId };
  reactionPickerFor = messageId;
  const addBtn = zone.querySelector('.msg-react-add');
  if (addBtn) addBtn.setAttribute('aria-expanded', 'true');
}

// 在消息气泡下方渲染 / 刷新回应区（.msg-reactions）
function renderMessageReactions(body, messageId) {
  if (!body || !messageId) return;
  if (reactionPickerFor === messageId) closeReactionPicker();
  let zone = directChildByClass(body, 'msg-reactions');
  if (!zone) {
    zone = document.createElement('div');
    zone.className = 'msg-reactions';
    const actions = directChildByClass(body, 'msg-actions');
    if (actions) body.insertBefore(zone, actions);
    else body.appendChild(zone);
  }
  zone.textContent = '';
  for (const item of reactionsForMessage(messageId)) {
    const mine = isMyReaction(messageId, item.emoji);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'reaction-chip' + (mine ? ' is-mine' : '');
    chip.dataset.emoji = item.emoji;
    chip.title = reactionNamesTitle(item);
    chip.setAttribute('aria-pressed', String(mine));
    const emojiEl = document.createElement('span');
    emojiEl.className = 'reaction-emoji';
    emojiEl.textContent = item.emoji;
    const countEl = document.createElement('span');
    countEl.className = 'reaction-count';
    countEl.textContent = String(item.count);
    chip.append(emojiEl, countEl);
    chip.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleReaction(messageId, item.emoji);
    });
    zone.appendChild(chip);
  }
  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'msg-react-add';
  addBtn.textContent = '＋';
  addBtn.title = t('添加表情回应');
  addBtn.setAttribute('aria-label', t('添加表情回应'));
  addBtn.setAttribute('aria-haspopup', 'true');
  addBtn.setAttribute('aria-expanded', String(reactionPickerFor === messageId));
  addBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleReactionPicker(messageId, body);
  });
  zone.appendChild(addBtn);
}

function applyReactions(messageId, list) {
  if (!messageId) return;
  const clean = cleanReactionList(list);
  if (clean.length) reactionsByMessage.set(messageId, clean);
  else reactionsByMessage.delete(messageId);
  const cached = messageCache.get(messageId);
  if (cached) cached.reactions = clean;
  const row = findMessageRow(messageId);
  if (row) renderMessageReactions(row.querySelector('.msg-body'), messageId);
}

async function toggleReaction(messageId, emoji) {
  if (IS_LOCAL || !messageId || !emoji) return;
  const key = `${messageId}|${emoji}`;
  if (reactionBusy.has(key)) return;
  reactionBusy.add(key);
  try {
    const response = await fetch(`/api/messages/${encodeURIComponent(messageId)}/react`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emoji }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(localizeMessage(data.error || t('回应没有成功，请稍后再试')));
    if (data.reacted) myReactions.add(key);
    else myReactions.delete(key);
    if (Array.isArray(data.reactions)) applyReactions(messageId, data.reactions);
  } catch (error) {
    toast(localizeMessage(error.message || t('回应没有成功，请稍后再试')));
  } finally {
    reactionBusy.delete(key);
  }
}

// ---------- 已读进度（近似） ----------
function loadReads(list) {
  reads = new Map();
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || !item.name) continue;
    const key = normalizeNameKey(item.name);
    const time = Number(item.at) || 0;
    if (!key || !time) continue;
    const existing = reads.get(key);
    if (existing && existing.at >= time) continue;
    reads.set(key, { name: String(item.name), at: time });
  }
  refreshReadCounts();
}

function setReadEntry(name, at) {
  const key = normalizeNameKey(name);
  const time = Number(at) || 0;
  if (!key || !time) return;
  const existing = reads.get(key);
  if (existing && existing.at >= time) return;
  reads.set(key, { name: String(name), at: time });
}

// N = 除自己以外，已读时间 >= 这条消息时间的同学数
function readCountFor(time) {
  const stamp = Number(time) || 0;
  if (!stamp || !me.name) return 0;
  const selfKey = normalizeNameKey(me.name);
  let count = 0;
  for (const [key, entry] of reads) {
    if (key === selfKey) continue;
    if (entry && entry.at >= stamp) count += 1;
  }
  return count;
}

function updateReadBadge(body, time) {
  if (!body) return;
  const count = readCountFor(time);
  let badge = directChildByClass(body, 'msg-read');
  if (count <= 0) {
    if (badge) badge.remove();
    return;
  }
  if (!badge) {
    badge = document.createElement('span');
    badge.className = 'msg-read is-read';
    body.appendChild(badge);
  }
  badge.textContent = t('已读 {count}', { count });
}

function refreshReadCounts() {
  for (const row of els.messageList.children) {
    if (!row.classList || !row.classList.contains('msg')) continue;
    if (row.classList.contains('private') || !row.classList.contains('mine')) continue;
    const id = row.dataset && row.dataset.id;
    const msg = id ? messageCache.get(id) : null;
    if (!msg) continue;
    updateReadBadge(row.querySelector('.msg-body'), msg.time);
  }
}

function readReportAllowed() {
  if (IS_LOCAL || !connected || !me.name) return false;
  if (document.visibilityState !== 'visible') return false;
  if (typeof document.hasFocus === 'function' && !document.hasFocus()) return false;
  return true;
}

async function postReadNow(force) {
  if (!readReportAllowed() || readReportBusy) return;
  const now = Date.now();
  if (!force && now - lastReadReportAt < READ_REPORT_MIN_GAP_MS) return;
  readReportBusy = true;
  lastReadReportAt = now;
  try {
    await fetch('/api/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
  } catch {
    // 已读进度只是锦上添花，网络抖动时静默忽略
  } finally {
    readReportBusy = false;
  }
}

function scheduleReadReport(delay, force) {
  if (IS_LOCAL || !connected || !me.name) return;
  if (readReportTimer) clearTimeout(readReportTimer);
  readReportTimer = setTimeout(() => {
    readReportTimer = null;
    postReadNow(Boolean(force));
  }, Math.max(0, Number(delay) || 0));
}

// ---------- 搜索聊天记录 ----------
function setSearchPanelOpen(open) {
  if (!els.chatSearch) return;
  const next = Boolean(open) && !IS_LOCAL;
  els.chatSearch.hidden = !next;
  if (els.chatSearchBtn) {
    els.chatSearchBtn.setAttribute('aria-expanded', String(next));
    els.chatSearchBtn.classList.toggle('is-active', next);
  }
  if (next) {
    setTimeout(() => {
      if (els.chatSearchInput) els.chatSearchInput.focus();
    }, 30);
    if (els.chatSearchInput && els.chatSearchInput.value.trim()) scheduleSearch();
  }
}

function scheduleSearch() {
  if (!els.chatSearchInput) return;
  clearTimeout(searchTimer);
  const query = els.chatSearchInput.value.trim();
  if (!query) {
    searchRequestSeq += 1;
    renderSearchResults([], '', '');
    return;
  }
  searchTimer = setTimeout(() => {
    searchTimer = null;
    runSearch(query);
  }, 300);
}

async function runSearch(rawQuery) {
  const query = String(rawQuery ?? '').trim();
  if (!query || IS_LOCAL) return;
  const seq = ++searchRequestSeq;
  try {
    const response = await fetch(`/api/messages/search?q=${encodeURIComponent(query)}`, { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (seq !== searchRequestSeq) return;
    if (!response.ok) throw new Error(localizeMessage(data.error || t('搜索失败，请稍后再试')));
    renderSearchResults(Array.isArray(data.results) ? data.results : [], query, '');
  } catch (error) {
    if (seq !== searchRequestSeq) return;
    renderSearchResults([], query, localizeMessage(error.message || t('搜索失败，请稍后再试')));
  }
}

// 结果全部用 createElement + textContent 构建，用户文本不会进入 innerHTML
function renderSearchResults(results, query, errorText) {
  const box = els.chatSearchResults;
  if (!box) return;
  box.textContent = '';
  if (errorText) {
    const failed = document.createElement('p');
    failed.className = 'search-empty';
    failed.textContent = errorText;
    box.appendChild(failed);
    return;
  }
  if (!query) {
    const hint = document.createElement('p');
    hint.className = 'search-empty';
    hint.textContent = t('输入关键词，搜索最近 300 条公开聊天记录');
    box.appendChild(hint);
    return;
  }
  if (!results.length) {
    const empty = document.createElement('p');
    empty.className = 'search-empty';
    empty.textContent = t('没有找到和「{query}」有关的消息', { query });
    box.appendChild(empty);
    return;
  }
  for (const item of results) {
    if (!item || !item.id) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'search-result';
    btn.dataset.id = String(item.id);
    const time = document.createElement('span');
    time.className = 'search-result-time';
    time.textContent = formatTime(item.time);
    const name = document.createElement('span');
    name.className = 'search-result-name';
    name.textContent = String(item.name || '');
    const text = document.createElement('span');
    text.className = 'search-result-text';
    text.textContent = String(item.text || '');
    btn.append(time, name, text);
    box.appendChild(btn);
  }
}

function jumpToSearchResult(id) {
  if (!id) return;
  const row = findMessageRow(id);
  if (!row) {
    toast(t('这条消息不在当前加载的记录里'));
    return;
  }
  try {
    row.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  } catch {
    row.scrollIntoView();
  }
  row.classList.remove('search-flash');
  void row.offsetWidth; // 强制回流，让高亮动画能重新播放
  row.classList.add('search-flash');
  setTimeout(() => row.classList.remove('search-flash'), 1800);
}

// ---------- @全体成员 横幅 ----------
function showAtAllBanner(text) {
  if (!els.atAllBanner) return;
  els.atAllBanner.textContent = text;
  els.atAllBanner.hidden = false;
  clearTimeout(atAllTimer);
  atAllTimer = setTimeout(() => {
    if (els.atAllBanner) els.atAllBanner.hidden = true;
  }, 10000);
}

function hideAtAllBanner() {
  clearTimeout(atAllTimer);
  if (els.atAllBanner) els.atAllBanner.hidden = true;
}

// 离开聊天 / 退出登录时把聊天增强的本地状态清干净
function resetChatExtras() {
  clearReplyTarget();
  closeReactionPicker();
  setSearchPanelOpen(false);
  hideAtAllBanner();
  pinnedNotice = { text: '', by: '', at: 0 };
  renderPinnedNotice();
  reads = new Map();
  messageCache = new Map();
  reactionsByMessage = new Map();
  myReactions = new Set();
  reactionBusy = new Set();
}

// ---------- 发送消息 ----------
async function sendMessage() {
  if (!connected || sending || muted) return;
  const text = els.input.value.replace(/\r\n/g, '\n').trim();
  if (!text) {
    els.input.focus();
    return;
  }
  if (text.length > MAX_TEXT_LENGTH) {
    toast(t('消息太长啦，最多 {max} 个字', { max: MAX_TEXT_LENGTH }));
    return;
  }

  if (IS_LOCAL) {
    if (findBlockedTermLocal(text)) {
      toast(t('你的消息里有不文明的用语，请换一种说法再发～'));
      return;
    }
    sendLocalMessage(text);
    els.input.value = '';
    autoGrow();
    els.input.focus();
    els.emojiPanel.hidden = true;
    hideMentionPicker();
    updateSendButton();
    return;
  }

  sending = true;
  updateSendButton();
  try {
    const payload = { cid: me.cid, text };
    // 回复引用只针对公开消息；私聊（@同学）时服务端会忽略 replyTo
    if (replyTarget && replyTarget.id) payload.replyTo = replyTarget.id;
    const response = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    // 202 + aiPending：小 AI 在群里接下了这个问题，不算失败
    if (response.status === 202 && data && data.aiPending) {
      els.input.value = '';
      autoGrow();
      els.input.focus();
      els.emojiPanel.hidden = true;
      hideMentionPicker();
      clearReplyTarget();
      toast(t('🤖 小 AI 正在思考，马上回复…'));
      return;
    }
    if (!response.ok) throw new Error(localizeMessage(data.error || t('消息没发出去，再试一次吧')));
    els.input.value = '';
    autoGrow();
    els.input.focus();
    els.emojiPanel.hidden = true;
    hideMentionPicker();
    clearReplyTarget();
  } catch (error) {
    const message = localizeMessage(error.message || t('发送失败，请检查网络'));
    if (message.includes('禁言') || /\bmuted\b/i.test(message)) setMuted(true);
    toast(message);
  } finally {
    sending = false;
    updateSendButton();
  }
}

// ---------- 输入框 ----------
function autoGrow() {
  els.input.style.height = 'auto';
  els.input.style.height = `${Math.min(els.input.scrollHeight, 120)}px`;
}

function buildEmojiPanel() {
  els.emojiPanel.innerHTML = '';
  for (const emoji of EMOJIS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = emoji;
    btn.setAttribute('aria-label', t('插入表情 {emoji}', { emoji }));
    btn.addEventListener('click', () => insertEmoji(emoji));
    els.emojiPanel.appendChild(btn);
  }
}

function insertEmoji(emoji) {
  const input = els.input;
  if (input.disabled) return;
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? input.value.length;
  if (input.value.length - (end - start) + emoji.length > MAX_TEXT_LENGTH) {
    toast(t('消息太长啦，最多 {max} 个字', { max: MAX_TEXT_LENGTH }));
    return;
  }
  input.value = input.value.slice(0, start) + emoji + input.value.slice(end);
  const pos = start + emoji.length;
  input.focus();
  input.setSelectionRange(pos, pos);
  autoGrow();
  updateSendButton();
}

// ---------- 侧边栏（手机端抽屉） ----------
function openSidebar() {
  els.sidebar.classList.add('open');
}

function closeSidebar() {
  els.sidebar.classList.remove('open');
}

// ---------- 昵称弹窗 ----------
function normalizeNameKey(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .normalize('NFKC')
    .toLowerCase();
}

function validateName(raw) {
  const name = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!name) return { error: t('请输入你的真实英文名') };
  if ([...name].length > MAX_NAME_LENGTH) {
    return { error: t('名字最多 {max} 个字符哦', { max: MAX_NAME_LENGTH }) };
  }
  return { name };
}

// 检查名字是否在班级名单里：服务器模式询问服务器；单文件预览使用内嵌名单
async function checkName(raw) {
  const basic = validateName(raw);
  if (basic.error) return { ok: false, error: basic.error };

  if (IS_LOCAL) {
    const list = Array.isArray(window.__G53_NAMELIST__) ? window.__G53_NAMELIST__ : [];
    if (list.length === 0) return { ok: true, name: basic.name };
    const key = normalizeNameKey(basic.name);
    const hit = list.find((item) => normalizeNameKey(item) === key);
    return hit
      ? { ok: true, name: String(hit).trim() }
      : { ok: false, error: t('这个名字不在班级名单里，请输入你真实的英文名。') };
  }

  try {
    const response = await fetch(`/api/name/check?name=${encodeURIComponent(basic.name)}`);
    // 兼容还没重启的旧服务器：没有名字检查接口时先按原方式进入
    if (response.status === 404) return { ok: true, name: basic.name };
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { ok: false, error: localizeMessage(data.error || t('名字检查失败，请稍后再试')) };
    }
    if (!data.allowed) {
      return {
        ok: false,
        error: localizeMessage(data.error || t('这个名字不在班级名单里，请输入你真实的英文名。')),
      };
    }
    return { ok: true, name: data.name || basic.name };
  } catch {
    return { ok: false, error: t('连接不上服务器，请确认聊天室服务器正在运行。') };
  }
}

function openNameModal(isChange) {
  els.nameModal.hidden = false;
  els.nameInput.value = isChange ? me.name : '';
  els.cancelNameBtn.hidden = !isChange;
  els.nameError.hidden = true;
  setTimeout(() => els.nameInput.focus(), 60);
}

async function handleNameSubmit(event) {
  event.preventDefault();
  if (nameSubmitting) return;
  const basic = validateName(els.nameInput.value);
  if (basic.error) {
    els.nameError.textContent = basic.error;
    els.nameError.hidden = false;
    return;
  }
  nameSubmitting = true;
  try {
    const result = await checkName(els.nameInput.value);
    if (!result.ok) {
      els.nameError.textContent = result.error;
      els.nameError.hidden = false;
      return;
    }
    const name = result.name;
    const changed = name !== me.name;
    sessionStorage.setItem(NAME_KEY, name);
    me.name = name;
    updateMeUI();
    els.nameModal.hidden = true;
    els.nameError.hidden = true;
    closeSidebar();
    if (changed || !connected) {
      connect();
    } else {
      setTimeout(() => els.input.focus(), 60);
    }
  } finally {
    nameSubmitting = false;
  }
}

// ---------- 学生账号：起始页 / Sign up / Log in / Logout ----------
function showLanding() {
  landingLoggedIn = false;
  closeVipModal();
  els.app.hidden = true;
  els.authView.hidden = true;
  els.landingView.hidden = false;
  els.nameModal.hidden = true;
  els.blockedModal.hidden = true;
  els.deleteAccountModal.hidden = true;
  els.emojiPanel.hidden = true;
  hideMentionPicker();
  closePrivateChat();
  closeSidebar();
  resetChatExtras();
  renderLandingAccount();
  renderLandingVipSummary();
  updateSettingsTriggers();
}

async function refreshSignupInfo() {
  if (IS_LOCAL) {
    signupInfo = { mode: 'open', requiresCode: false, requiresApproval: false };
    applySignupInfoUI();
    return;
  }
  try {
    const response = await fetch('/api/signup-info', { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (response.ok && data && data.ok) {
      signupInfo = {
        mode: ['open', 'code', 'approval'].includes(data.mode) ? data.mode : 'open',
        requiresCode: Boolean(data.requiresCode),
        requiresApproval: Boolean(data.requiresApproval),
      };
    } else {
      signupInfo = { mode: 'open', requiresCode: false, requiresApproval: false };
    }
  } catch {
    signupInfo = { mode: 'open', requiresCode: false, requiresApproval: false };
  }
  applySignupInfoUI();
}

function applySignupInfoUI() {
  if (!els.signupCodeField || !els.signupPolicyNote) return;
  els.signupCodeField.hidden = !signupInfo.requiresCode;
  els.signupPolicyNote.hidden = signupInfo.mode === 'open';
  els.signupPolicyNote.textContent = signupInfo.requiresApproval
    ? '提交注册申请后，需要管理员确认是你本人才能登录；请记住你设置的密码。'
    : signupInfo.requiresCode
      ? '注册需要填写管理员或老师告诉你的注册口令。'
      : '';
}

function showAuth(mode) {
  const isSignup = mode === 'signup';
  authMode = isSignup ? 'signup' : 'login';
  setAuthRole('user');
  els.app.hidden = true;
  els.landingView.hidden = true;
  els.authView.hidden = false;
  updateAuthHeading();
  els.signupForm.hidden = !isSignup;
  els.authLoginForm.hidden = isSignup;
  els.signupError.hidden = true;
  if (els.signupSuccess) els.signupSuccess.hidden = true;
  els.loginError.hidden = true;
  if (isSignup) {
    els.signupPassword.value = '';
    els.signupConfirm.value = '';
    if (els.signupCode) els.signupCode.value = '';
    refreshSignupInfo();
    setTimeout(() => els.signupName.focus(), 50);
  } else {
    els.loginPassword.value = '';
    setTimeout(() => els.loginName.focus(), 50);
  }
  updateSettingsTriggers();
}

async function enterChat(name, avatar = '', vip) {
  landingLoggedIn = false;
  me.name = name;
  me.avatar = avatar || '';
  if (vip !== undefined) setMyVip(vip);
  updateMeUI();
  els.app.hidden = false;
  els.landingView.hidden = true;
  els.authView.hidden = true;
  els.nameModal.hidden = true;
  els.blockedModal.hidden = true;
  els.changeNameBtn.hidden = true;
  els.logoutBtn.hidden = false;
  els.deleteAccountBtn.hidden = false;
  updateSettingsTriggers();
  connect();
}

// 登录 / 注册后先留在起始页：直接显示剩余的 五三币和可申请的 VIP 分类
function showLandingWithAccount(data) {
  landingLoggedIn = true;
  closeVipModal();
  me.name = data.name || '';
  me.avatar = data.avatar || '';
  setMyVip(data.vip);
  els.app.hidden = true;
  els.authView.hidden = true;
  els.landingView.hidden = false;
  els.nameModal.hidden = true;
  els.blockedModal.hidden = true;
  els.deleteAccountModal.hidden = true;
  els.emojiPanel.hidden = true;
  hideMentionPicker();
  closePrivateChat();
  closeSidebar();
  updateMeUI();
  updateSettingsTriggers();
}

// 从聊天室返回起始页（保持登录）：仍然能看到自己的 五三币余额与 VIP 分类
function goHome() {
  if (IS_LOCAL || !me.name || !myVip) {
    showLanding();
    return;
  }
  closeVipModal();
  if (source) {
    source.close();
    source = null;
  }
  cleanupLocal();
  blocked = false;
  setMuted(false);
  setConnected(false, 'connecting');
  seenIds = new Set();
  recallButtons.clear();
  els.messageList.innerHTML = '';
  hideNewMsgButton();
  renderEmpty();
  renderOnline([]);
  els.input.value = '';
  hideMentionPicker();
  closePrivateChat();
  closeSidebar();
  resetChatExtras();
  els.blockedModal.hidden = true;
  els.emojiPanel.hidden = true;
  landingLoggedIn = true;
  els.app.hidden = true;
  els.authView.hidden = true;
  els.landingView.hidden = false;
  els.nameModal.hidden = true;
  els.deleteAccountModal.hidden = true;
  updateMeUI();
  updateSettingsTriggers();
  refreshMyVip();
}

function leaveChat() {
  landingLoggedIn = false;
  closeVipModal();
  if (voiceRec) stopVoiceRecording(false);
  stopVoicePlayback();
  if (callState.phase !== 'idle') hangUpCall('ended');
  if (source) {
    source.close();
    source = null;
  }
  cleanupLocal();
  blocked = false;
  setMuted(false);
  setConnected(false, 'connecting');
  seenIds = new Set();
  recallButtons.clear();
  els.messageList.innerHTML = '';
  hideNewMsgButton();
  renderEmpty();
  renderOnline([]);
  els.input.value = '';
  els.signupName.value = '';
  els.signupPassword.value = '';
  els.signupConfirm.value = '';
  els.loginName.value = '';
  els.loginPassword.value = '';
  els.meName.textContent = '…';
  els.blockedModal.hidden = true;
  els.logoutBtn.hidden = true;
  els.deleteAccountBtn.hidden = true;
  me.name = '';
  me.avatar = '';
  myVip = null;
  vipTiers = new Map();
  avatarRequestSeq += 1;
  avatarBusy = false;
  if (els.avatarFileInput) els.avatarFileInput.value = '';
  applyAvatar(els.meAvatar, '');
  updateAvatarControls();
  hideMentionPicker();
  closePrivateChat();
  resetChatExtras();
  members = [];
  myPrivateMessages = [];
  renderMembers();
  closeSidebar();
  updateVipUI();
  renderLandingAccount();
  renderLandingVipSummary();
  updateSettingsTriggers();
}

function openDeleteAccountModal() {
  els.deleteAccountPassword.value = '';
  els.deleteAccountError.hidden = true;
  els.deleteAccountModal.hidden = false;
  setTimeout(() => els.deleteAccountPassword.focus(), 50);
}

function closeDeleteAccountModal() {
  els.deleteAccountModal.hidden = true;
  els.deleteAccountPassword.value = '';
  els.deleteAccountError.hidden = true;
}

async function handleDeleteAccount(event) {
  event.preventDefault();
  if (deleteBusy) return;
  const password = els.deleteAccountPassword.value;
  if (!password) {
    els.deleteAccountError.textContent = t('请输入当前密码');
    els.deleteAccountError.hidden = false;
    return;
  }
  deleteBusy = true;
  els.deleteAccountError.hidden = true;
  els.deleteAccountSubmit.disabled = true;
  try {
    const response = await fetch('/api/auth/delete-account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      els.deleteAccountError.textContent = localizeMessage(data.error || t('注销失败，请稍后再试'));
      els.deleteAccountError.hidden = false;
      return;
    }
    closeDeleteAccountModal();
    notifyAuthChanged('');
    leaveChat();
    showLanding();
    toast(t('账号已注销'));
  } catch {
    els.deleteAccountError.textContent = t('连接不上服务器，请确认聊天室服务器正在运行。');
    els.deleteAccountError.hidden = false;
  } finally {
    deleteBusy = false;
    els.deleteAccountSubmit.disabled = false;
  }
}

async function submitAuth(url, payload, errorEl, button) {
  if (authBusy) return null;
  authBusy = true;
  errorEl.hidden = true;
  button.disabled = true;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      errorEl.textContent = localizeMessage(data.error || t('操作失败，请稍后再试'));
      errorEl.hidden = false;
      return null;
    }
    return data;
  } catch {
    errorEl.textContent = t('连接不上服务器，请确认聊天室服务器正在运行。');
    errorEl.hidden = false;
    return null;
  } finally {
    authBusy = false;
    button.disabled = false;
  }
}

async function handleSignupSubmit(event) {
  event.preventDefault();
  const name = els.signupName.value.replace(/\s+/g, ' ').trim();
  const password = els.signupPassword.value;
  const confirmPassword = els.signupConfirm.value;
  const signupCode = els.signupCode ? els.signupCode.value.trim() : '';
  els.signupError.hidden = true;
  if (els.signupSuccess) els.signupSuccess.hidden = true;
  if (!name) {
    els.signupError.textContent = t('请输入你的真实英文名（首字母要大写，例如 Karl）');
    els.signupError.hidden = false;
    return;
  }
  if (password.length < 6) {
    els.signupError.textContent = t('密码至少需要 6 位');
    els.signupError.hidden = false;
    return;
  }
  if (password !== confirmPassword) {
    els.signupError.textContent = t('两次输入的密码不一样，请重新确认');
    els.signupError.hidden = false;
    return;
  }
  if (signupInfo.requiresCode && !signupCode) {
    els.signupError.textContent = t('请输入注册口令');
    els.signupError.hidden = false;
    return;
  }
  const signupPayload = { name, password, confirmPassword, role: authRole };
  if (signupInfo.requiresCode || signupCode) signupPayload.signupCode = signupCode;
  const data = await submitAuth(
    '/api/auth/signup',
    signupPayload,
    els.signupError,
    els.signupSubmit,
  );
  if (!data) return;
  if (data.pending) {
    els.signupName.value = '';
    els.signupPassword.value = '';
    els.signupConfirm.value = '';
    if (els.signupCode) els.signupCode.value = '';
    const pendingMessage = data.message || t('注册申请已提交，等管理员批准后就能登录啦。');
    if (els.signupSuccess) {
      els.signupSuccess.textContent = pendingMessage;
      els.signupSuccess.hidden = false;
    }
    toast(pendingMessage);
    return;
  }
  els.signupName.value = '';
  els.signupPassword.value = '';
  els.signupConfirm.value = '';
  if (els.signupCode) els.signupCode.value = '';
  if (data.admin) {
    notifyAuthChanged(data.name || name || '');
    window.location.href = '/admin';
    return;
  }
  notifyAuthChanged(data.name || name || '');
  showLandingWithAccount(data);
  toast(t('注册成功，欢迎你，{name}！', { name: data.name || name }));
}

async function handleLoginSubmit(event) {
  event.preventDefault();
  const name = els.loginName.value.replace(/\s+/g, ' ').trim();
  const password = els.loginPassword.value;
  els.loginError.hidden = true;
  if (!name || !password) {
    els.loginError.textContent = t('请输入你的真实英文名和密码');
    els.loginError.hidden = false;
    return;
  }
  const data = await submitAuth(
    '/api/auth/login',
    { name, password, role: authRole },
    els.loginError,
    els.loginSubmit,
  );
  if (!data) return;
  els.loginPassword.value = '';
  if (data.admin) {
    notifyAuthChanged(data.name || name || '');
    window.location.href = '/admin';
    return;
  }
  notifyAuthChanged(data.name || name || '');
  showLandingWithAccount(data);
  toast(t('欢迎回来，{name}！', { name: data.name || name }));
}

async function handleLogout() {
  if (!window.confirm(t('确定要 Logout 吗？'))) return;
  await detachPushSubscriptionFromAccount();
  try {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    if (!response.ok) throw new Error('logout failed');
  } catch {
    toast(t('连不上服务器，暂时没有退出登录，请稍后再试。'));
    return;
  }
  notifyAuthChanged('');
  leaveChat();
  showLanding();
  toast(t('已退出登录'));
}

async function restoreAuth() {
  try {
    const response = await fetch('/api/auth/me', { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (data.authenticated && data.name) {
      showLandingWithAccount(data);
      return;
    }
  } catch {
    // ignore
  }
  showLanding();
}

// ---------- 语音消息 ----------
const VOICE_MAX_RECORD_MS = 60_000;

function formatVoiceDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function fillVoiceBubble(bubble, msg) {
  bubble.classList.add('voice-bubble');
  const durationText = formatVoiceDuration(msg.voice && msg.voice.durationMs);
  bubble.setAttribute('aria-label', `语音消息，时长 ${durationText}`);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'voice-play-btn';
  btn.textContent = '▶';
  btn.title = '播放语音';
  btn.setAttribute('aria-label', `播放语音，${durationText}`);
  btn.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleVoicePlayback(msg.id, btn, bubble);
  });
  const wave = document.createElement('span');
  wave.className = 'voice-wave';
  wave.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 5; i += 1) wave.appendChild(document.createElement('i'));
  const duration = document.createElement('span');
  duration.className = 'voice-duration';
  duration.textContent = durationText;
  bubble.append(btn, wave, duration);
}

function stopVoicePlayback() {
  if (voiceAudioEl) {
    try {
      voiceAudioEl.pause();
    } catch {
      // ignore
    }
    voiceAudioEl = null;
  }
  if (voiceAudioBubble) {
    voiceAudioBubble.classList.remove('is-playing');
    const btn = voiceAudioBubble.querySelector('.voice-play-btn');
    if (btn) btn.textContent = '▶';
    voiceAudioBubble = null;
  }
  voiceAudioId = '';
}

function toggleVoicePlayback(id, btn, bubble) {
  if (voiceAudioEl && voiceAudioId === id) {
    stopVoicePlayback();
    return;
  }
  stopVoicePlayback();
  const audio = new Audio(`/api/voice/${encodeURIComponent(id)}`);
  voiceAudioEl = audio;
  voiceAudioId = id;
  voiceAudioBubble = bubble;
  bubble.classList.add('is-playing');
  btn.textContent = '⏸';
  audio.addEventListener('ended', () => {
    if (voiceAudioEl === audio) stopVoicePlayback();
  });
  audio.addEventListener('error', () => {
    if (voiceAudioEl === audio) {
      stopVoicePlayback();
      toast('语音播放失败，请稍后再试');
    }
  });
  audio.play().catch(() => {
    if (voiceAudioEl === audio) {
      stopVoicePlayback();
      toast('语音播放失败，请再点一次试试');
    }
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('读取录音失败'));
    reader.readAsDataURL(blob);
  });
}

function pickRecorderMime() {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (const type of candidates) {
    try {
      if (window.MediaRecorder && typeof window.MediaRecorder.isTypeSupported === 'function' && window.MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      // ignore
    }
  }
  return '';
}

async function startVoiceRecording(scope) {
  if (voiceRec) return;
  if (IS_LOCAL) {
    toast('单文件预览版不能发语音，请使用线上网站。');
    return;
  }
  if (scope === 'private' && !privateChatPeer) return;
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || typeof window.MediaRecorder === 'undefined') {
    toast('这个浏览器不支持录音，请用 Chrome 或 Edge 打开。');
    return;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
  } catch {
    toast('没有拿到麦克风权限，请在浏览器地址栏允许麦克风后再试。');
    return;
  }
  if (voiceRec) {
    try { stream.getTracks().forEach((track) => track.stop()); } catch { /* ignore */ }
    return;
  }
  let recorder;
  const mimeType = pickRecorderMime();
  try {
    recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  } catch {
    try { stream.getTracks().forEach((track) => track.stop()); } catch { /* ignore */ }
    toast('录音没有启动成功，请再试一次。');
    return;
  }
  const rec = {
    recorder,
    stream,
    chunks: [],
    startedAt: Date.now(),
    scope,
    peer: scope === 'private' ? privateChatPeer : '',
    mime: recorder.mimeType || mimeType || 'audio/webm',
    timer: null,
    shouldSend: false,
    finalized: false,
  };
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size) rec.chunks.push(event.data);
  };
  recorder.onerror = () => {
    toast('录音出错了，请再试一次。');
    if (voiceRec === rec) stopVoiceRecording(false);
  };
  recorder.onstop = () => finalizeVoiceRecording(rec);
  voiceRec = rec;
  try {
    recorder.start();
  } catch {
    voiceRec = null;
    try { stream.getTracks().forEach((track) => track.stop()); } catch { /* ignore */ }
    toast('录音没有启动成功，请再试一次。');
    return;
  }
  els.voiceRecorder.hidden = false;
  els.voiceRecTime.textContent = '0:00';
  els.voiceBtn.classList.add('is-recording');
  els.privateVoiceBtn.classList.add('is-recording');
  rec.timer = setInterval(() => {
    if (voiceRec !== rec) return;
    const elapsed = Date.now() - rec.startedAt;
    els.voiceRecTime.textContent = formatVoiceDuration(elapsed);
    if (elapsed >= VOICE_MAX_RECORD_MS) stopVoiceRecording(true);
  }, 200);
}

function stopVoiceRecording(send) {
  if (!voiceRec) return;
  const rec = voiceRec;
  rec.shouldSend = Boolean(send);
  voiceRec = null;
  if (rec.timer) {
    clearInterval(rec.timer);
    rec.timer = null;
  }
  els.voiceRecorder.hidden = true;
  els.voiceBtn.classList.remove('is-recording');
  els.privateVoiceBtn.classList.remove('is-recording');
  try {
    if (rec.recorder.state !== 'inactive') rec.recorder.stop();
    else finalizeVoiceRecording(rec);
  } catch {
    finalizeVoiceRecording(rec);
  }
}

async function finalizeVoiceRecording(rec) {
  if (!rec || rec.finalized) return;
  rec.finalized = true;
  try {
    rec.stream.getTracks().forEach((track) => track.stop());
  } catch {
    // ignore
  }
  if (!rec.shouldSend) return;
  const durationMs = Math.min(VOICE_MAX_RECORD_MS - 100, Math.max(0, Date.now() - rec.startedAt));
  if (durationMs < 350) {
    toast('说话时间太短啦，再录一次吧。');
    return;
  }
  const blob = new Blob(rec.chunks, { type: rec.mime });
  if (!blob.size) {
    toast('没有录到声音，请再试一次。');
    return;
  }
  if (blob.size > 1_400_000) {
    toast('这条语音太大了，请把语音缩短到 60 秒以内。');
    return;
  }
  try {
    const data = await blobToDataUrl(blob);
    const payload = { cid: me.cid, data, durationMs, mime: blob.type || rec.mime };
    if (rec.scope === 'private') payload.to = rec.peer;
    const response = await fetch('/api/messages/voice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(localizeMessage(result.error || '语音没有发出去，请再试一次'));
    toast('语音已发送');
  } catch (error) {
    toast(localizeMessage(error.message || '语音没有发出去，请再试一次'));
  }
}

function toggleVoiceRecording(scope) {
  if (voiceRec) {
    if (voiceRec.scope === scope) {
      stopVoiceRecording(true);
    } else {
      toast('正在录另一条语音，先点「发送语音」或「取消」吧。');
    }
    return;
  }
  startVoiceRecording(scope);
}

// ---------- 语音通话（WebRTC 点对点） ----------
const CALL_ICE_SERVERS = [
  { urls: 'stun:stun.qq.com:3478' },
  { urls: 'stun:stun.miwifi.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

async function callSignal(path, payload) {
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: '连不上服务器，请检查网络后再试' } };
  }
}

function stopCallRingtone() {
  if (callState.ringTimer) {
    clearInterval(callState.ringTimer);
    callState.ringTimer = null;
  }
}

function startCallRingtone() {
  stopCallRingtone();
  playNotifySound();
  callState.ringTimer = setInterval(() => {
    if (callState.phase === 'incoming' || callState.phase === 'outgoing') playNotifySound();
    else stopCallRingtone();
  }, 1800);
}

function endCallLocally() {
  stopCallRingtone();
  if (callState.timer) {
    clearInterval(callState.timer);
    callState.timer = null;
  }
  if (callState.pc) {
    const pc = callState.pc;
    callState.pc = null;
    try {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
    } catch {
      // ignore
    }
  }
  if (callState.localStream) {
    try {
      callState.localStream.getTracks().forEach((track) => track.stop());
    } catch {
      // ignore
    }
    callState.localStream = null;
  }
  if (els.callAudio) {
    try { els.callAudio.pause(); } catch { /* ignore */ }
    try { els.callAudio.srcObject = null; } catch { /* ignore */ }
  }
  callState.phase = 'idle';
  callState.callId = '';
  callState.peer = '';
  callState.pendingLocalIce = [];
  callState.pendingRemoteIce = [];
  callState.offerSdp = '';
  callState.answeredAt = 0;
  callState.muted = false;
  if (els.callOverlay) els.callOverlay.hidden = true;
  if (privateChatPeer) updatePrivateChatPanelState();
}

function renderCallUI() {
  if (!els.callOverlay) return;
  if (callState.phase === 'idle') {
    els.callOverlay.hidden = true;
    return;
  }
  els.callOverlay.hidden = false;
  const peer = callState.peer || '同学';
  applyAvatar(els.callAvatar, peer);
  els.callTitle.textContent = peer;
  const incoming = callState.phase === 'incoming';
  const outgoing = callState.phase === 'outgoing';
  const inCall = callState.phase === 'connecting' || callState.phase === 'active';
  els.callEyebrow.textContent = incoming ? '来电' : outgoing ? '正在呼叫' : '语音通话';
  els.callStatus.textContent = incoming
    ? '对方想和你语音通话'
    : outgoing
      ? '等待对方接听…'
      : callState.phase === 'connecting'
        ? '正在接通…'
        : `通话中 ${formatVoiceDuration(Date.now() - callState.answeredAt)}`;
  els.callActions.hidden = inCall;
  els.callInCallActions.hidden = !inCall;
  els.callAcceptBtn.hidden = !incoming;
  els.callDeclineBtn.textContent = incoming ? '拒绝' : '取消';
  els.callMuteBtn.textContent = callState.muted ? '取消静音' : '静音';
  els.callMuteBtn.classList.toggle('is-muted', callState.muted);
  els.callTip.textContent = incoming
    ? '接听后浏览器会询问麦克风权限。'
    : '只在本站内语音通话，不会拨打电话号码。';
}

function markCallActive() {
  if (callState.phase === 'active') return;
  callState.phase = 'active';
  callState.answeredAt = Date.now();
  stopCallRingtone();
  renderCallUI();
  if (callState.timer) clearInterval(callState.timer);
  callState.timer = setInterval(() => {
    if (callState.phase !== 'active') return;
    els.callStatus.textContent = `通话中 ${formatVoiceDuration(Date.now() - callState.answeredAt)}`;
  }, 1000);
}

function createCallPeer() {
  const pc = new RTCPeerConnection({ iceServers: CALL_ICE_SERVERS });
  pc.onicecandidate = (event) => {
    if (!event.candidate) return;
    const candidate = typeof event.candidate.toJSON === 'function' ? event.candidate.toJSON() : event.candidate;
    if (!callState.callId) callState.pendingLocalIce.push(candidate);
    else callSignal('/api/calls/ice', { callId: callState.callId, candidate });
  };
  pc.ontrack = (event) => {
    const remote = (event.streams && event.streams[0]) || new MediaStream([event.track]);
    els.callAudio.srcObject = remote;
    els.callAudio.play().catch(() => {});
  };
  pc.onconnectionstatechange = () => {
    if (callState.pc !== pc) return;
    if (pc.connectionState === 'connected') markCallActive();
    else if (pc.connectionState === 'failed') {
      toast('通话连接断开了，请检查网络');
      hangUpCall('ended');
    }
  };
  return pc;
}

function hangUpCall(explicitReason) {
  if (callState.phase === 'idle') return;
  const phase = callState.phase;
  const callId = callState.callId;
  const reason = explicitReason || (phase === 'incoming' ? 'declined' : phase === 'outgoing' ? 'canceled' : 'ended');
  endCallLocally();
  if (callId) callSignal('/api/calls/hangup', { callId, reason });
}

async function startOutgoingCall() {
  if (IS_LOCAL) {
    toast('单文件预览版不能打电话，请使用线上网站。');
    return;
  }
  if (callState.phase !== 'idle') {
    toast('你正在通话中');
    return;
  }
  const peer = privateChatPeer;
  if (!peer) {
    toast('先打开和某位同学的私聊，再点 📞 打电话。');
    return;
  }
  if (!currentOnlineNames.includes(peer)) {
    toast(`${peer} 现在不在线，不能打电话`);
    return;
  }
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || typeof window.RTCPeerConnection !== 'function') {
    toast('这个浏览器不支持语音通话，请用 Chrome 或 Edge 打开。');
    return;
  }
  callState.phase = 'outgoing';
  callState.peer = peer;
  callState.callId = '';
  callState.pendingLocalIce = [];
  callState.pendingRemoteIce = [];
  callState.offerSdp = '';
  callState.muted = false;
  callState.answeredAt = 0;
  renderCallUI();
  startCallRingtone();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
  } catch {
    endCallLocally();
    toast('没有拿到麦克风权限，请在浏览器地址栏允许麦克风后再试。');
    return;
  }
  if (callState.phase !== 'outgoing') {
    try { stream.getTracks().forEach((track) => track.stop()); } catch { /* ignore */ }
    return;
  }
  callState.localStream = stream;
  try {
    const pc = createCallPeer();
    callState.pc = pc;
    stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: false });
    await pc.setLocalDescription(offer);
    const result = await callSignal('/api/calls/offer', { to: peer, sdp: pc.localDescription.sdp });
    if (!result.ok) throw new Error(result.data.error || '呼叫失败，请稍后再试');
    if (callState.phase !== 'outgoing') {
      if (result.data.callId) callSignal('/api/calls/hangup', { callId: result.data.callId, reason: 'canceled' });
      return;
    }
    callState.callId = result.data.callId;
    for (const candidate of callState.pendingLocalIce.splice(0)) {
      callSignal('/api/calls/ice', { callId: callState.callId, candidate });
    }
  } catch (error) {
    if (callState.phase !== 'idle') {
      endCallLocally();
      toast(localizeMessage(error.message || '呼叫失败，请稍后再试'));
    }
  }
}

function notifyIncomingCallIfHidden(from) {
  if (!document.hidden) return;
  try {
    if (pushRegistration && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      pushRegistration.showNotification(`来电：${from}`, {
        body: '打开 G5-3 聊天室接听语音通话',
        icon: '/branding/53-logo-icon.png',
        badge: '/branding/53-logo-icon.png',
        tag: 'g53-call',
        renotify: true,
        data: { url: '/' },
      });
    }
  } catch {
    // ignore
  }
}

function handleCallOffer(data) {
  if (!data || !data.callId || !data.from || !data.sdp) return;
  if (callState.phase !== 'idle') {
    callSignal('/api/calls/hangup', { callId: data.callId, reason: 'busy' });
    toast(`🔔 ${data.from} 打电话给你，但你正在通话中`);
    return;
  }
  callState.phase = 'incoming';
  callState.callId = data.callId;
  callState.peer = String(data.from);
  callState.offerSdp = String(data.sdp);
  callState.pendingRemoteIce = [];
  callState.pendingLocalIce = [];
  callState.muted = false;
  callState.answeredAt = 0;
  renderCallUI();
  startCallRingtone();
  toast(`🔔 ${data.from} 打电话给你`);
  notifyIncomingCallIfHidden(data.from);
}

async function acceptIncomingCall() {
  if (callState.phase !== 'incoming' || !callState.callId) return;
  if (IS_LOCAL) return;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
  } catch {
    toast('没有拿到麦克风权限，不能接听');
    hangUpCall('declined');
    return;
  }
  if (callState.phase !== 'incoming') {
    try { stream.getTracks().forEach((track) => track.stop()); } catch { /* ignore */ }
    return;
  }
  const callId = callState.callId;
  const offerSdp = callState.offerSdp;
  stopCallRingtone();
  callState.phase = 'connecting';
  callState.localStream = stream;
  callState.muted = false;
  renderCallUI();
  try {
    const pc = createCallPeer();
    callState.pc = pc;
    stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    await pc.setRemoteDescription({ type: 'offer', sdp: offerSdp });
    for (const candidate of callState.pendingRemoteIce.splice(0)) {
      try { await pc.addIceCandidate(candidate); } catch { /* ignore */ }
    }
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    const result = await callSignal('/api/calls/answer', { callId, sdp: pc.localDescription.sdp });
    if (!result.ok) throw new Error(result.data.error || '接听失败，请稍后再试');
  } catch (error) {
    toast(localizeMessage(error.message || '接听失败，请稍后再试'));
    hangUpCall('ended');
  }
}

async function handleCallAnswer(data) {
  if (!data || !data.sdp || callState.callId !== data.callId || !callState.pc) return;
  try {
    await callState.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
    for (const candidate of callState.pendingRemoteIce.splice(0)) {
      try { await callState.pc.addIceCandidate(candidate); } catch { /* ignore */ }
    }
    if (callState.phase === 'outgoing') {
      callState.phase = 'connecting';
      stopCallRingtone();
      renderCallUI();
    }
  } catch {
    toast('接通失败，请再试一次');
    hangUpCall('ended');
  }
}

async function handleCallIce(data) {
  if (!data || callState.callId !== data.callId || !data.candidate) return;
  if (!callState.pc || !callState.pc.remoteDescription) {
    callState.pendingRemoteIce.push(data.candidate);
    return;
  }
  try {
    await callState.pc.addIceCandidate(data.candidate);
  } catch {
    // ignore candidate errors
  }
}

function handleCallEnded(data) {
  if (!data || callState.callId !== data.callId) return;
  const phase = callState.phase;
  const reason = data.reason || 'ended';
  endCallLocally();
  let message = '';
  if (reason === 'declined') message = '对方拒绝了通话';
  else if (reason === 'busy') message = '对方正在通话中，请稍后再打';
  else if (reason === 'canceled') message = '对方取消了通话';
  else if (reason === 'timeout') message = phase === 'outgoing' ? '对方没有接听' : '有一个未接来电';
  else if (phase === 'active') message = '通话已结束';
  else if (phase === 'incoming') message = '对方挂断了';
  else if (phase === 'outgoing') message = '通话已结束';
  if (message) toast(message);
}

function toggleCallMute() {
  if (callState.phase !== 'active' && callState.phase !== 'connecting') return;
  callState.muted = !callState.muted;
  if (callState.localStream) {
    try {
      callState.localStream.getAudioTracks().forEach((track) => {
        track.enabled = !callState.muted;
      });
    } catch {
      // ignore
    }
  }
  renderCallUI();
  toast(callState.muted ? '已静音' : '已取消静音');
}

// ---------- 离线通知（Web Push + Service Worker） ----------
function pushSupported() {
  return (
    typeof window !== 'undefined' &&
    !IS_LOCAL &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window &&
    window.isSecureContext
  );
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

async function ensurePushRegistered() {
  if (!pushSupported()) return null;
  if (pushRegistration) return pushRegistration;
  try {
    pushRegistration = await navigator.serviceWorker.register('/sw.js');
    return pushRegistration;
  } catch (error) {
    console.warn('注册离线通知失败：', error);
    return null;
  }
}

async function getExistingPushSubscription() {
  const reg = await ensurePushRegistered();
  if (!reg) return null;
  try {
    const ready = await navigator.serviceWorker.ready;
    return await ready.pushManager.getSubscription();
  } catch {
    return null;
  }
}

async function refreshPushSettingsUI() {
  if (!els.pushToggle || !els.pushStatusText) return;
  if (!pushSupported()) {
    els.pushToggle.checked = false;
    els.pushToggle.disabled = true;
    els.pushStatusText.textContent = '当前浏览器或网址不支持离线通知（需要 HTTPS 的线上网址和较新的 Chrome / Edge）。';
    return;
  }
  els.pushToggle.disabled = false;
  if (Notification.permission === 'denied') {
    els.pushToggle.checked = false;
    els.pushStatusText.textContent = '浏览器已禁止本站通知，请在浏览器的网站设置里允许通知后再开启。';
    return;
  }
  try {
    const sub = await getExistingPushSubscription();
    const enabled = Boolean(sub) && Notification.permission === 'granted';
    els.pushToggle.checked = enabled;
    els.pushStatusText.textContent = enabled
      ? '已开启：关掉网页也会收到新消息的系统通知。'
      : '开启后，即使网页没打开，收到新消息也会弹系统通知。';
  } catch {
    els.pushToggle.checked = false;
  }
}

async function enablePushNotifications() {
  if (!els.pushToggle) return;
  els.pushToggle.disabled = true;
  try {
    if (!pushSupported()) throw new Error('这个浏览器或网址不支持离线通知，请用 HTTPS 的线上网址和 Chrome / Edge。');
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('浏览器没有允许通知，请在地址栏或网站设置里允许后再试。');
    const reg = await ensurePushRegistered();
    if (!reg) throw new Error('离线通知服务没有注册成功，请刷新页面再试。');
    const statusResponse = await fetch('/api/push/status', { cache: 'no-store' });
    const status = await statusResponse.json().catch(() => ({}));
    if (!statusResponse.ok || !status.publicKey) throw new Error(status.error || '服务器还没准备好离线通知');
    const ready = await navigator.serviceWorker.ready;
    let sub = await ready.pushManager.getSubscription();
    if (!sub) {
      sub = await ready.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(status.publicKey),
      });
    }
    const saveResponse = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: typeof sub.toJSON === 'function' ? sub.toJSON() : sub }),
    });
    const saved = await saveResponse.json().catch(() => ({}));
    if (!saveResponse.ok) throw new Error(saved.error || '通知订阅没有保存成功');
    els.pushToggle.checked = true;
    toast('离线通知已开启：关掉网页也会收到新消息通知。');
  } catch (error) {
    els.pushToggle.checked = false;
    if (els.pushStatusText) els.pushStatusText.textContent = error.message || '开启离线通知失败';
    toast(localizeMessage(error.message || '开启离线通知失败'));
  } finally {
    els.pushToggle.disabled = false;
    if (els.pushToggle.checked) refreshPushSettingsUI();
  }
}

async function disablePushNotifications() {
  if (!els.pushToggle) return;
  els.pushToggle.disabled = true;
  try {
    const sub = await getExistingPushSubscription();
    if (sub) {
      try {
        await fetch('/api/push/unsubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
      } catch {
        // ignore
      }
      try { await sub.unsubscribe(); } catch { /* ignore */ }
    }
    toast('离线通知已关闭');
  } catch {
    toast('关闭离线通知失败，请稍后再试');
  } finally {
    els.pushToggle.disabled = false;
    await refreshPushSettingsUI();
  }
}

async function syncPushSubscriptionToAccount() {
  if (!pushSupported()) return;
  try {
    const sub = await getExistingPushSubscription();
    if (!sub || Notification.permission !== 'granted') return;
    await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: typeof sub.toJSON === 'function' ? sub.toJSON() : sub }),
    });
  } catch {
    // ignore
  }
}

async function detachPushSubscriptionFromAccount() {
  if (!pushSupported()) return;
  try {
    const sub = await getExistingPushSubscription();
    if (!sub) return;
    await fetch('/api/push/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    });
  } catch {
    // ignore
  }
}

// ---------- 事件绑定 ----------
function bindEvents() {
  els.publicSettingsBtn.addEventListener('click', openSettings);
  els.chatSettingsBtn.addEventListener('click', openSettings);
  els.settingsCloseBtn.addEventListener('click', closeSettings);
  els.settingsDoneBtn.addEventListener('click', closeSettings);
  els.settingsModal.addEventListener('click', (event) => {
    if (event.target === els.settingsModal) closeSettings();
  });
  els.themeGrid.addEventListener('click', (event) => {
    const button = event.target.closest('.theme-option');
    if (button && button.dataset.theme) updateSetting('theme', button.dataset.theme);
  });
  els.customThemeColor.addEventListener('input', () => {
    settings = normalizeSettings({
      ...settings,
      theme: 'custom',
      customColor: els.customThemeColor.value,
    });
    saveSettings();
    applySettings();
  });
  els.languageGroup.addEventListener('click', (event) => {
    const button = event.target.closest('.seg-btn');
    if (button && button.dataset.value) updateSetting('language', button.dataset.value);
  });
  els.fontSizeGroup.addEventListener('click', (event) => {
    const button = event.target.closest('.seg-btn');
    if (button && button.dataset.value) updateSetting('fontSize', button.dataset.value);
  });
  els.soundToggle.addEventListener('change', () => updateSetting('sound', els.soundToggle.checked));
  els.enterToSendToggle.addEventListener('change', () =>
    updateSetting('enterToSend', els.enterToSendToggle.checked),
  );
  els.reduceMotionToggle.addEventListener('change', () =>
    updateSetting('reduceMotion', els.reduceMotionToggle.checked),
  );
  els.settingsResetBtn.addEventListener('click', () => {
    settings = { ...DEFAULT_SETTINGS };
    saveSettings();
    applySettings();
    toast(t('已恢复默认设置'));
  });

  els.showSignupBtn.addEventListener('click', () => showAuth('signup'));
  els.showLoginBtn.addEventListener('click', () => showAuth('login'));
  els.authRoleChoice?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-auth-role]');
    if (button) setAuthRole(button.dataset.authRole);
  });
  els.authBackBtn.addEventListener('click', showLanding);
  els.toLoginBtn.addEventListener('click', () => showAuth('login'));
  els.toSignupBtn.addEventListener('click', () => showAuth('signup'));
  els.landingVipBtn.addEventListener('click', openVipModal);
  els.landingVipQuickBtn.addEventListener('click', openVipModal);
  els.landingTierList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-landing-tier]');
    if (!button || button.disabled) return;
    if (!landingLoggedIn || !me.name || !myVip) {
      openVipModal();
      return;
    }
    applyVipTier(button.dataset.landingTier);
  });
  els.vipChip.addEventListener('click', openVipModal);
  els.meVipBtn.addEventListener('click', () => {
    openVipModal();
    closeSidebar();
  });
  els.vipCloseBtn.addEventListener('click', closeVipModal);
  els.vipModal.addEventListener('click', (event) => {
    if (event.target === els.vipModal) closeVipModal();
  });
  els.vipGuestLoginBtn.addEventListener('click', () => {
    closeVipModal();
    showAuth('login');
  });
  els.vipGuestSignupBtn.addEventListener('click', () => {
    closeVipModal();
    showAuth('signup');
  });
  els.vipTierOptions.addEventListener('click', (event) => {
    const button = event.target.closest('[data-vip-tier]');
    if (button && !button.disabled) applyVipTier(button.dataset.vipTier);
  });
  if (els.vipTaskList) {
    els.vipTaskList.addEventListener('click', (event) => {
      const button = event.target.closest('[data-vip-task-claim]');
      if (button && !button.disabled) claimVipTask(button.dataset.vipTaskClaim);
    });
  }
  if (els.vipTaskRetryBtn) {
    els.vipTaskRetryBtn.addEventListener('click', () => loadVipTasks());
  }
  els.enterChatBtn.addEventListener('click', () => {
    if (me.name) enterChat(me.name, me.avatar);
  });
  els.goHomeBtn.addEventListener('click', goHome);
  els.landingLogoutBtn.addEventListener('click', handleLogout);
  els.signupForm.addEventListener('submit', handleSignupSubmit);
  els.authLoginForm.addEventListener('submit', handleLoginSubmit);
  els.logoutBtn.addEventListener('click', handleLogout);
  els.deleteAccountBtn.addEventListener('click', openDeleteAccountModal);
  els.deleteAccountCancelBtn.addEventListener('click', closeDeleteAccountModal);
  els.deleteAccountForm.addEventListener('submit', handleDeleteAccount);

  els.nameForm.addEventListener('submit', handleNameSubmit);
  els.cancelNameBtn.addEventListener('click', () => {
    els.nameModal.hidden = true;
    els.nameError.hidden = true;
  });
  els.changeNameBtn.addEventListener('click', () => {
    openNameModal(true);
    closeSidebar();
  });
  els.blockedRefreshBtn.addEventListener('click', () => location.reload());

  els.avatarEditBtn.addEventListener('click', openAvatarPicker);
  els.avatarFileInput.addEventListener('change', () => {
    const file = els.avatarFileInput.files && els.avatarFileInput.files[0];
    if (file) handleAvatarFile(file);
  });
  els.avatarRemoveBtn.addEventListener('click', removeAvatar);

  els.input.addEventListener('input', () => {
    autoGrow();
    updateSendButton();
    updateMentionPicker();
  });

  els.input.addEventListener('keydown', (event) => {
    if (!els.mentionPicker.hidden && mentionState && !event.isComposing && event.keyCode !== 229) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const count = mentionState.candidates.length;
        const step = event.key === 'ArrowDown' ? 1 : -1;
        mentionState.activeIndex = (mentionState.activeIndex + step + count) % count;
        renderMentionPicker();
        return;
      }
      if (event.key === 'Enter' || (event.key === 'Tab' && !event.shiftKey)) {
        event.preventDefault();
        selectMention(mentionState.candidates[mentionState.activeIndex]);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        hideMentionPicker();
        return;
      }
    }
    if (isSendShortcut(event)) {
      // 中文输入法正在选字时，回车不发送
      if (event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      sendMessage();
    }
  });

  els.sendBtn.addEventListener('click', sendMessage);
  els.voiceBtn?.addEventListener('click', () => toggleVoiceRecording('public'));
  els.privateVoiceBtn?.addEventListener('click', () => toggleVoiceRecording('private'));
  els.voiceSendBtn?.addEventListener('click', () => stopVoiceRecording(true));
  els.voiceCancelBtn?.addEventListener('click', () => stopVoiceRecording(false));
  els.privateCallBtn?.addEventListener('click', startOutgoingCall);
  els.callAcceptBtn?.addEventListener('click', acceptIncomingCall);
  els.callDeclineBtn?.addEventListener('click', () => {
    hangUpCall(callState.phase === 'incoming' ? 'declined' : 'canceled');
  });
  els.callHangupBtn?.addEventListener('click', () => hangUpCall('ended'));
  els.callMuteBtn?.addEventListener('click', toggleCallMute);
  els.pushToggle?.addEventListener('change', () => {
    if (els.pushToggle.checked) enablePushNotifications();
    else disablePushNotifications();
  });

  els.privateChatCloseBtn.addEventListener('click', closePrivateChat);
  els.privateChatPanel.addEventListener('click', (event) => {
    if (event.target === els.privateChatPanel) closePrivateChat();
  });
  els.privateChatInput.addEventListener('input', () => {
    autoGrowPrivate();
    updatePrivateChatPanelState();
  });
  els.privateChatInput.addEventListener('keydown', (event) => {
    if (isSendShortcut(event)) {
      if (event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      sendPrivateChatMessage();
    }
  });
  els.privateChatSendBtn.addEventListener('click', sendPrivateChatMessage);

  // 聊天增强：置顶公告收起 / 取消回复 / 搜索聊天记录 / @全体成员横幅
  els.pinnedNoticeClose?.addEventListener('click', dismissPinnedNotice);
  els.replyPreviewCancel?.addEventListener('click', clearReplyTarget);
  els.chatSearchBtn?.addEventListener('click', () => {
    setSearchPanelOpen(Boolean(els.chatSearch && els.chatSearch.hidden));
  });
  els.chatSearchClose?.addEventListener('click', () => setSearchPanelOpen(false));
  els.chatSearchInput?.addEventListener('input', scheduleSearch);
  els.chatSearchInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      clearTimeout(searchTimer);
      searchTimer = null;
      runSearch(els.chatSearchInput.value);
    }
  });
  els.chatSearchResults?.addEventListener('click', (event) => {
    const target = event.target;
    const button = target && typeof target.closest === 'function' ? target.closest('.search-result') : null;
    if (button && button.dataset.id) jumpToSearchResult(button.dataset.id);
  });
  els.atAllBanner?.addEventListener('click', hideAtAllBanner);

  els.emojiBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    els.emojiPanel.hidden = !els.emojiPanel.hidden;
  });

  document.addEventListener('click', (event) => {
    if (!els.emojiPanel.hidden && !els.emojiPanel.contains(event.target) && !els.emojiBtn.contains(event.target)) {
      els.emojiPanel.hidden = true;
    }
    if (
      !els.mentionPicker.hidden &&
      !els.mentionPicker.contains(event.target) &&
      !els.input.contains(event.target)
    ) {
      hideMentionPicker();
    }
    if (reactionPicker && reactionPicker.el && !reactionPicker.el.contains(event.target)) {
      closeReactionPicker();
    }
  });

  els.messages.addEventListener(
    'scroll',
    () => {
      if (isNearBottom()) hideNewMsgButton();
    },
    { passive: true },
  );

  els.newMsgBtn.addEventListener('click', () => {
    scrollToBottom(true);
    hideNewMsgButton();
  });

  els.menuBtn.addEventListener('click', openSidebar);
  els.sidebarBackdrop.addEventListener('click', closeSidebar);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (voiceRec) {
        stopVoiceRecording(false);
        return;
      }
      if (reactionPicker) {
        closeReactionPicker();
        return;
      }
      if (els.chatSearch && !els.chatSearch.hidden) {
        setSearchPanelOpen(false);
        return;
      }
      if (!els.vipModal.hidden) {
        closeVipModal();
        return;
      }
      if (!els.settingsModal.hidden) {
        closeSettings();
        return;
      }
      els.emojiPanel.hidden = true;
      hideMentionPicker();
      if (!els.privateChatPanel.hidden) closePrivateChat();
      closeSidebar();
      if (!els.deleteAccountModal.hidden) closeDeleteAccountModal();
      if (!els.nameModal.hidden && !els.cancelNameBtn.hidden) {
        els.nameModal.hidden = true;
        els.nameError.hidden = true;
      }
      if (replyTarget) clearReplyTarget();
    }
  });

  // 回到页面 / 窗口重新聚焦时上报已读（15 秒内只报一次）
  window.addEventListener('focus', () => {
    postReadNow(false);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') postReadNow(false);
  });

  window.addEventListener('storage', (event) => {
    if (event.key === SETTINGS_KEY) {
      settings = loadSettings();
      applySettings();
      return;
    }
    if (!IS_LOCAL || event.key !== LOCAL_SIGNAL_KEY || !event.newValue) return;
    try {
      const payload = JSON.parse(event.newValue);
      if (!payload || payload.sender === me.cid || !payload.data) return;
      localHandleMessage({ data: payload.data });
    } catch {
      // ignore
    }
  });

  window.addEventListener('beforeunload', () => {
    if (IS_LOCAL && localActive) localSend({ type: 'bye' });
    if (!IS_LOCAL && callState.phase !== 'idle' && callState.callId) {
      try {
        fetch('/api/calls/hangup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ callId: callState.callId, reason: 'ended' }),
          keepalive: true,
        });
      } catch {
        // ignore
      }
    }
  });
}

// ---------- 启动 ----------
async function init() {
  me.cid = getCid();
  me.uid = getUid();
  applySettings();
  buildEmojiPanel();
  bindEvents();
  updateMeUI();
  renderOnline([]);
  renderEmpty();
  if (!IS_LOCAL) {
    ensurePushRegistered();
    refreshSignupInfo();
  }

  // 撤回按钮只在发出后 2 分钟内显示
  setInterval(() => {
    const now = Date.now();
    for (const [id, entry] of recallButtons) {
      if (now - entry.time >= RECALL_LIMIT_MS) {
        entry.btn.hidden = true;
        recallButtons.delete(id);
      }
    }
  }, 5000);

  if (IS_LOCAL) {
    // 单文件预览版不走账号系统，沿用本地名字输入
    els.landingView.hidden = true;
    els.authView.hidden = true;
    els.app.hidden = false;
    els.changeNameBtn.hidden = false;
    els.logoutBtn.hidden = true;
    els.deleteAccountBtn.hidden = true;
    els.avatarEditBtn.hidden = true;
    els.goHomeBtn.hidden = true;
    els.membersHead.hidden = true;
    els.memberList.innerHTML = '';
    els.privateChatPanel.hidden = true;
    // 单文件预览版没有服务端：搜索聊天记录这类增强入口直接隐藏
    if (els.chatSearchBtn) els.chatSearchBtn.hidden = true;
    if (els.chatSearch) els.chatSearch.hidden = true;
    if (els.pinnedNotice) els.pinnedNotice.hidden = true;
    els.input.placeholder = t('说点什么吧…');
    updateSettingsTriggers();
    hideMentionPicker();
    const savedName = sessionStorage.getItem(NAME_KEY);
    if (savedName) {
      const result = await checkName(savedName);
      if (result.ok) {
        me.name = result.name;
        sessionStorage.setItem(NAME_KEY, me.name);
        updateMeUI();
        connect();
      } else {
        sessionStorage.removeItem(NAME_KEY);
        me.name = '';
        updateMeUI();
        openNameModal(false);
        els.nameInput.value = savedName;
        els.nameError.textContent = result.error;
        els.nameError.hidden = false;
      }
    } else {
      openNameModal(false);
    }
    return;
  }

  // 服务器模式：先检查是否已经登录；没有登录就显示起始页
  els.app.hidden = true;
  els.changeNameBtn.hidden = true;
  els.logoutBtn.hidden = true;
  els.deleteAccountBtn.hidden = true;
  els.membersHead.hidden = false;
  await restoreAuth();
}

init();
