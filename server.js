// G5-3 聊天室 · 服务端（含管理后台）
// 只使用 Node.js 自带模块，不需要安装任何第三方依赖。
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {
  createCipheriv,
  createECDH,
  createHash,
  createHmac,
  createPrivateKey,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  scryptSync,
  sign as signPayload,
  timingSafeEqual,
} from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, statfsSync, statSync, unlinkSync, writeFileSync, readFileSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { createAiService } from './ai-service.js';
import { createRewardsService } from './rewards-service.js';
import { createClassService } from './class-service.js';
import { encryptWebPushPayload } from './web-push.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const DB_FILE = path.join(DATA_DIR, 'chatroom.db');
const LEGACY_BACKUP_DIR = path.join(DATA_DIR, 'legacy-json-backup');
const NAMELIST_FILE = path.join(__dirname, 'doc', 'namelist.txt');
const BLOCKED_PROFANITY_FILE = path.join(__dirname, 'doc', 'blocked-profanity.txt');
const BLOCKED_MESSAGE = '你的消息里有不文明的用语，请换一种说法再发～';

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const ROOM_NAME = 'G5-3 聊天室';
const MAX_HISTORY = 300;          // 最多保留最近 300 条消息
const MAX_PRIVATE_HISTORY = 500;  // 最多保留最近 500 条私聊消息
const MAX_TEXT_LENGTH = 500;      // 单条消息最多 500 个字符
const MAX_NAME_LENGTH = 32;       // 昵称最多 32 个字符（最终还要在班级名单里）
const AVATAR_MAX_BYTES = 512 * 1024; // 自定义头像图片最大 512 KB
const AI_API_URL = String(process.env.AI_API_URL || 'https://api.deepseek.com/v1/chat/completions').trim();
const AI_API_KEY = String(process.env.AI_API_KEY || process.env.DEEPSEEK_API_KEY || '').trim();
const AI_MODEL = String(process.env.AI_MODEL || 'deepseek-chat').trim();
let aiRuntime = null;
let rewardsRuntime = null;
let classRuntime = null;
const RATE_WINDOW_MS = 10_000;    // 限流窗口：10 秒
const RATE_MAX_MESSAGES = 8;      // 10 秒内最多发 8 条
const RECALL_WINDOW_MS = 2 * 60 * 1000;   // 发出后 2 分钟内可以撤回
const KICK_COOLDOWN_MS = 60 * 1000;       // 被"请出"后需要等 1 分钟
const ADMIN_TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 管理员登录有效期 12 小时
const ADMIN_COOKIE = 'g53_admin';
const SESSION_COOKIE = 'g53_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 学生登录有效期 30 天
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 64;
const VOICE_MAX_BYTES = 1_500_000;       // 单条语音最大约 1.5 MB（60 秒以内）
const VOICE_MAX_DURATION_MS = 60_000;    // 单条语音最长 60 秒
const CALL_RING_TIMEOUT_MS = 60_000;     // 电话响铃 60 秒无人接听自动结束
const PUSH_TTL_SECONDS = 3600;

// ---------- VIP 会员与 五三币 ----------
const VIP_TIERS = Object.freeze({
  white: { id: 'white', name: '白钻', rank: 1, dailyCoins: 20, unlockCost: 500 },
  gold: { id: 'gold', name: '金钻', rank: 2, dailyCoins: 50, unlockCost: 2000 },
  red: { id: 'red', name: '红钻', rank: 3, dailyCoins: 200, unlockCost: 10000 },
});
const VIP_INITIAL_COINS = 100;            // 每位同学初始 100 五三币
const VIP_NO_TIER_DAILY_COINS = 20;       // 没有 VIP 的同学每天仍可获得 20 五三币
const VIP_DAY_OFFSET_MS = 8 * 60 * 60 * 1000; // 每天按北京时间 0 点刷新
const VIP_LEGACY_RED_NAMES = new Set(['jack']); // 以前就获得红钻的同学（Jack）
const ADMIN_NAMES = new Set(['benjamin', 'andrew', '安助']); // 可使用管理员身份的学生账号

// 静态文件白名单：网址 -> [文件名, Content-Type]
const STATIC_FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/paper.css': ['paper.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/i18n.js': ['i18n.js', 'text/javascript; charset=utf-8'],
  '/favicon.svg': ['favicon.svg', 'image/svg+xml'],
  '/branding/53-logo-primary.svg': ['branding/53-logo-primary.svg', 'image/svg+xml'],
  '/branding/53-logo-icon.png': ['branding/53-logo-icon.png', 'image/png'],
  '/sounds/notify.wav': ['sounds/notify.wav', 'audio/wav'],
  '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
  '/admin': ['admin.html', 'text/html; charset=utf-8'],
  '/admin.html': ['admin.html', 'text/html; charset=utf-8'],
  '/admin.css': ['admin.css', 'text/css; charset=utf-8'],
  '/admin.js': ['admin.js', 'text/javascript; charset=utf-8'],
  '/apps': ['apps.html', 'text/html; charset=utf-8'],
  '/apps.html': ['apps.html', 'text/html; charset=utf-8'],
  '/apps.css': ['apps.css', 'text/css; charset=utf-8'],
  '/apps.js': ['apps.js', 'text/javascript; charset=utf-8'],
  '/todo': ['todo.html', 'text/html; charset=utf-8'],
  '/todo.html': ['todo.html', 'text/html; charset=utf-8'],
  '/todo.css': ['todo.css', 'text/css; charset=utf-8'],
  '/todo.js': ['todo.js', 'text/javascript; charset=utf-8'],
  '/ai': ['ai.html', 'text/html; charset=utf-8'],
  '/ai.html': ['ai.html', 'text/html; charset=utf-8'],
  '/ai.css': ['ai.css', 'text/css; charset=utf-8'],
  '/ai.js': ['ai.js', 'text/javascript; charset=utf-8'],
  '/poll': ['poll.html', 'text/html; charset=utf-8'],
  '/poll.html': ['poll.html', 'text/html; charset=utf-8'],
  '/pick': ['pick.html', 'text/html; charset=utf-8'],
  '/pick.html': ['pick.html', 'text/html; charset=utf-8'],
  '/rank': ['rank.html', 'text/html; charset=utf-8'],
  '/rank.html': ['rank.html', 'text/html; charset=utf-8'],
  '/tools.css': ['tools.css', 'text/css; charset=utf-8'],
  '/poll.js': ['poll.js', 'text/javascript; charset=utf-8'],
  '/pick.js': ['pick.js', 'text/javascript; charset=utf-8'],
  '/rank.js': ['rank.js', 'text/javascript; charset=utf-8'],
  '/class': ['class.html', 'text/html; charset=utf-8'],
  '/class.html': ['class.html', 'text/html; charset=utf-8'],
  '/class.css': ['class.css', 'text/css; charset=utf-8'],
  '/class.js': ['class.js', 'text/javascript; charset=utf-8'],
  '/rewards': ['rewards.html', 'text/html; charset=utf-8'],
  '/rewards.html': ['rewards.html', 'text/html; charset=utf-8'],
  '/rewards.css': ['rewards.css', 'text/css; charset=utf-8'],
  '/rewards.js': ['rewards.js', 'text/javascript; charset=utf-8'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json; charset=utf-8'],
  '/pwa.js': ['pwa.js', 'text/javascript; charset=utf-8'],
  '/pwa.css': ['pwa.css', 'text/css; charset=utf-8'],
  '/newyear.css': ['newyear.css', 'text/css; charset=utf-8'],
  '/newyear.js': ['newyear.js', 'text/javascript; charset=utf-8'],
  '/offline.html': ['offline.html', 'text/html; charset=utf-8'],
  '/icons/icon-192.png': ['icons/icon-192.png', 'image/png'],
  '/icons/icon-512.png': ['icons/icon-512.png', 'image/png'],
  '/icons/icon-maskable-512.png': ['icons/icon-maskable-512.png', 'image/png'],
  '/icons/apple-touch-icon-180.png': ['icons/apple-touch-icon-180.png', 'image/png'],
  '/icons/badge-96.png': ['icons/badge-96.png', 'image/png'],
  '/vip/vip-tiers.png': ['vip/vip-tiers.png', 'image/png'],
  '/branding/53-logo-icon.svg': ['branding/53-logo-icon.svg', 'image/svg+xml'],
};

const SSE_HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  'Connection': 'keep-alive',
  'X-Accel-Buffering': 'no',
  'X-Content-Type-Options': 'nosniff',
};

// ---------- SQLite 数据库（所有运行数据都保存在 data/chatroom.db） ----------
mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA synchronous = NORMAL;');
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS users (
    name_key TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    salt TEXT NOT NULL,
    hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS avatars (
    name_key TEXT PRIMARY KEY,
    mime TEXT NOT NULL,
    data BLOB NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    cid TEXT NOT NULL,
    uid TEXT NOT NULL,
    text TEXT NOT NULL,
    time INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS private_messages (
    id TEXT PRIMARY KEY,
    from_name TEXT NOT NULL,
    to_name TEXT NOT NULL,
    text TEXT NOT NULL,
    time INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS moderation (
    uid TEXT NOT NULL,
    type TEXT NOT NULL,
    name TEXT NOT NULL,
    since INTEGER NOT NULL,
    PRIMARY KEY (uid, type)
  );
  CREATE TABLE IF NOT EXISTS vip_wallets (
    name_key TEXT PRIMARY KEY,
    tier TEXT NOT NULL DEFAULT '',
    coins INTEGER NOT NULL DEFAULT 100,
    last_daily_day TEXT,
    last_daily_amount INTEGER NOT NULL DEFAULT 0,
    tier_since INTEGER,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS vip_applications (
    id TEXT PRIMARY KEY,
    name_key TEXT NOT NULL,
    name TEXT NOT NULL,
    tier TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    cost INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    reviewed_at INTEGER,
    reviewer TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS todo_tasks (
    id TEXT PRIMARY KEY,
    name_key TEXT NOT NULL,
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    due_date TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL DEFAULT 'normal',
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS polls (
    id TEXT PRIMARY KEY,
    question TEXT NOT NULL,
    options TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_by_key TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    closed_at INTEGER,
    closed_by TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS poll_votes (
    poll_id TEXT NOT NULL,
    name_key TEXT NOT NULL,
    name TEXT NOT NULL,
    option_index INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (poll_id, name_key)
  );
  CREATE TABLE IF NOT EXISTS voice_clips (
    id TEXT PRIMARY KEY,
    scope TEXT NOT NULL DEFAULT 'public',
    from_name TEXT NOT NULL,
    to_name TEXT NOT NULL DEFAULT '',
    mime TEXT NOT NULL,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    size INTEGER NOT NULL DEFAULT 0,
    data BLOB NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint TEXT PRIMARY KEY,
    name_key TEXT NOT NULL,
    name TEXT NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    expiration_time INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS signup_applications (
    id TEXT PRIMARY KEY,
    name_key TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    salt TEXT NOT NULL,
    hash TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    ip TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    time INTEGER NOT NULL,
    actor TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    target TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS message_recycle (
    id TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    deleted_at INTEGER NOT NULL,
    deleted_by TEXT NOT NULL DEFAULT '',
    reason TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS message_reactions (
    message_id TEXT NOT NULL,
    name_key TEXT NOT NULL,
    name TEXT NOT NULL,
    emoji TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (message_id, name_key, emoji)
  );
  CREATE TABLE IF NOT EXISTS chat_reads (
    name_key TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    last_read_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS shared_todo_tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    assignee_key TEXT NOT NULL DEFAULT '',
    assignee_name TEXT NOT NULL DEFAULT '',
    due_date TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS admin_sessions (
    token TEXT PRIMARY KEY,
    actor TEXT NOT NULL DEFAULT 'admin',
    role TEXT NOT NULL DEFAULT 'super',
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    ip TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS ai_conversations (
    id TEXT PRIMARY KEY,
    owner_key TEXT NOT NULL,
    title TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ai_messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    events TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ai_pending_actions (
    id TEXT PRIMARY KEY,
    owner_key TEXT NOT NULL,
    conversation_id TEXT NOT NULL,
    tool TEXT NOT NULL,
    args TEXT NOT NULL DEFAULT '{}',
    summary TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    result TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_messages_time ON messages(time);
  CREATE INDEX IF NOT EXISTS idx_private_messages_time ON private_messages(time);
  CREATE INDEX IF NOT EXISTS idx_ai_conversations_owner ON ai_conversations(owner_key, updated_at);
  CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation ON ai_messages(conversation_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_ai_pending_owner ON ai_pending_actions(owner_key, status);
  CREATE INDEX IF NOT EXISTS idx_polls_created ON polls(created_at);
  CREATE INDEX IF NOT EXISTS idx_poll_votes_poll ON poll_votes(poll_id);
  CREATE INDEX IF NOT EXISTS idx_voice_clips_scope ON voice_clips(scope);
  CREATE INDEX IF NOT EXISTS idx_push_subscriptions_name ON push_subscriptions(name_key);
  CREATE INDEX IF NOT EXISTS idx_signup_applications_created ON signup_applications(created_at);
  CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_log(time);
  CREATE INDEX IF NOT EXISTS idx_message_recycle_time ON message_recycle(deleted_at);
  CREATE INDEX IF NOT EXISTS idx_message_reactions_message ON message_reactions(message_id);
`);
try {
  const vipApplicationColumns = db.prepare('PRAGMA table_info(vip_applications)').all();
  if (!vipApplicationColumns.some((column) => column.name === 'cost')) {
    db.exec('ALTER TABLE vip_applications ADD COLUMN cost INTEGER NOT NULL DEFAULT 0');
  }
} catch (error) {
  console.warn('补充 VIP 申请费用字段失败：', error.message);
}
try {
  const todoColumns = db.prepare('PRAGMA table_info(todo_tasks)').all();
  if (!todoColumns.some((column) => column.name === 'recurrence')) {
    db.exec("ALTER TABLE todo_tasks ADD COLUMN recurrence TEXT NOT NULL DEFAULT ''");
  }
  if (!todoColumns.some((column) => column.name === 'remind_at')) {
    db.exec('ALTER TABLE todo_tasks ADD COLUMN remind_at INTEGER');
  }
  if (!todoColumns.some((column) => column.name === 'last_reminded_at')) {
    db.exec('ALTER TABLE todo_tasks ADD COLUMN last_reminded_at INTEGER');
  }
} catch (error) {
  console.warn('补充待办提醒 / 重复字段失败：', error.message);
}
try {
  const messageColumns = db.prepare('PRAGMA table_info(messages)').all();
  if (!messageColumns.some((column) => column.name === 'reply_to')) {
    db.exec("ALTER TABLE messages ADD COLUMN reply_to TEXT NOT NULL DEFAULT ''");
    db.exec("ALTER TABLE messages ADD COLUMN reply_text TEXT NOT NULL DEFAULT ''");
    db.exec("ALTER TABLE messages ADD COLUMN reply_name TEXT NOT NULL DEFAULT ''");
  }
} catch (error) {
  console.warn('补充回复引用字段失败：', error.message);
}

function getSetting(key) {
  try {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return row ? String(row.value) : '';
  } catch {
    return '';
  }
}

function setSetting(key, value) {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, String(value));
}

function runInTransaction(work) {
  db.exec('BEGIN');
  try {
    work();
    db.exec('COMMIT');
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw error;
  }
}

// ---------- 注册保护（开放注册 / 注册口令 / 管理员审批） ----------
const signupCodeFailures = new Map(); // ip -> { count, resetAt }
const signupApplyLog = new Map(); // ip -> [申请时间戳]

function getSignupPolicy() {
  try {
    const parsed = JSON.parse(getSetting('signup_policy') || 'null');
    if (parsed && ['open', 'code', 'approval'].includes(parsed.mode)) {
      return { mode: parsed.mode, code: String(parsed.code || '').trim() };
    }
  } catch {
    // ignore malformed settings
  }
  return { mode: 'open', code: '' };
}

function listSignupApplications() {
  try {
    return db
      .prepare('SELECT id, name, name_key, created_at, ip, user_agent FROM signup_applications ORDER BY created_at ASC')
      .all()
      .map((row) => ({
        id: String(row.id),
        name: String(row.name),
        createdAt: Number(row.created_at) || 0,
        ip: String(row.ip || ''),
        userAgent: String(row.user_agent || ''),
      }));
  } catch {
    return [];
  }
}

function signupCodeBlocked(ip, now = Date.now()) {
  const entry = signupCodeFailures.get(ip);
  if (!entry || entry.resetAt <= now) return false;
  return entry.count >= 10;
}

function noteSignupCodeFailure(ip, now = Date.now()) {
  let entry = signupCodeFailures.get(ip);
  if (!entry || entry.resetAt <= now) entry = { count: 0, resetAt: now + 5 * 60 * 1000 };
  entry.count += 1;
  signupCodeFailures.set(ip, entry);
}

// ---------- 数据 ----------
let history = [];
let privateHistory = [];

// ---------- 表情回应 / 已读进度 ----------
const ALLOWED_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🎉', '👏', '🔥'];
// messageId -> [{ emoji, count, names }]
const reactionIndex = new Map();
// nameKey -> { name, lastReadAt }
const readProgress = new Map();

function loadChatExtras() {
  reactionIndex.clear();
  try {
    const rows = db.prepare('SELECT message_id, emoji, name FROM message_reactions ORDER BY created_at ASC, rowid ASC').all();
    for (const row of rows) {
      const id = String(row.message_id);
      if (!reactionIndex.has(id)) reactionIndex.set(id, new Map());
      const byEmoji = reactionIndex.get(id);
      if (!byEmoji.has(row.emoji)) byEmoji.set(row.emoji, { count: 0, names: [] });
      const entry = byEmoji.get(row.emoji);
      entry.count += 1;
      if (entry.names.length < 8) entry.names.push(String(row.name));
    }
  } catch (error) {
    console.warn('读取表情回应失败：', error.message);
  }
  try {
    readProgress.clear();
    for (const row of db.prepare('SELECT name_key, name, last_read_at FROM chat_reads').all()) {
      readProgress.set(String(row.name_key), { name: String(row.name), lastReadAt: Number(row.last_read_at) || 0 });
    }
  } catch (error) {
    console.warn('读取已读进度失败：', error.message);
  }
}

function reactionsFor(messageId) {
  const byEmoji = reactionIndex.get(String(messageId));
  if (!byEmoji) return [];
  return [...byEmoji.entries()].map(([emoji, info]) => ({ emoji, count: info.count, names: info.names.slice(0, 8) }));
}

function attachReactions(list) {
  for (const message of list) {
    const reactions = reactionsFor(message.id);
    if (reactions.length) message.reactions = reactions;
  }
}

function readsSummary() {
  return [...readProgress.values()].map((item) => ({ name: item.name, at: item.lastReadAt }));
}

// uid -> { name, since }
const muted = new Map();
const banned = new Map();
// uid -> 解禁时间戳（被"请出"后的冷却时间，不写入磁盘）
const kicks = new Map();

function loadVoiceMeta(scope) {
  const map = new Map();
  try {
    const rows = db.prepare('SELECT id, mime, duration_ms, size FROM voice_clips WHERE scope = ?').all(scope);
    for (const row of rows) {
      map.set(String(row.id), {
        mime: String(row.mime || ''),
        durationMs: Number(row.duration_ms) || 0,
        size: Number(row.size) || 0,
      });
    }
  } catch (error) {
    console.warn('⚠️ 读取语音信息失败：', error.message);
  }
  return map;
}

function withVoiceFields(message, voiceMap) {
  const voice = voiceMap.get(String(message.id));
  return voice ? { ...message, kind: 'voice', voice } : message;
}

async function loadHistory() {
  try {
    const voiceMap = loadVoiceMeta('public');
    history = db
      .prepare('SELECT id, name, cid, uid, text, time, reply_to, reply_text, reply_name FROM messages ORDER BY time ASC, rowid ASC')
      .all()
      .map((m) => ({
        id: String(m.id),
        name: String(m.name),
        cid: String(m.cid),
        uid: String(m.uid),
        text: String(m.text),
        time: Number(m.time),
        ...(m.reply_to ? { replyTo: String(m.reply_to), replyText: String(m.reply_text || ''), replyName: String(m.reply_name || '') } : {}),
      }))
      .slice(-MAX_HISTORY)
      .map((m) => withVoiceFields(m, voiceMap));
    attachReactions(history);
  } catch (error) {
    console.warn('⚠️ 读取聊天记录失败，将使用空记录：', error.message);
  }
}

function persistHistory() {
  try {
    const insert = db.prepare('INSERT INTO messages (id, name, cid, uid, text, time, reply_to, reply_text, reply_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    runInTransaction(() => {
      db.exec('DELETE FROM messages');
      for (const m of history) insert.run(m.id, m.name, m.cid, m.uid, m.text, m.time, m.replyTo || '', m.replyText || '', m.replyName || '');
      db.exec("DELETE FROM voice_clips WHERE scope = 'public' AND id NOT IN (SELECT id FROM messages) AND id NOT IN (SELECT id FROM message_recycle)");
    });
  } catch (error) {
    console.error('⚠️ 保存聊天记录失败：', error.message);
  }
}

async function loadPrivateHistory() {
  try {
    const voiceMap = loadVoiceMeta('private');
    privateHistory = db
      .prepare('SELECT id, from_name, to_name, text, time FROM private_messages ORDER BY time ASC, rowid ASC')
      .all()
      .map((m) => ({
        id: String(m.id),
        type: 'private',
        from: String(m.from_name),
        to: String(m.to_name),
        text: String(m.text),
        time: Number(m.time),
      }))
      .slice(-MAX_PRIVATE_HISTORY)
      .map((m) => withVoiceFields(m, voiceMap));
  } catch (error) {
    console.warn('⚠️ 读取私聊记录失败，将使用空记录：', error.message);
  }
}

function persistPrivateHistory() {
  try {
    const insert = db.prepare('INSERT INTO private_messages (id, from_name, to_name, text, time) VALUES (?, ?, ?, ?, ?)');
    runInTransaction(() => {
      db.exec('DELETE FROM private_messages');
      for (const m of privateHistory) insert.run(m.id, m.from, m.to, m.text, m.time);
      db.exec("DELETE FROM voice_clips WHERE scope = 'private' AND id NOT IN (SELECT id FROM private_messages)");
    });
  } catch (error) {
    console.error('⚠️ 保存私聊记录失败：', error.message);
  }
}

async function loadModeration() {
  try {
    muted.clear();
    banned.clear();
    const rows = db.prepare('SELECT uid, type, name, since FROM moderation').all();
    for (const row of rows) {
      const info = { name: cleanName(row.name) || '未知同学', since: Number(row.since) || Date.now() };
      if (row.type === 'mute') muted.set(String(row.uid), info);
      else if (row.type === 'ban') banned.set(String(row.uid), info);
    }
  } catch (error) {
    console.warn('⚠️ 读取禁言/封禁记录失败，将使用空记录：', error.message);
  }
}

function persistModeration() {
  try {
    const insert = db.prepare('INSERT INTO moderation (uid, type, name, since) VALUES (?, ?, ?, ?)');
    runInTransaction(() => {
      db.exec('DELETE FROM moderation');
      for (const [uid, info] of muted) insert.run(uid, 'mute', info.name, info.since);
      for (const [uid, info] of banned) insert.run(uid, 'ban', info.name, info.since);
    });
  } catch (error) {
    console.error('⚠️ 保存禁言/封禁记录失败：', error.message);
  }
}

// ---------- 学生账号（Sign up / Log in） ----------
let users = {}; // nameKey -> { name, salt, hash, createdAt }
let sessions = {}; // token -> { name, createdAt, expiresAt }
const studentLoginFailures = new Map(); // ip -> { count, resetAt }

async function loadUsers() {
  try {
    const next = {};
    const rows = db.prepare('SELECT name_key, name, salt, hash, created_at FROM users').all();
    const avatarRows = db.prepare('SELECT name_key, data, updated_at FROM avatars').all();
    const avatars = new Map(avatarRows.map((row) => [String(row.name_key), row]));
    for (const row of rows) {
      const key = String(row.name_key);
      const entry = {
        name: String(row.name),
        salt: String(row.salt),
        hash: String(row.hash),
        createdAt: Number(row.created_at) || Date.now(),
      };
      const avatarRow = avatars.get(key);
      if (avatarRow) {
        const data = Buffer.from(avatarRow.data);
        const mime = detectAvatarMime(data);
        if (data.length > 0 && data.length <= AVATAR_MAX_BYTES && mime) {
          entry.avatar = { mime, data, updatedAt: Number(avatarRow.updated_at) || 0 };
        }
      }
      next[key] = entry;
    }
    users = next;
  } catch (error) {
    console.warn('⚠️ 读取账号数据失败，将使用空账号列表：', error.message);
  }
}

function persistUsers() {
  try {
    const insert = db.prepare('INSERT INTO users (name_key, name, salt, hash, created_at) VALUES (?, ?, ?, ?, ?)');
    runInTransaction(() => {
      db.exec('DELETE FROM users');
      for (const [key, u] of Object.entries(users)) insert.run(key, u.name, u.salt, u.hash, u.createdAt || Date.now());
    });
  } catch (error) {
    console.error('⚠️ 保存账号失败：', error.message);
  }
}

async function loadSessions() {
  try {
    const next = {};
    const now = Date.now();
    const rows = db.prepare('SELECT token, name, created_at, expires_at FROM sessions WHERE expires_at > ?').all(now);
    for (const row of rows) {
      next[String(row.token)] = {
        name: String(row.name),
        createdAt: Number(row.created_at) || now,
        expiresAt: Number(row.expires_at),
      };
    }
    sessions = next;
    try {
      db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
    } catch {
      // ignore
    }
  } catch (error) {
    console.warn('⚠️ 读取登录状态失败，将使用空会话列表：', error.message);
  }
}

function persistSessions() {
  try {
    const insert = db.prepare('INSERT INTO sessions (token, name, created_at, expires_at) VALUES (?, ?, ?, ?)');
    runInTransaction(() => {
      db.exec('DELETE FROM sessions');
      for (const [token, s] of Object.entries(sessions)) insert.run(token, s.name, s.createdAt || Date.now(), s.expiresAt);
    });
  } catch (error) {
    console.error('⚠️ 保存登录状态失败：', error.message);
  }
}

function revokeSessionsForUser(nameKey) {
  let changed = false;
  for (const [token, session] of Object.entries(sessions)) {
    if (session && normalizeNameKey(session.name) === nameKey) {
      delete sessions[token];
      changed = true;
    }
  }
  if (changed) persistSessions();
  return changed;
}

function pruneSessions() {
  const now = Date.now();
  let changed = false;
  for (const [token, session] of Object.entries(sessions)) {
    if (!session || session.expiresAt <= now) {
      delete sessions[token];
      changed = true;
    }
  }
  return changed;
}

function sessionCookie(req, value, maxAgeSeconds) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const secure = proto === 'https' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure}`;
}

function getSessionToken(req) {
  return parseCookies(req.headers.cookie || '')[SESSION_COOKIE] || '';
}

function getSessionFromRequest(req) {
  const token = getSessionToken(req);
  if (!token) return null;
  const entry = sessions[token];
  if (!entry) return null;
  if (!users[normalizeNameKey(entry.name)]) {
    delete sessions[token];
    persistSessions();
    return null;
  }
  if (entry.expiresAt <= Date.now()) {
    delete sessions[token];
    persistSessions();
    return null;
  }
  return { token, name: entry.name };
}

async function createSession(name) {
  pruneSessions();
  const token = randomBytes(32).toString('hex');
  const now = Date.now();
  sessions[token] = { name, createdAt: now, expiresAt: now + SESSION_TTL_MS };
  await persistSessions();
  return token;
}

function hashStudentPassword(password, saltHex) {
  return scryptSync(password, Buffer.from(saltHex, 'hex'), 64).toString('hex');
}

function verifyStudentPassword(password, user) {
  try {
    const expected = Buffer.from(user.hash, 'hex');
    const actual = scryptSync(password, Buffer.from(user.salt, 'hex'), expected.length);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// ---------- VIP 钱包（五三币） ----------
let vipWallets = new Map(); // nameKey -> { tier, coins, lastDailyDay, lastDailyAmount, tierSince }

function normalizeVipTier(value) {
  const tier = String(value ?? '').toLowerCase();
  return VIP_TIERS[tier] ? tier : '';
}

function vipDayKey(ts = Date.now()) {
  return new Date(ts + VIP_DAY_OFFSET_MS).toISOString().slice(0, 10);
}

function nextVipRewardAt(ts = Date.now()) {
  const dayKey = vipDayKey(ts);
  const startOfDayUtc = Date.parse(`${dayKey}T00:00:00.000Z`) - VIP_DAY_OFFSET_MS;
  return startOfDayUtc + 24 * 60 * 60 * 1000;
}

function persistVipWallet(key) {
  const wallet = vipWallets.get(key);
  if (!wallet) return;
  try {
    db.prepare(
      `INSERT INTO vip_wallets
         (name_key, tier, coins, last_daily_day, last_daily_amount, tier_since, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(name_key) DO UPDATE SET
         tier = excluded.tier,
         coins = excluded.coins,
         last_daily_day = excluded.last_daily_day,
         last_daily_amount = excluded.last_daily_amount,
         tier_since = excluded.tier_since,
         updated_at = excluded.updated_at`,
    ).run(
      key,
      wallet.tier || '',
      Math.max(0, Math.floor(Number(wallet.coins) || 0)),
      wallet.lastDailyDay || null,
      Math.max(0, Math.floor(Number(wallet.lastDailyAmount) || 0)),
      wallet.tierSince || null,
      Date.now(),
    );
  } catch (error) {
    console.error('⚠️ 保存 VIP 钱包失败：', error.message);
  }
}

function createVipWallet(key) {
  const now = Date.now();
  const wallet = {
    tier: VIP_LEGACY_RED_NAMES.has(key) ? 'red' : '',
    coins: VIP_INITIAL_COINS,
    lastDailyDay: null,
    lastDailyAmount: 0,
    tierSince: VIP_LEGACY_RED_NAMES.has(key) ? now : null,
  };
  vipWallets.set(key, wallet);
  persistVipWallet(key);
  return wallet;
}

function ensureVipWallet(key) {
  return vipWallets.get(key) || createVipWallet(key);
}

async function loadVipWallets() {
  try {
    const rows = db
      .prepare(
        'SELECT name_key, tier, coins, last_daily_day, last_daily_amount, tier_since FROM vip_wallets',
      )
      .all();
    const next = new Map();
    for (const row of rows) {
      const tier = normalizeVipTier(row.tier);
      next.set(String(row.name_key), {
        tier,
        coins: Math.max(0, Number(row.coins) || 0),
        lastDailyDay: row.last_daily_day ? String(row.last_daily_day) : null,
        lastDailyAmount: Math.max(0, Number(row.last_daily_amount) || 0),
        tierSince: tier ? Number(row.tier_since) || null : null,
      });
    }
    vipWallets = next;
    // 旧版本已经注册的同学，第一次启动时补发初始 100 五三币
    for (const key of Object.keys(users)) ensureVipWallet(key);
    // Jack 以前就获得了红钻，直接在数据库里补上；即使他还没注册也会在注册后生效
    for (const key of VIP_LEGACY_RED_NAMES) {
      const wallet = ensureVipWallet(key);
      if (!wallet.tier) {
        wallet.tier = 'red';
        wallet.tierSince = wallet.tierSince || Date.now();
        persistVipWallet(key);
      }
    }
  } catch (error) {
    console.warn('⚠️ 读取 VIP 钱包失败，将使用空钱包列表：', error.message);
  }
}

function vipTierFor(key) {
  const wallet = vipWallets.get(String(key || ''));
  return wallet && VIP_TIERS[wallet.tier] ? wallet.tier : '';
}

function vipTierMap() {
  const map = {};
  for (const key of Object.keys(users)) {
    const tier = vipTierFor(key);
    if (tier) map[users[key].name] = tier;
  }
  return map;
}

// 每天第一次访问时领取奖励：无 VIP 也有 20 币；升级会补足当天 VIP 等级差额
function claimVipDaily(key, now = Date.now()) {
  const wallet = vipWallets.get(key);
  if (!wallet) return 0;
  const info = VIP_TIERS[wallet.tier] || null;
  const dailyCoins = info ? info.dailyCoins : VIP_NO_TIER_DAILY_COINS;
  const day = vipDayKey(now);
  let gained = 0;
  if (wallet.lastDailyDay !== day) {
    gained = dailyCoins;
    wallet.lastDailyDay = day;
    wallet.lastDailyAmount = dailyCoins;
  } else if ((wallet.lastDailyAmount || 0) < dailyCoins) {
    gained = dailyCoins - (wallet.lastDailyAmount || 0);
    wallet.lastDailyAmount = dailyCoins;
  }
  if (gained > 0) {
    wallet.coins = Math.max(0, Number(wallet.coins) || 0) + gained;
    persistVipWallet(key);
  }
  return gained;
}

function buildVipProfile(key, options = {}) {
  const wallet = ensureVipWallet(key);
  if (options.claim) claimVipDaily(key);
  const info = VIP_TIERS[wallet.tier] || null;
  return {
    tier: info ? info.id : '',
    tierName: info ? info.name : '',
    coins: Math.max(0, Number(wallet.coins) || 0),
    dailyCoins: info ? info.dailyCoins : VIP_NO_TIER_DAILY_COINS,
    nextRewardAt: nextVipRewardAt(),
    tierSince: info ? wallet.tierSince || 0 : 0,
    pendingTiers: pendingVipTiers(key),
  };
}

function setVipTier(key, rawTier) {
  const tier = normalizeVipTier(rawTier);
  if (!tier) return null;
  const wallet = ensureVipWallet(key);
  if (wallet.tier !== tier) {
    wallet.tier = tier;
    wallet.tierSince = Date.now();
  }
  // 等级变化后立刻结算：新开通领取今天额度；当天升级补足差价
  claimVipDaily(key);
  persistVipWallet(key);
  return buildVipProfile(key);
}

function listPendingVipApplications() {
  try {
    return db.prepare(
      `SELECT id, name_key, name, tier, status, cost, created_at, reviewed_at, reviewer
       FROM vip_applications
       WHERE status = 'pending'
       ORDER BY created_at ASC`,
    ).all();
  } catch (error) {
    console.warn('读取 VIP 申请失败：', error.message);
    return [];
  }
}

function submitVipApplication(key, name, rawTier) {
  const tier = normalizeVipTier(rawTier);
  if (!tier) return null;
  const wallet = ensureVipWallet(key);
  const cost = VIP_TIERS[tier].unlockCost;
  if (wallet.coins < cost) {
    return { insufficient: true, cost, coins: wallet.coins, tier };
  }
  const existing = db.prepare(
    `SELECT id FROM vip_applications
     WHERE name_key = ? AND tier = ? AND status = 'pending'
     LIMIT 1`,
  ).get(key, tier);
  if (existing) return { id: existing.id, tier, status: 'pending', duplicate: true };
  const id = randomUUID();
  db.prepare(
    `INSERT INTO vip_applications
       (id, name_key, name, tier, status, cost, created_at, reviewed_at, reviewer)
     VALUES (?, ?, ?, ?, 'pending', ?, ?, NULL, '')`,
  ).run(id, key, name, tier, cost, Date.now());
  return { id, tier, cost, status: 'pending', duplicate: false };
}

function reviewVipApplication(id, approved) {
  const row = db.prepare(
    `SELECT id, name_key, name, tier, status, cost FROM vip_applications WHERE id = ?`,
  ).get(String(id || ''));
  if (!row || row.status !== 'pending') return null;
  if (approved) {
    const wallet = ensureVipWallet(row.name_key);
    const cost = Number(row.cost) || VIP_TIERS[row.tier]?.unlockCost || 0;
    if (wallet.coins < cost) {
      db.prepare(
        `UPDATE vip_applications
         SET status = 'rejected', reviewed_at = ?, reviewer = 'Benjamin'
         WHERE id = ?`,
      ).run(Date.now(), row.id);
      broadcast('vipApplicationStatus', {
        id: row.id,
        name: row.name,
        tier: row.tier,
        status: 'rejected',
      });
      return { ...row, insufficient: true };
    }
    wallet.coins = Math.max(0, wallet.coins - cost);
    persistVipWallet(row.name_key);
    setVipTier(row.name_key, row.tier);
  }
  db.prepare(
    `UPDATE vip_applications
     SET status = ?, reviewed_at = ?, reviewer = 'Benjamin'
     WHERE id = ?`,
  ).run(approved ? 'approved' : 'rejected', Date.now(), row.id);
  if (approved) notifyVipChanged(row.name_key);
  broadcast('vipApplicationStatus', {
    id: row.id,
    name: row.name,
    tier: row.tier,
    status: approved ? 'approved' : 'rejected',
  });
  return row;
}

function notifyVipChanged(key) {
  const user = users[key];
  if (!user) return;
  broadcast('vip', { name: user.name, tier: vipTierFor(key) });
  sendToUsers('vipSelf', { name: user.name, vip: buildVipProfile(key) }, [user.name]);
}

function pendingVipTiers(key) {
  try {
    return db.prepare(
      `SELECT tier FROM vip_applications
       WHERE name_key = ? AND status = 'pending'
       ORDER BY created_at ASC`,
    ).all(String(key || ''))
      .map((row) => row.tier)
      .filter((tier) => Boolean(VIP_TIERS[tier]));
  } catch {
    return [];
  }
}

function claimAllVipRewards(now = Date.now()) {
  let changed = 0;
  for (const key of Object.keys(users)) {
    if (claimVipDaily(key, now) > 0) {
      notifyVipChanged(key);
      changed += 1;
    }
  }
  return changed;
}

function getStudentLoginAttempts(req) {
  const ip = getClientIp(req);
  const now = Date.now();
  let entry = studentLoginFailures.get(ip);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + 5 * 60 * 1000 };
    studentLoginFailures.set(ip, entry);
  }
  return entry;
}

// ---------- 班级名单（只允许名单里的真实英文名） ----------
let allowedNames = new Map(); // 规范化后的名字 -> 名单里的写法
let nameListEnforced = false;
let nameListSignature = '';

function normalizeNameKey(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .normalize('NFKC')
    .toLowerCase();
}

async function refreshNameList() {
  try {
    const raw = await readFile(NAMELIST_FILE, 'utf8');
    if (raw === nameListSignature) return;
    const map = new Map();
    for (const line of raw.replace(/^\uFEFF/, '').split(/\r?\n/)) {
      const item = line.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
      if (!item || item.startsWith('#') || item.startsWith('//')) continue;
      const key = normalizeNameKey(item);
      if (key && !map.has(key)) map.set(key, item);
    }
    const changed =
      map.size !== allowedNames.size || [...map].some(([key, value]) => allowedNames.get(key) !== value);
    allowedNames = map;
    nameListEnforced = map.size > 0;
    nameListSignature = raw;
    if (changed) {
      console.log(
        nameListEnforced
          ? `📋 已加载班级名单：${map.size} 个名字（不在名单里的昵称无法进入）`
          : '⚠️ doc/namelist.txt 里没有有效名字，暂时不限制昵称',
      );
    }
  } catch (error) {
    if (nameListSignature !== '__missing__') {
      nameListSignature = '__missing__';
      allowedNames = new Map();
      nameListEnforced = false;
      console.warn('⚠️ 读取 doc/namelist.txt 失败，暂时不限制昵称：', error.message);
    }
  }
}

async function resolveAllowedName(raw) {
  await refreshNameList();
  const cleaned = cleanName(raw);
  if (!cleaned) return '';
  if (!nameListEnforced) return cleaned;
  return allowedNames.get(normalizeNameKey(cleaned)) || '';
}

// 把 “@英文名 消息内容” 解析成私聊对象；只认已经注册的账号
function parsePrivateMention(rawText) {
  const text = String(rawText ?? '').trim();
  if (/^@全体(?:成员)?(?=$|[\s，,：:])/.test(text)) return { to: '', text };
  if (!text.startsWith('@')) return { to: '', text };
  const lower = text.toLowerCase();
  const candidates = Object.values(users).sort((a, b) => b.name.length - a.name.length);
  for (const user of candidates) {
    const prefix = `@${user.name.toLowerCase()}`;
    if (!lower.startsWith(prefix)) continue;
    const rest = text.slice(prefix.length);
    if (rest && !/^\s/.test(rest)) continue;
    return { to: user.name, text: rest.trim() };
  }
  return { error: '找不到要私聊的同学，请用 @ 从在线列表里选人' };
}

// 聊天室里 @小 AI ... ：识别为向小 AI 提问（在私聊 @ 同学之前判断）
function parseAiRoomMention(rawText) {
  const text = String(rawText ?? '').trim();
  const match = /^@\s*(?:小\s*AI|小ai|小AI|xiao\s*ai)(?=$|[\s，,：:])[\s，,：:]*/i.exec(text);
  if (!match) return null;
  return { question: text.slice(match[0].length).trim() };
}

// ---------- 待办自然语言拆分 ----------
const TODO_BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;

function beijingToday(nowMs = Date.now()) {
  const shifted = new Date(nowMs + TODO_BEIJING_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
  };
}

function todoDateFromParts(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return '';
  if (year < 2000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function shiftTodoDate(parts, days) {
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return todoDateFromParts(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function normalizeTodoDueDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim());
  if (!match) return '';
  return todoDateFromParts(Number(match[1]), Number(match[2]), Number(match[3]));
}

function localTodoDate(value, nowMs = Date.now()) {
  const text = String(value || '').trim();
  if (!text) return '';
  const today = beijingToday(nowMs);

  const iso = text.match(/(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})日?/);
  if (iso) return todoDateFromParts(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const md = text.match(/(\d{1,2})月(\d{1,2})日?/);
  if (md) return todoDateFromParts(today.year, Number(md[1]), Number(md[2]));

  if (/今天|今日/.test(text)) return shiftTodoDate(today, 0);
  if (/明天/.test(text)) return shiftTodoDate(today, 1);
  if (/后天/.test(text)) return shiftTodoDate(today, 2);

  const weekdays = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
  const nextWeekMatch = text.match(/下(?:周|星期)([一二三四五六日天])/);
  if (nextWeekMatch) {
    const target = weekdays[nextWeekMatch[1]];
    const nextMondayOffset = 7 - ((today.weekday + 6) % 7);
    const targetOffset = nextMondayOffset + ((target + 6) % 7);
    return shiftTodoDate(today, targetOffset);
  }
  const weekMatch = text.match(/周([一二三四五六日天])/);
  if (weekMatch) {
    const target = weekdays[weekMatch[1]];
    const diff = (target - today.weekday + 7) % 7;
    return shiftTodoDate(today, diff);
  }
  return '';
}

function localParseTodoText(rawText) {
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!text) return [];
  const pieces = text
    .split(/\n|[。！？；;，,]/u)
    .map((item) => item.replace(/^(?:然后|接着|之后|还有)\s*/u, '').trim())
    .filter(Boolean);
  const tasks = [];
  for (const piece of pieces) {
    let priority = 'normal';
    if (/紧急|非常重要|马上|立刻|最高优先|要紧/.test(piece)) priority = 'high';
    if (/不急|有空再|低优先/.test(piece)) priority = 'low';
    const cleaned = piece
      .replace(/^(?:我要|我需要|记得|别忘了|计划)\s*/u, '')
      .replace(/^(?:在|于)\s*/u, '')
      .trim();
    if (!cleaned) continue;
    tasks.push({
      title: cleaned.slice(0, 120),
      notes: '',
      dueDate: localTodoDate(cleaned),
      priority,
    });
  }
  return tasks.slice(0, 30);
}

function normalizeTodoAiTask(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title ?? raw.task ?? '').replace(/\s+/g, ' ').trim();
  if (!title) return null;
  let dueDate = '';
  const rawDue = String(raw.dueDate ?? raw.date ?? '').trim();
  dueDate = normalizeTodoDueDate(rawDue) || localTodoDate(rawDue);
  const priority = ['high', 'normal', 'low'].includes(String(raw.priority).toLowerCase())
    ? String(raw.priority).toLowerCase()
    : 'normal';
  return {
    title: title.slice(0, 120),
    notes: String(raw.notes ?? '').replace(/\r\n/g, '\n').trim().slice(0, 1000),
    dueDate,
    priority,
  };
}

async function aiParseTodoText(text) {
  if (!aiRuntime?.providerConfigured()) {
    return { tasks: localParseTodoText(text), source: 'local' };
  }
  const now = Date.now();
  const beijingNow = new Date(now + TODO_BEIJING_OFFSET_MS).toISOString();
  const beijingStamp = `${beijingNow.slice(0, 10)} ${beijingNow.slice(11, 16)}`;
  const prompt = [
    '你是一个严格的待办事项拆分助手。',
    `当前北京时间是 ${beijingStamp}（UTC+8），请把自然语言转换成 JSON 数组，不要输出任何解释或 Markdown。`,
    '每个对象包含 title、notes、dueDate、priority。',
    'dueDate 必须是 YYYY-MM-DD 或空字符串。相对日期要按当前时间推算。',
    'priority 必须是 high、normal、low 三者之一。',
    '把多个任务拆成多个对象；不确定时使用 normal 和空 dueDate。',
    '只返回 JSON 数组。',
  ].join('\n');
  try {
    let content = await aiRuntime.completeForTodo(prompt, text);
    if (typeof content !== 'string') throw new Error('AI 返回格式异常');
    content = content.trim();
    const first = content.indexOf('[');
    const last = content.lastIndexOf(']');
    if (first >= 0 && last > first) content = content.slice(first, last + 1);
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed)) throw new Error('AI 没有返回任务数组');
    const tasks = parsed.map(normalizeTodoAiTask).filter(Boolean).slice(0, 30);
    if (!tasks.length) throw new Error('AI 没有拆出待办事项');
    return { tasks, source: 'ai' };
  } catch (error) {
    console.warn('AI 待办拆分失败，使用本地拆分：', error.message);
    return { tasks: localParseTodoText(text), source: 'local' };
  }
}

// ---------- 屏蔽词（脏话 / 侮辱性用语 / 首字母缩写） ----------
const FILTER_LEET_MAP = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '!': 'i',
};
let blockedMatchers = []; // { raw, type: 'compact' | 'ascii', value?, regex? }
let blockedSignature = '';

function normalizeForFilter(value) {
  return [...String(value ?? '').normalize('NFKC').toLowerCase()]
    .filter((ch) => !/[\u200B-\u200D\uFEFF\u00AD]/.test(ch))
    .map((ch) => FILTER_LEET_MAP[ch] || ch)
    .join('');
}

function parseBlockedFile(raw) {
  const terms = [];
  for (const line of String(raw || '').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const item = line.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
    if (!item || item.startsWith('#') || item.startsWith('//')) continue;
    terms.push(item);
  }
  return terms;
}

function buildBlockedMatchers(terms) {
  const seen = new Set();
  const matchers = [];
  for (const raw of terms) {
    const normalized = normalizeForFilter(raw).trim();
    if (!normalized) continue;
    const hasNonAscii = /[^a-z0-9\s]/.test(normalized);
    if (hasNonAscii) {
      // 中文（或中英混合）词：去掉空格和符号后按“包含”匹配
      const value = normalized.replace(/[^\p{L}\p{N}]/gu, '');
      if (!value) continue;
      const key = `c:${value}`;
      if (seen.has(key)) continue;
      seen.add(key);
      matchers.push({ raw, type: 'compact', value });
    } else {
      // 纯英文 / 拼音缩写：按整词匹配，字母之间允许夹空格、点、横线等，避免误伤 husband 这类单词
      const letters = normalized.replace(/[^a-z0-9]/g, '');
      if (!letters) continue;
      const key = `a:${letters}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const pattern = [...letters]
        .map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('\\s*');
      matchers.push({ raw, type: 'ascii', regex: new RegExp(`(?<![a-z0-9])${pattern}(?![a-z0-9])`) });
    }
  }
  return matchers;
}

async function refreshBlockedTerms() {
  let profanityRaw = '';
  try {
    profanityRaw = await readFile(BLOCKED_PROFANITY_FILE, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('⚠️ 读取 doc/blocked-profanity.txt 失败：', error.message);
  }
  const signature = profanityRaw;
  if (signature === blockedSignature) return;
  const profanityTerms = parseBlockedFile(profanityRaw);
  blockedMatchers = buildBlockedMatchers(profanityTerms);
  blockedSignature = signature;
  console.log(`🚫 已加载屏蔽词：${profanityTerms.length} 条（脏话、侮辱性用语和首字母缩写），共 ${blockedMatchers.length} 条规则`);
}

async function findBlockedTerm(text) {
  await refreshBlockedTerms();
  if (blockedMatchers.length === 0) return '';
  const normalized = normalizeForFilter(text);
  const compact = normalized.replace(/[^\p{L}\p{N}]/gu, '');
  const spaced = normalized.replace(/[^a-z0-9]+/g, ' ').trim();
  for (const matcher of blockedMatchers) {
    if (matcher.type === 'compact') {
      if (matcher.value && compact.includes(matcher.value)) return matcher.raw;
    } else if (matcher.regex.test(spaced)) {
      return matcher.raw;
    }
  }
  return '';
}

// ---------- 旧版 JSON / TXT 数据迁移到 SQLite ----------
async function migrateLegacyFiles() {
  const backupDir = LEGACY_BACKUP_DIR;
  let backedUp = false;
  const archive = async (name) => {
    const src = path.join(DATA_DIR, name);
    if (!existsSync(src)) return;
    mkdirSync(backupDir, { recursive: true });
    let dest = path.join(backupDir, name);
    if (existsSync(dest)) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      dest = path.join(backupDir, `${name}.${stamp}`);
    }
    await rename(src, dest);
    backedUp = true;
  };

  try {
    const src = path.join(DATA_DIR, 'users.json');
    if (existsSync(src)) {
      const parsed = JSON.parse((await readFile(src, 'utf8')).replace(/^\uFEFF/, ''));
      const insert = db.prepare('INSERT OR IGNORE INTO users (name_key, name, salt, hash, created_at) VALUES (?, ?, ?, ?, ?)');
      runInTransaction(() => {
        for (const [key, u] of Object.entries(parsed || {})) {
          if (u && typeof u.name === 'string' && typeof u.salt === 'string' && typeof u.hash === 'string') {
            insert.run(key, u.name, u.salt, u.hash, Number(u.createdAt) || Date.now());
          }
        }
      });
      await archive('users.json');
    }
  } catch (error) {
    console.warn('⚠️ 迁移 users.json 失败（旧文件保留）：', error.message);
  }

  try {
    const src = path.join(DATA_DIR, 'sessions.json');
    if (existsSync(src)) {
      const parsed = JSON.parse((await readFile(src, 'utf8')).replace(/^\uFEFF/, ''));
      const insert = db.prepare('INSERT OR IGNORE INTO sessions (token, name, created_at, expires_at) VALUES (?, ?, ?, ?)');
      runInTransaction(() => {
        for (const [token, s] of Object.entries(parsed || {})) {
          if (s && typeof s.name === 'string' && typeof s.expiresAt === 'number') {
            insert.run(token, s.name, Number(s.createdAt) || Date.now(), s.expiresAt);
          }
        }
      });
      await archive('sessions.json');
    }
  } catch (error) {
    console.warn('⚠️ 迁移 sessions.json 失败（旧文件保留）：', error.message);
  }

  try {
    const src = path.join(DATA_DIR, 'messages.json');
    if (existsSync(src)) {
      const parsed = JSON.parse((await readFile(src, 'utf8')).replace(/^\uFEFF/, ''));
      const insert = db.prepare('INSERT OR IGNORE INTO messages (id, name, cid, uid, text, time) VALUES (?, ?, ?, ?, ?, ?)');
      if (Array.isArray(parsed)) {
        runInTransaction(() => {
          for (const m of parsed) {
            if (m && typeof m.id === 'string' && typeof m.name === 'string' && typeof m.text === 'string' && typeof m.time === 'number') {
              insert.run(m.id, m.name, String(m.cid ?? ''), String(m.uid ?? ''), m.text, m.time);
            }
          }
        });
      }
      await archive('messages.json');
    }
  } catch (error) {
    console.warn('⚠️ 迁移 messages.json 失败（旧文件保留）：', error.message);
  }

  try {
    const src = path.join(DATA_DIR, 'private-messages.json');
    if (existsSync(src)) {
      const parsed = JSON.parse((await readFile(src, 'utf8')).replace(/^\uFEFF/, ''));
      const insert = db.prepare('INSERT OR IGNORE INTO private_messages (id, from_name, to_name, text, time) VALUES (?, ?, ?, ?, ?)');
      if (Array.isArray(parsed)) {
        runInTransaction(() => {
          for (const m of parsed) {
            if (m && typeof m.id === 'string' && typeof m.from === 'string' && typeof m.to === 'string' && typeof m.text === 'string' && typeof m.time === 'number') {
              insert.run(m.id, m.from, m.to, m.text, m.time);
            }
          }
        });
      }
      await archive('private-messages.json');
    }
  } catch (error) {
    console.warn('⚠️ 迁移 private-messages.json 失败（旧文件保留）：', error.message);
  }

  try {
    const src = path.join(DATA_DIR, 'moderation.json');
    if (existsSync(src)) {
      const data = JSON.parse((await readFile(src, 'utf8')).replace(/^\uFEFF/, ''));
      const insert = db.prepare('INSERT OR REPLACE INTO moderation (uid, type, name, since) VALUES (?, ?, ?, ?)');
      runInTransaction(() => {
        for (const [uid, info] of Object.entries(data.muted || {})) {
          if (uid && info && typeof info === 'object') insert.run(uid, 'mute', cleanName(info.name) || '未知同学', Number(info.since) || Date.now());
        }
        for (const [uid, info] of Object.entries(data.banned || {})) {
          if (uid && info && typeof info === 'object') insert.run(uid, 'ban', cleanName(info.name) || '未知同学', Number(info.since) || Date.now());
        }
      });
      await archive('moderation.json');
    }
  } catch (error) {
    console.warn('⚠️ 迁移 moderation.json 失败（旧文件保留）：', error.message);
  }

  try {
    const src = path.join(DATA_DIR, 'admin-password.txt');
    if (existsSync(src)) {
      const value = (await readFile(src, 'utf8')).trim();
      if (value && !getSetting('admin_password')) setSetting('admin_password', value);
      await archive('admin-password.txt');
    }
  } catch (error) {
    console.warn('⚠️ 迁移 admin-password.txt 失败（旧文件保留）：', error.message);
  }

  if (backedUp) {
    console.log(`📦 旧版 JSON 数据已经迁移到 SQLite；旧文件已备份到 ${backupDir}`);
  }
}

await migrateLegacyFiles();

// ---------- 管理员密码 ----------
let adminPassword = (process.env.ADMIN_PASSWORD || '').trim();
const ADMIN_PASSWORD_FROM_ENV = Boolean(adminPassword);
let adminPasswordGenerated = false;

if (!adminPassword) {
  adminPassword = getSetting('admin_password').trim();
  if (!adminPassword) {
    const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
    adminPassword = [...randomBytes(8)].map((byte) => alphabet[byte % alphabet.length]).join('');
    setSetting('admin_password', adminPassword);
    adminPasswordGenerated = true;
  }
}

const adminTokens = new Map(); // token -> 过期时间戳
const adminActors = new Map(); // token -> { actor, super, createdAt }
const loginAttempts = new Map(); // ip -> { count, resetAt }

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const first = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '';
  return first || req.socket.remoteAddress || 'unknown';
}

function passwordMatches(input) {
  const a = createHash('sha256').update(String(input ?? '')).digest();
  const b = createHash('sha256').update(adminPassword).digest();
  return timingSafeEqual(a, b);
}

function parseCookies(header) {
  const result = {};
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(value);
    } catch {
      result[key] = value;
    }
  }
  return result;
}

function getAdminToken(req) {
  return parseCookies(req.headers.cookie || '')[ADMIN_COOKIE] || '';
}

function isAdmin(req) {
  const token = getAdminToken(req);
  if (!token) return false;
  const expires = adminTokens.get(token);
  if (!expires) return false;
  if (expires < Date.now()) {
    adminTokens.delete(token);
    return false;
  }
  return true;
}

function adminCookie(req, value, maxAgeSeconds) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const secure = proto === 'https' ? '; Secure' : '';
  return `${ADMIN_COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSeconds}${secure}`;
}

// ---------- 管理员角色、登录会话持久化、审计与回收站 ----------
const ADMIN_PERMISSIONS = ['moderation', 'accounts', 'wallet', 'system'];
const ADMIN_PERMISSION_LABELS = {
  moderation: '内容管理（禁言、封禁、删消息、回收站、置顶公告）',
  accounts: '账号管理（注册审批、注册方式、重置密码）',
  wallet: '五三币与 VIP（改余额、审核申请）',
  system: '系统（备份恢复、角色分配、AI 与部署设置）',
};

function loadAdminSessions() {
  try {
    const now = Date.now();
    const rows = db.prepare('SELECT * FROM admin_sessions WHERE expires_at > ?').all(now);
    for (const row of rows) {
      adminTokens.set(String(row.token), Number(row.expires_at));
      adminActors.set(String(row.token), {
        actor: String(row.actor || 'admin'),
        super: row.role === 'super',
        createdAt: Number(row.created_at) || now,
      });
    }
    db.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').run(now);
  } catch (error) {
    console.warn('恢复管理员登录会话失败：', error.message);
  }
}

function createAdminSession(req, { actor = 'admin', isSuper = true, role = 'super' } = {}) {
  const token = randomBytes(24).toString('hex');
  const now = Date.now();
  const expires = now + ADMIN_TOKEN_TTL_MS;
  adminTokens.set(token, expires);
  adminActors.set(token, { actor, super: isSuper, createdAt: now });
  try {
    db.prepare(
      'INSERT INTO admin_sessions (token, actor, role, created_at, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(token, actor, role, now, expires, getClientIp(req), String(req.headers['user-agent'] || '').slice(0, 200));
  } catch (error) {
    console.warn('保存管理员登录会话失败：', error.message);
  }
  return token;
}

function destroyAdminSession(token) {
  if (!token) return;
  adminTokens.delete(token);
  adminActors.delete(token);
  try {
    db.prepare('DELETE FROM admin_sessions WHERE token = ?').run(token);
  } catch {
    // ignore
  }
}

function getAdminSession(req) {
  if (!isAdmin(req)) return null;
  const token = getAdminToken(req);
  const actor = adminActors.get(token) || { actor: 'admin', super: true };
  return { token, actor: actor.actor, super: Boolean(actor.super) };
}

function getAdminRolesSetting() {
  try {
    const parsed = JSON.parse(getSetting('admin_roles') || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function getAdminRolePerms(actorName) {
  const key = normalizeNameKey(actorName);
  const roles = getAdminRolesSetting();
  const list = Array.isArray(roles[key]) ? roles[key] : null;
  if (!list) return [...ADMIN_PERMISSIONS];
  if (list.includes('all')) return [...ADMIN_PERMISSIONS];
  return ADMIN_PERMISSIONS.filter((perm) => list.includes(perm));
}

function adminCan(req, permission) {
  const session = getAdminSession(req);
  if (!session) return false;
  if (session.super) return true;
  if (!permission) return true;
  return getAdminRolePerms(session.actor).includes(permission);
}

function adminPermissionList(req) {
  const session = getAdminSession(req);
  if (!session) return [];
  if (session.super) return [...ADMIN_PERMISSIONS];
  return getAdminRolePerms(session.actor);
}

function adminPermissionForAction(action) {
  if (['mute', 'unmute', 'kick', 'ban', 'unban', 'deleteMessage', 'clearMessages', 'restoreMessage', 'deleteRecycle', 'clearRecycle', 'setPinnedNotice', 'setRoomNotice'].includes(action)) return 'moderation';
  if (['approveSignup', 'rejectSignup', 'setSignupPolicy', 'resetUserPassword'].includes(action)) return 'accounts';
  if (['setUserWallet', 'approveVip', 'rejectVip'].includes(action)) return 'wallet';
  if (['setAdminRoles', 'createBackup', 'restoreBackup', 'revokeAdminSession', 'saveAiConfig', 'saveDeployConfig'].includes(action)) return 'system';
  return 'system';
}

function audit(actor, action, detail = '', target = '', role = '') {
  try {
    db.prepare('INSERT INTO audit_log (time, actor, role, action, detail, target) VALUES (?, ?, ?, ?, ?, ?)')
      .run(Date.now(), String(actor || '系统').slice(0, 60), String(role || '').slice(0, 30), String(action || '').slice(0, 80), String(detail || '').slice(0, 600), String(target || '').slice(0, 120));
  } catch (error) {
    console.warn('写入审计日志失败：', error.message);
  }
  try {
    const count = db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
    if (Number(count) > 2000) db.prepare('DELETE FROM audit_log WHERE id NOT IN (SELECT id FROM audit_log ORDER BY id DESC LIMIT 1500)').run();
  } catch {
    // ignore
  }
}

function listAudit(limit = 80) {
  try {
    return db.prepare('SELECT id, time, actor, role, action, detail, target FROM audit_log ORDER BY id DESC LIMIT ?')
      .all(Math.min(300, Math.max(1, Number(limit) || 80)))
      .map((row) => ({
        id: Number(row.id),
        time: Number(row.time),
        actor: String(row.actor || ''),
        role: String(row.role || ''),
        action: String(row.action || ''),
        detail: String(row.detail || ''),
        target: String(row.target || ''),
      }));
  } catch {
    return [];
  }
}

function moveToRecycle(message, deletedBy = '', reason = '') {
  if (!message || !message.id) return false;
  try {
    db.prepare(
      `INSERT INTO message_recycle (id, payload, deleted_at, deleted_by, reason) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, deleted_at = excluded.deleted_at, deleted_by = excluded.deleted_by, reason = excluded.reason`,
    ).run(String(message.id), JSON.stringify(message), Date.now(), String(deletedBy || '').slice(0, 60), String(reason || '').slice(0, 80));
    return true;
  } catch (error) {
    console.warn('移入回收站失败：', error.message);
    return false;
  }
}

function listRecycle(limit = 100) {
  try {
    return db.prepare('SELECT * FROM message_recycle ORDER BY deleted_at DESC LIMIT ?').all(Math.min(200, Math.max(1, Number(limit) || 100)))
      .map((row) => {
        const payload = (() => { try { return JSON.parse(row.payload); } catch { return {}; } })();
        return {
          id: String(row.id),
          name: String(payload.name || ''),
          text: String(payload.text || ''),
          time: Number(payload.time) || 0,
          deletedAt: Number(row.deleted_at) || 0,
          deletedBy: String(row.deleted_by || ''),
          reason: String(row.reason || ''),
        };
      });
  } catch {
    return [];
  }
}

function restoreRecycledMessage(id, actorName = '管理员') {
  let row = null;
  try {
    row = db.prepare('SELECT * FROM message_recycle WHERE id = ?').get(String(id || ''));
  } catch {
    row = null;
  }
  if (!row) return { ok: false, error: '回收站里找不到这条消息' };
  let payload = null;
  try {
    payload = JSON.parse(row.payload);
  } catch {
    payload = null;
  }
  if (!payload || !payload.id) return { ok: false, error: '这条回收记录已经损坏，无法恢复' };
  if (history.some((item) => item.id === payload.id)) {
    db.prepare('DELETE FROM message_recycle WHERE id = ?').run(String(id));
    return { ok: false, error: '这条消息已经在聊天室里了' };
  }
  db.prepare('DELETE FROM message_recycle WHERE id = ?').run(String(id));
  history.push(payload);
  history.sort((a, b) => Number(a.time) - Number(b.time));
  if (history.length > MAX_HISTORY) history = history.slice(-MAX_HISTORY);
  persistHistory();
  broadcast('message', payload);
  audit(actorName, '恢复消息', `恢复 ${payload.name || '未知'} 的消息：${String(payload.text || '').slice(0, 60)}`, String(payload.id));
  return { ok: true, message: payload };
}

// ---------- 备份 / 恢复 / 存储空间 ----------
function dataDirSize(dir = DATA_DIR) {
  let total = 0;
  try {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) total += dataDirSize(full);
      else if (entry.isFile()) total += statSync(full).size;
    }
  } catch {
    // ignore
  }
  return total;
}

function storageInfo() {
  let totalBytes = 0;
  let freeBytes = 0;
  try {
    const st = statfsSync(DATA_DIR);
    totalBytes = Number(st.blocks) * Number(st.bsize);
    freeBytes = Number(st.bavail) * Number(st.bsize);
  } catch {
    // 某些平台不支持 statfs
  }
  const dirBytes = dataDirSize();
  const usedPct = totalBytes ? Math.round(((totalBytes - freeBytes) / totalBytes) * 100) : 0;
  return {
    dirBytes,
    totalBytes,
    freeBytes,
    usedPct,
    warning: totalBytes ? (freeBytes < 60 * 1024 * 1024 || usedPct >= 90) : false,
    lastBackupAt: Number(getSetting('last_backup_at')) || 0,
    lastRestoreAt: Number(getSetting('last_restore_at')) || 0,
  };
}

function buildBackupPayload() {
  const tmp = path.join(DATA_DIR, `backup-${randomUUID()}.sqlite`);
  try {
    db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`);
    const dbBytes = readFileSync(tmp);
    const secretPath = path.join(DATA_DIR, 'ai-secret.key');
    const secretKeyBase64 = existsSync(secretPath) ? readFileSync(secretPath).toString('base64') : '';
    return {
      format: 'g53-backup-v1',
      createdAt: Date.now(),
      app: ROOM_NAME,
      dbBase64: dbBytes.toString('base64'),
      secretKeyBase64,
    };
  } finally {
    try { unlinkSync(tmp); } catch { /* ignore */ }
  }
}

function restoreBackupPayload(payload) {
  if (!payload || payload.format !== 'g53-backup-v1' || typeof payload.dbBase64 !== 'string') {
    throw Object.assign(new Error('备份文件格式不正确，需要本网站导出的 g53-backup-v1 JSON'), { status: 400 });
  }
  const bytes = Buffer.from(payload.dbBase64, 'base64');
  if (bytes.length < 100 || bytes.length > 60 * 1024 * 1024) {
    throw Object.assign(new Error('备份数据库大小不正常'), { status: 400 });
  }
  if (bytes.subarray(0, 15).toString('latin1') !== 'SQLite format 3') {
    throw Object.assign(new Error('备份里的数据库不是有效的 SQLite 文件'), { status: 400 });
  }
  const tmp = path.join(DATA_DIR, `restore-${randomUUID()}.sqlite`);
  writeFileSync(tmp, bytes);
  let bak = null;
  try {
    bak = new DatabaseSync(tmp, { readOnly: true });
    const check = bak.prepare('PRAGMA integrity_check').get();
    if (!check || String(Object.values(check)[0]).toLowerCase() !== 'ok') throw new Error('备份数据库完整性校验失败');
    const bakTables = bak.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map((row) => String(row.name));
    for (const required of ['users', 'settings', 'messages', 'todo_tasks', 'vip_wallets', 'sessions']) {
      if (!bakTables.includes(required)) throw new Error(`备份缺少必要的表：${required}`);
    }
    bak.close();
    bak = null;
    db.exec(`ATTACH DATABASE '${tmp.replace(/'/g, "''")}' AS bak`);
    let restoredTables = 0;
    try {
      const mainTables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map((row) => String(row.name)));
      const keep = new Set(['audit_log', 'admin_sessions']);
      const targets = bakTables.filter((table) => mainTables.has(table) && !keep.has(table));
      const columnsOf = (schema, table) => db.prepare(`PRAGMA ${schema}.table_info("${String(table).replace(/"/g, '""')}")`).all().map((column) => String(column.name)).join(',');
      for (const table of targets) {
        if (columnsOf('main', table) !== columnsOf('bak', table)) {
          throw new Error(`备份与当前版本的数据结构不一致（表 ${table}）`);
        }
      }
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const table of targets) {
          db.exec(`DELETE FROM main."${table}"`);
          db.exec(`INSERT INTO main."${table}" SELECT * FROM bak."${table}"`);
          restoredTables += 1;
        }
        db.exec('COMMIT');
      } catch (error) {
        try { db.exec('ROLLBACK'); } catch { /* ignore */ }
        throw error;
      }
    } finally {
      try { db.exec('DETACH DATABASE bak'); } catch { /* ignore */ }
    }
    if (payload.secretKeyBase64 && !process.env.AI_SECRET_KEY) {
      const key = Buffer.from(String(payload.secretKeyBase64), 'base64').toString('utf8').trim();
      if (/^[0-9a-f]{64}$/i.test(key)) {
        writeFileSync(path.join(DATA_DIR, 'ai-secret.key'), key, { mode: 0o600 });
        try { aiRuntime?.resetSecretCache?.(); } catch { /* ignore */ }
      }
    }
    return { tables: restoredTables };
  } finally {
    try { bak?.close(); } catch { /* ignore */ }
    try { unlinkSync(tmp); } catch { /* ignore */ }
  }
}

async function reloadAllStateAfterRestore() {
  await loadHistory();
  await loadPrivateHistory();
  await loadModeration();
  await loadUsers();
  await loadVipWallets();
  await loadSessions();
  await refreshNameList();
  await refreshBlockedTerms();
  try { claimAllVipRewards(); } catch { /* ignore */ }
}

// ---------- 在线连接（SSE 实时推送） ----------
// connId -> { res, name, cid, uid, joinedAt }
const clients = new Map();
const rateLimits = new Map(); // cid -> [时间戳...]

function sendEvent(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function onlineNames() {
  return [...new Set([...clients.values()].map((c) => c.name))];
}

function onlineUsers() {
  const map = new Map();
  for (const client of clients.values()) {
    const entry = map.get(client.uid) || {
      uid: client.uid,
      names: new Set(),
      connections: 0,
      joinedAt: client.joinedAt,
    };
    entry.names.add(client.name);
    entry.connections += 1;
    entry.joinedAt = Math.min(entry.joinedAt, client.joinedAt);
    map.set(client.uid, entry);
  }
  return [...map.values()]
    .map((entry) => ({
      uid: entry.uid,
      name: [...entry.names].join('、'),
      connections: entry.connections,
      joinedAt: entry.joinedAt,
      muted: muted.has(entry.uid),
    }))
    .sort((a, b) => a.joinedAt - b.joinedAt);
}

// 班级名单里的所有人（用于前端“全班同学”列表和 @ 选人）
async function getMemberList() {
  await refreshNameList();
  const online = new Set(onlineNames());
  const members = [];
  const seen = new Set();
  for (const name of allowedNames.values()) {
    const key = normalizeNameKey(name);
    if (seen.has(key)) continue;
    seen.add(key);
    const user = users[key];
    members.push({
      name,
      registered: Boolean(user),
      online: online.has(name),
      avatar: user ? avatarUrlFor(user) : '',
      vip: user ? vipTierFor(key) : '',
    });
  }
  if (members.length === 0) {
    for (const user of Object.values(users)) {
      const key = normalizeNameKey(user.name);
      members.push({
        name: user.name,
        registered: true,
        online: online.has(user.name),
        avatar: avatarUrlFor(user),
        vip: vipTierFor(key),
      });
    }
  }
  return members;
}

function removeClient(connId) {
  if (!clients.has(connId)) return;
  clients.delete(connId);
  broadcastOnline();
  cleanupCallsForOffline();
}

function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const [connId, client] of clients) {
    try {
      client.res.write(payload);
    } catch {
      clients.delete(connId);
    }
  }
}

function sendToUsers(event, data, names) {
  const wanted = new Set(names);
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const [connId, client] of clients) {
    if (!wanted.has(client.name)) continue;
    try {
      client.res.write(payload);
    } catch {
      clients.delete(connId);
    }
  }
}

function broadcastOnline() {
  broadcast('online', { names: onlineNames() });
}

function notifyUid(uid, event, data) {
  for (const client of clients.values()) {
    if (client.uid !== uid) continue;
    try {
      sendEvent(client.res, event, data);
    } catch {
      // ignore
    }
  }
}

function closeUid(uid, event, data) {
  let removed = false;
  for (const [connId, client] of [...clients]) {
    if (client.uid !== uid) continue;
    try {
      sendEvent(client.res, event, data);
      client.res.end();
    } catch {
      // ignore
    }
    clients.delete(connId);
    removed = true;
  }
  if (removed) broadcastOnline();
}

function closeUidByName(nameKey, event) {
  for (const [connId, client] of [...clients]) {
    if (normalizeNameKey(client.name) !== nameKey) continue;
    try {
      sendEvent(client.res, event, { reason: '你的密码已被管理员重置，请重新登录。' });
      client.res.end();
    } catch {
      // ignore
    }
    clients.delete(connId);
  }
  broadcastOnline();
}

function findClientByCid(cid) {
  let found = null;
  for (const client of clients.values()) {
    if (client.cid === cid) found = client;
  }
  return found;
}

// ---------- 工具函数 ----------
function cleanName(value) {
  const cleaned = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return [...cleaned].slice(0, MAX_NAME_LENGTH).join('');
}

function cleanCid(value) {
  const cid = String(value ?? '').trim();
  return /^[A-Za-z0-9_-]{1,64}$/.test(cid) ? cid : '';
}

// ---------- 自定义头像 ----------
function avatarUrlFor(user) {
  if (!user || !user.avatar) return '';
  return `/api/avatar?name=${encodeURIComponent(user.name)}&v=${Number(user.avatar.updatedAt) || 0}`;
}

// 只根据图片文件头识别真实格式，不信任浏览器声明的类型
function detectAvatarMime(data) {
  if (!Buffer.isBuffer(data)) return '';
  if (
    data.length >= 8 &&
    data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47 &&
    data[4] === 0x0d && data[5] === 0x0a && data[6] === 0x1a && data[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    data.length >= 12 &&
    data.subarray(0, 4).toString('ascii') === 'RIFF' &&
    data.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return '';
}

function parseAvatarDataUrl(value) {
  if (typeof value !== 'string') return null;
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return null;
  const base64 = match[2];
  if (base64.length % 4 !== 0) return null;
  if (base64.length > Math.ceil(AVATAR_MAX_BYTES / 3) * 4) return null;
  const data = Buffer.from(base64, 'base64');
  if (data.length < 1 || data.length > AVATAR_MAX_BYTES) return null;
  const mime = detectAvatarMime(data);
  if (!mime || mime !== match[1]) return null;
  return { mime, data };
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req, limit = 10_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('消息内容太大了'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error('消息格式不正确'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function isFlooding(cid) {
  const now = Date.now();
  const recent = (rateLimits.get(cid) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_MESSAGES) {
    rateLimits.set(cid, recent);
    return true;
  }
  recent.push(now);
  rateLimits.set(cid, recent);
  return false;
}

function blockReason(uid) {
  if (banned.has(uid)) return 'ban';
  if ((kicks.get(uid) || 0) > Date.now()) return 'kick';
  if (muted.has(uid)) return 'mute';
  return '';
}

// ---------- 53 班级小工具：五三投票 / 五三荣誉榜 ----------
const POLL_QUESTION_MAX = 120;
const POLL_OPTION_MAX = 60;
const POLL_MIN_OPTIONS = 2;
const POLL_MAX_OPTIONS = 8;
const POLL_LIST_LIMIT = 100;
const POLL_CREATE_WINDOW_MS = 10 * 60 * 1000;
const POLL_CREATE_MAX = 5;
const pollCreateLog = new Map(); // nameKey -> 发起投票的时间戳[]

function cleanShortText(value) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}

function pollIsAdmin(req, viewerKey) {
  return isAdmin(req) || ADMIN_NAMES.has(viewerKey);
}

function sanitizePollOptions(rawOptions) {
  if (!Array.isArray(rawOptions)) return { error: `请至少写 ${POLL_MIN_OPTIONS} 个选项` };
  const options = [];
  for (const raw of rawOptions) {
    const text = cleanShortText(raw);
    if (!text) continue;
    if ([...text].length > POLL_OPTION_MAX) return { error: `每个选项最多 ${POLL_OPTION_MAX} 个字` };
    const key = normalizeNameKey(text);
    if (options.some((item) => normalizeNameKey(item) === key)) return { error: `选项「${text}」重复了` };
    options.push(text);
  }
  if (options.length < POLL_MIN_OPTIONS) return { error: `至少需要 ${POLL_MIN_OPTIONS} 个不一样的选项` };
  if (options.length > POLL_MAX_OPTIONS) return { error: `最多只能有 ${POLL_MAX_OPTIONS} 个选项` };
  return { options };
}

function readPollRow(id) {
  try {
    return db.prepare('SELECT * FROM polls WHERE id = ?').get(String(id || '')) || null;
  } catch {
    return null;
  }
}

function pollOptionsOf(row) {
  try {
    const parsed = JSON.parse(row.options);
    return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
  } catch {
    return [];
  }
}

function buildPollPayload(row, viewerKey, adminViewer = false) {
  const options = pollOptionsOf(row);
  const counts = new Array(options.length).fill(0);
  let totalVotes = 0;
  let myVote = -1;
  try {
    const votes = db.prepare('SELECT name_key, option_index FROM poll_votes WHERE poll_id = ?').all(row.id);
    for (const vote of votes) {
      const index = Number(vote.option_index);
      if (!Number.isInteger(index) || index < 0 || index >= options.length) continue;
      counts[index] += 1;
      totalVotes += 1;
      if (vote.name_key === viewerKey) myVote = index;
    }
  } catch (error) {
    console.warn('读取投票结果失败：', error.message);
  }
  return {
    id: row.id,
    question: row.question,
    options: options.map((text, index) => ({ text, votes: counts[index] })),
    totalVotes,
    myVote,
    createdBy: row.created_by,
    createdAt: Number(row.created_at),
    closed: Boolean(row.closed_at),
    closedAt: row.closed_at ? Number(row.closed_at) : null,
    closedBy: row.closed_by || '',
    canManage: Boolean(adminViewer || viewerKey === row.created_by_key),
  };
}

function listPollPayloads(viewerKey, adminViewer) {
  let rows = [];
  try {
    rows = db
      .prepare('SELECT * FROM polls ORDER BY (closed_at IS NULL) DESC, created_at DESC LIMIT ?')
      .all(POLL_LIST_LIMIT);
  } catch (error) {
    console.warn('读取投票列表失败：', error.message);
  }
  return rows.map((row) => buildPollPayload(row, viewerKey, adminViewer));
}

function buildLeaderboardPayload(viewerKey) {
  const rows = [];
  for (const key of Object.keys(users)) {
    const user = users[key];
    if (!user) continue;
    const wallet = vipWallets.get(key);
    const tier = wallet && VIP_TIERS[wallet.tier] ? wallet.tier : '';
    rows.push({
      key,
      name: user.name,
      coins: wallet ? Math.max(0, Math.floor(Number(wallet.coins) || 0)) : 0,
      tier,
      tierName: tier ? VIP_TIERS[tier].name : '',
      tierRank: tier ? VIP_TIERS[tier].rank : 0,
      avatar: avatarUrlFor(user),
    });
  }
  rows.sort(
    (a, b) =>
      b.coins - a.coins ||
      b.tierRank - a.tierRank ||
      a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
  );
  const ranking = rows.map((row, index) => ({
    rank: index + 1,
    name: row.name,
    coins: row.coins,
    tier: row.tier,
    tierName: row.tierName,
    avatar: row.avatar,
    isMe: row.key === viewerKey,
  }));
  const totalCoins = rows.reduce((sum, row) => sum + row.coins, 0);
  return {
    updatedAt: Date.now(),
    ranking,
    me: ranking.find((row) => row.isMe) || null,
    stats: {
      students: rows.length,
      totalCoins,
      averageCoins: rows.length ? Math.round(totalCoins / rows.length) : 0,
      vipCount: rows.filter((row) => row.tier).length,
    },
  };
}

// ---------- 语音消息、语音通话信令、离线推送（Web Push） ----------
const VOICE_MESSAGE_TEXT = '[语音消息]';

function normalizeVoiceMime(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw) return '';
  const parts = raw.split(';').map((part) => part.trim()).filter(Boolean);
  const base = parts.shift();
  const allowed = new Set([
    'audio/webm',
    'audio/ogg',
    'audio/mp4',
    'audio/mpeg',
    'audio/wav',
    'audio/x-wav',
    'audio/x-m4a',
    'audio/aac',
  ]);
  if (!allowed.has(base)) return '';
  let codecs = '';
  for (const part of parts) {
    if (part.startsWith('codecs=')) codecs = part.slice(7).replace(/["']/g, '').trim();
  }
  if (codecs && !/^[a-z0-9._,+-]{1,60}$/i.test(codecs)) return base;
  return codecs ? `${base};codecs=${codecs}` : base;
}

function parseVoiceDataUrl(value) {
  if (typeof value !== 'string') return null;
  const comma = value.indexOf(',');
  if (comma < 0) return null;
  const head = value.slice(0, comma);
  if (!head.startsWith('data:') || !head.endsWith(';base64')) return null;
  const mime = normalizeVoiceMime(head.slice('data:'.length, -';base64'.length));
  if (!mime) return null;
  const base64 = value.slice(comma + 1);
  if (base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;
  if (base64.length > Math.ceil(VOICE_MAX_BYTES / 3) * 4) return null;
  const data = Buffer.from(base64, 'base64');
  if (!data.length || data.length > VOICE_MAX_BYTES) return null;
  return { mime, data };
}

// —— 语音通话：服务器只做信令转发（SDP / ICE），声音是同学之间 WebRTC 直连 ——
const calls = new Map(); // callId -> { id, callerKey, callerName, calleeKey, calleeName, status, createdAt, lastActivity }

function isNameOnline(name) {
  const key = normalizeNameKey(name);
  for (const client of clients.values()) {
    if (normalizeNameKey(client.name) === key) return true;
  }
  return false;
}

function findActiveCall(nameKey) {
  for (const call of calls.values()) {
    if (call.callerKey === nameKey || call.calleeKey === nameKey) return call;
  }
  return null;
}

function cleanupStaleCalls(now = Date.now()) {
  for (const [id, call] of [...calls]) {
    if (call.status === 'ringing' && now - call.createdAt >= CALL_RING_TIMEOUT_MS) {
      calls.delete(id);
      sendToUsers('callEnded', { callId: id, reason: 'timeout' }, [call.callerName, call.calleeName]);
      continue;
    }
    // 已经接通的通话不会自动超时；只有异常残留很长时间才清掉，避免一直占线
    if (call.status !== 'ringing' && now - (call.lastActivity || call.createdAt) > 2 * 60 * 60 * 1000) {
      calls.delete(id);
    }
  }
}

function cleanupCallsForOffline() {
  for (const [id, call] of [...calls]) {
    const callerOnline = isNameOnline(call.callerName);
    const calleeOnline = isNameOnline(call.calleeName);
    if (callerOnline && calleeOnline) continue;
    calls.delete(id);
    sendToUsers('callEnded', { callId: id, reason: 'ended' }, [call.callerName, call.calleeName]);
  }
}

// —— 离线推送：网页没打开（没有 SSE 连接）时，由系统通知提醒 ——
let vapidCache = null;

function getVapidKeys() {
  if (vapidCache) return vapidCache;
  try {
    const stored = JSON.parse(getSetting('web_push_vapid') || 'null');
    if (stored && typeof stored.publicKey === 'string' && stored.privateKeyJwk && stored.privateKeyJwk.d) {
      vapidCache = {
        publicKey: stored.publicKey,
        privateKey: createPrivateKey({ key: stored.privateKeyJwk, format: 'jwk' }),
      };
      return vapidCache;
    }
  } catch {
    // 密钥损坏时重新生成
  }
  const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const privateKeyJwk = pair.privateKey.export({ format: 'jwk' });
  const publicKey = Buffer.concat([
    Buffer.from([0x04]),
    Buffer.from(privateKeyJwk.x, 'base64url'),
    Buffer.from(privateKeyJwk.y, 'base64url'),
  ]).toString('base64url');
  setSetting('web_push_vapid', JSON.stringify({ publicKey, privateKeyJwk }));
  vapidCache = { publicKey, privateKey: createPrivateKey({ key: privateKeyJwk, format: 'jwk' }) };
  return vapidCache;
}

function buildVapidAuthorization(endpoint) {
  const vapid = getVapidKeys();
  const audience = new URL(endpoint).origin;
  const header = Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })).toString('base64url');
  const claims = Buffer.from(
    JSON.stringify({
      aud: audience,
      exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
      sub: String(process.env.WEB_PUSH_SUBJECT || 'https://g5-3-chatroom-production.up.railway.app/').slice(0, 240),
    }),
  ).toString('base64url');
  const unsigned = `${header}.${claims}`;
  const signature = signPayload('sha256', Buffer.from(unsigned), {
    key: vapid.privateKey,
    dsaEncoding: 'ieee-p1363',
  }).toString('base64url');
  return `vapid t=${unsigned}.${signature}, k=${vapid.publicKey}`;
}

async function sendWebPush(subscription, payload) {
  if (!subscription || !subscription.endpoint || !subscription.p256dh || !subscription.auth) return false;
  let endpointUrl;
  try {
    endpointUrl = new URL(subscription.endpoint);
  } catch {
    return false;
  }
  if (endpointUrl.protocol !== 'https:') return false;
  let body;
  try {
    body = encryptWebPushPayload(subscription, Buffer.from(JSON.stringify(payload), 'utf8'));
  } catch (error) {
    console.warn('⚠️ Web Push 加密失败：', error.message);
    return false;
  }
  let authorization;
  try {
    authorization = buildVapidAuthorization(subscription.endpoint);
  } catch (error) {
    console.warn('⚠️ Web Push 签名失败：', error.message);
    return false;
  }
  try {
    const response = await fetch(subscription.endpoint, {
      method: 'POST',
      headers: {
        TTL: String(PUSH_TTL_SECONDS),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        Urgency: 'normal',
        Authorization: authorization,
      },
      body,
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) return true;
    const detail = await response.text().catch(() => '');
    if (response.status === 404 || response.status === 410) {
      try {
        db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(subscription.endpoint);
      } catch {
        // ignore
      }
    } else {
      console.warn('⚠️ Web Push 被推送服务拒绝：', response.status, detail.slice(0, 200));
    }
  } catch (error) {
    console.warn('⚠️ Web Push 发送失败：', error.message);
  }
  return false;
}

function buildPushPreview(message, isPrivate) {
  let preview = message && message.kind === 'voice'
    ? '🎤 发来一条语音消息'
    : String((message && message.text) || '').replace(/\s+/g, ' ').trim();
  if (!preview) preview = '有新消息';
  const chars = [...preview];
  if (chars.length > 90) preview = `${chars.slice(0, 90).join('')}…`;
  return isPrivate ? preview : `${message.name}：${preview}`;
}

function scheduleOfflinePush(message, isPrivate = false) {
  try {
    const onlineKeys = new Set([...clients.values()].map((client) => normalizeNameKey(client.name)));
    setImmediate(() => {
      (async () => {
        let rows = [];
        try {
          rows = db.prepare('SELECT endpoint, name_key, p256dh, auth FROM push_subscriptions').all();
        } catch {
          return;
        }
        if (!rows.length) return;
        const senderKey = normalizeNameKey(isPrivate ? message.from : message.name);
        const recipientKey = isPrivate ? normalizeNameKey(message.to) : '';
        for (const row of rows) {
          const key = String(row.name_key || '');
          if (isPrivate) {
            if (key !== recipientKey) continue;
          } else if (key === senderKey) {
            continue;
          }
          if (onlineKeys.has(key)) continue; // 页面开着，会收到原来的“清泉叮咚”和实时消息
          const payload = {
            title: isPrivate ? `${message.from} 私聊了你` : 'G5-3 聊天室',
            body: buildPushPreview(message, isPrivate),
            icon: '/branding/53-logo-icon.png',
            badge: '/branding/53-logo-icon.png',
            url: '/',
            tag: `g53-${isPrivate ? 'pm' : 'msg'}-${message.id}`,
            at: message.time,
          };
          await sendWebPush(row, payload);
        }
      })().catch((error) => console.warn('⚠️ 离线推送出错：', error.message));
    });
  } catch (error) {
    console.warn('⚠️ 准备离线推送失败：', error.message);
  }
}

function buildAdminState() {
  const todoRows = db.prepare(
    `SELECT id,name_key,title,notes,due_date,priority,completed,completed_at,created_at,updated_at
     FROM todo_tasks
     ORDER BY name_key ASC, completed ASC,
       CASE WHEN due_date='' THEN '9999-12-31' ELSE due_date END ASC,
       CASE priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,
       created_at DESC`,
  ).all();
  const todosByName = new Map();
  for (const row of todoRows) {
    if (!todosByName.has(row.name_key)) todosByName.set(row.name_key, []);
    todosByName.get(row.name_key).push({
      id: row.id,
      title: String(row.title),
      notes: String(row.notes),
      dueDate: String(row.due_date),
      priority: ['high', 'normal', 'low'].includes(row.priority) ? row.priority : 'normal',
      completed: Boolean(row.completed),
      completedAt: row.completed_at ? Number(row.completed_at) : null,
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
    });
  }
  return {
    now: Date.now(),
    room: ROOM_NAME,
    online: onlineUsers(),
    muted: [...muted.entries()].map(([uid, info]) => ({ uid, ...info })),
    banned: [...banned.entries()].map(([uid, info]) => ({ uid, ...info })),
    messages: [...history],
    messageCount: history.length,
    vipApplications: listPendingVipApplications().map((item) => ({
      id: item.id,
      name: item.name,
      tier: item.tier,
      tierName: VIP_TIERS[item.tier]?.name || item.tier,
      cost: Number(item.cost) || VIP_TIERS[item.tier]?.unlockCost || 0,
      createdAt: item.created_at,
    })),
    signupPolicy: getSignupPolicy(),
    signupApplications: listSignupApplications(),
    users: Object.values(users)
      .map((user) => {
        const key = normalizeNameKey(user.name);
        const wallet = ensureVipWallet(key);
        return {
          name: user.name,
          createdAt: user.createdAt || 0,
          tier: normalizeVipTier(wallet.tier),
          coins: Math.max(0, Number(wallet.coins) || 0),
          todos: todosByName.get(key) || [],
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')),
    limits: {
      maxHistory: MAX_HISTORY,
      maxTextLength: MAX_TEXT_LENGTH,
      recallWindowMinutes: RECALL_WINDOW_MS / 60_000,
    },
    pinnedNotice: getPinnedNotice(),
    audit: listAudit(100),
    recycle: listRecycle(100),
    adminRoles: ADMIN_NAMES.size ? Object.fromEntries([...ADMIN_NAMES].map((key) => {
      const name = users[key]?.name || key;
      return [key, { name, permissions: getAdminRolePerms(name) }];
    })) : {},
    adminSessions: listAdminSessions(),
    storage: storageInfo(),
  };
}

function getPinnedNotice() {
  try {
    const parsed = JSON.parse(getSetting('pinned_notice') || '{}');
    if (!parsed || typeof parsed !== 'object') return { text: '', by: '', at: 0 };
    return { text: String(parsed.text || ''), by: String(parsed.by || ''), at: Number(parsed.at) || 0 };
  } catch {
    return { text: '', by: '', at: 0 };
  }
}

function listAdminSessions() {
  const rows = [];
  try {
    for (const row of db.prepare('SELECT * FROM admin_sessions WHERE expires_at > ? ORDER BY created_at DESC LIMIT 40').all(Date.now())) {
      rows.push({
        token: String(row.token).slice(0, 8),
        actor: String(row.actor || 'admin'),
        role: row.role === 'super' ? 'super' : 'named',
        createdAt: Number(row.created_at) || 0,
        expiresAt: Number(row.expires_at) || 0,
        ip: String(row.ip || ''),
        userAgent: String(row.user_agent || '').slice(0, 120),
        current: false,
      });
    }
  } catch {
    // ignore
  }
  return rows;
}

async function handleAdminAction(req, body, res) {
  const action = String(body.action || '');
  const uid = cleanCid(body.uid);
  const adminSession = getAdminSession(req);
  if (!adminSession) {
    sendJson(res, 401, { error: '请先登录管理员账号' });
    return;
  }
  const requiredPermission = adminPermissionForAction(action);
  if (!adminCan(req, requiredPermission)) {
    sendJson(res, 403, { error: `当前管理员身份没有这项权限：${ADMIN_PERMISSION_LABELS[requiredPermission] || requiredPermission}` });
    return;
  }

  if (action === 'setSignupPolicy') {
    const mode = String(body.mode || '').trim();
    if (!['open', 'code', 'approval'].includes(mode)) {
      sendJson(res, 400, { error: '注册方式不正确' });
      return;
    }
    const code = String(body.code ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (mode === 'code') {
      if (!code) {
        sendJson(res, 400, { error: '使用注册口令时，请填写一个注册口令' });
        return;
      }
      if (code.length < 3) {
        sendJson(res, 400, { error: '注册口令至少需要 3 个字' });
        return;
      }
      if (code.length > 40) {
        sendJson(res, 400, { error: '注册口令最多 40 个字' });
        return;
      }
    }
    setSetting('signup_policy', JSON.stringify({ mode, code: mode === 'code' ? code : '' }));
    sendJson(res, 200, { ok: true, state: buildAdminState() });
    return;
  }

  if (action === 'approveSignup') {
    const id = String(body.id || '');
    let row = null;
    try {
      row = db.prepare('SELECT * FROM signup_applications WHERE id = ?').get(id);
    } catch {
      row = null;
    }
    if (!row) {
      sendJson(res, 404, { error: '找不到这个注册申请，可能已经处理过了' });
      return;
    }
    const key = String(row.name_key);
    if (users[key]) {
      db.prepare('DELETE FROM signup_applications WHERE id = ?').run(id);
      sendJson(res, 409, { error: '这个英文名已经注册过了，申请已自动失效' });
      return;
    }
    users[key] = {
      name: String(row.name),
      salt: String(row.salt),
      hash: String(row.hash),
      createdAt: Date.now(),
    };
    persistUsers();
    ensureVipWallet(key);
    db.prepare('DELETE FROM signup_applications WHERE id = ?').run(id);
    sendJson(res, 200, { ok: true, state: buildAdminState() });
    return;
  }

  if (action === 'rejectSignup') {
    const id = String(body.id || '');
    let result;
    try {
      result = db.prepare('DELETE FROM signup_applications WHERE id = ?').run(id);
    } catch {
      result = null;
    }
    if (!result || !result.changes) {
      sendJson(res, 404, { error: '找不到这个注册申请，可能已经处理过了' });
      return;
    }
    sendJson(res, 200, { ok: true, state: buildAdminState() });
    return;
  }

  if (action === 'setUserWallet') {
    const name = String(body.name || '').replace(/\s+/g, ' ').trim();
    const key = normalizeNameKey(name);
    if (!key || !users[key]) {
      sendJson(res, 404, { error: '找不到这个用户账号' });
      return;
    }
    const rawCoins = String(body.coins ?? '').trim();
    const coins = Number(rawCoins);
    if (!rawCoins || !Number.isInteger(coins) || coins < 0 || coins > 100000000) {
      sendJson(res, 400, { error: '五三币数量需要是 0 到 100000000 的整数' });
      return;
    }
    const requestedTier = String(body.tier ?? 'none').trim().toLowerCase();
    if (requestedTier !== 'none' && !VIP_TIERS[requestedTier]) {
      sendJson(res, 400, { error: 'VIP 等级不正确' });
      return;
    }
    const tier = requestedTier === 'none' ? '' : requestedTier;
    const wallet = ensureVipWallet(key);
    const previousTier = normalizeVipTier(wallet.tier);
    const now = Date.now();
    wallet.coins = coins;
    if (tier) {
      wallet.tier = tier;
      if (previousTier !== tier || !wallet.tierSince) wallet.tierSince = now;
    } else {
      wallet.tier = '';
      wallet.tierSince = null;
    }
    // 管理员设置的是“此刻的准确余额”：今天的每日奖励视为已结算，明天再按新等级发放
    wallet.lastDailyDay = vipDayKey(now);
    wallet.lastDailyAmount = tier ? VIP_TIERS[tier].dailyCoins : VIP_NO_TIER_DAILY_COINS;
    persistVipWallet(key);
    notifyVipChanged(key);
    sendJson(res, 200, { ok: true, state: buildAdminState() });
    return;
  }

  if (action === 'resetUserPassword') {
    const name = String(body.name || '').replace(/\s+/g, ' ').trim();
    const password = typeof body.password === 'string' ? body.password : '';
    const key = normalizeNameKey(name);
    if (!key || !users[key]) {
      sendJson(res, 404, { error: '找不到这个用户账号' });
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      sendJson(res, 400, { error: `新密码需要 ${MIN_PASSWORD_LENGTH} 到 ${MAX_PASSWORD_LENGTH} 位` });
      return;
    }
    const salt = randomBytes(16).toString('hex');
    users[key] = {
      ...users[key],
      salt,
      hash: hashStudentPassword(password, salt),
    };
    await persistUsers();
    revokeSessionsForUser(key);
    closeUidByName(key, 'password_reset');
    sendJson(res, 200, { ok: true, state: buildAdminState() });
    return;
  }

  if (['mute', 'unmute', 'kick', 'ban', 'unban'].includes(action) && !uid) {
    sendJson(res, 400, { error: '缺少用户标识' });
    return;
  }

  const nameOfUid = () => {
    for (const client of clients.values()) {
      if (client.uid === uid) return client.name;
    }
    return muted.get(uid)?.name || banned.get(uid)?.name || '未知同学';
  };

  switch (action) {
    case 'approveVip':
    case 'rejectVip': {
      const id = String(body.id || '');
      if (!id) {
        sendJson(res, 400, { error: '缺少 VIP 申请标识' });
        return;
      }
      const reviewed = reviewVipApplication(id, action === 'approveVip');
      if (!reviewed) {
        sendJson(res, 404, { error: 'VIP 申请不存在或已处理' });
        return;
      }
      if (reviewed.insufficient) {
        sendJson(res, 409, { error: '申请者的 五三币不足，申请已拒绝，不会扣币', state: buildAdminState() });
        return;
      }
      break;
    }
    case 'mute': {
      if (banned.has(uid)) {
        sendJson(res, 400, { error: '该同学已被封禁' });
        return;
      }
      muted.set(uid, { name: nameOfUid(), since: Date.now() });
      await persistModeration();
      notifyUid(uid, 'moderation', { muted: true });
      break;
    }
    case 'unmute': {
      muted.delete(uid);
      await persistModeration();
      notifyUid(uid, 'moderation', { muted: false });
      break;
    }
    case 'kick': {
      kicks.set(uid, Date.now() + KICK_COOLDOWN_MS);
      closeUid(uid, 'kicked', { reason: '你被管理员请出了聊天室，1 分钟后再刷新页面试试吧。' });
      break;
    }
    case 'ban': {
      banned.set(uid, { name: nameOfUid(), since: Date.now() });
      muted.delete(uid);
      kicks.delete(uid);
      await persistModeration();
      closeUid(uid, 'banned', { reason: '你已被管理员移出聊天室，无法继续发言。' });
      break;
    }
    case 'unban': {
      banned.delete(uid);
      await persistModeration();
      break;
    }
    case 'deleteMessage': {
      const id = String(body.id || '');
      const index = history.findIndex((m) => m.id === id);
      if (index === -1) {
        sendJson(res, 404, { error: '消息不存在或已被删除' });
        return;
      }
      const [removed] = history.splice(index, 1);
      moveToRecycle(removed, getAdminSession(req)?.actor || '管理员', '管理员删除');
      await persistHistory();
      broadcast('delete', { id, notice: '管理员删除了一条消息' });
      audit(getAdminSession(req)?.actor || '管理员', '删除消息', `${removed.name}：${String(removed.text || '').slice(0, 60)}`, removed.id);
      break;
    }
    case 'clearMessages': {
      for (const item of history) moveToRecycle(item, getAdminSession(req)?.actor || '管理员', '清空聊天记录');
      history = [];
      await persistHistory();
      broadcast('clear', { notice: '管理员清空了聊天记录' });
      audit(getAdminSession(req)?.actor || '管理员', '清空公开聊天', '公开消息已移入回收站，可在回收站恢复');
      break;
    }
    case 'restoreMessage': {
      const result = restoreRecycledMessage(String(body.id || ''), getAdminSession(req)?.actor || '管理员');
      if (!result.ok) {
        sendJson(res, 404, { error: result.error });
        return;
      }
      break;
    }
    case 'deleteRecycle': {
      const id = String(body.id || '');
      const deleted = db.prepare('DELETE FROM message_recycle WHERE id = ?').run(id);
      if (!deleted.changes) {
        sendJson(res, 404, { error: '回收站里找不到这条消息' });
        return;
      }
      audit(getAdminSession(req)?.actor || '管理员', '彻底删除消息', `消息 ${id}`, id);
      break;
    }
    case 'clearRecycle': {
      const count = db.prepare('SELECT COUNT(*) AS n FROM message_recycle').get().n;
      db.exec('DELETE FROM message_recycle');
      audit(getAdminSession(req)?.actor || '管理员', '清空回收站', `彻底删除 ${count} 条消息`);
      break;
    }
    case 'setPinnedNotice': {
      const notice = String(body.notice ?? '').replace(/\r\n/g, '\n').trim().slice(0, 300);
      if (notice && await findBlockedTerm(notice)) {
        sendJson(res, 400, { error: '置顶公告里有不文明用语，请换一种说法' });
        return;
      }
      setSetting('pinned_notice', JSON.stringify({ text: notice, by: getAdminSession(req)?.actor || '管理员', at: Date.now() }));
      broadcast('pinnedNotice', { text: notice });
      audit(getAdminSession(req)?.actor || '管理员', notice ? '设置置顶公告' : '取消置顶公告', notice.slice(0, 80));
      break;
    }
    case 'setAdminRoles': {
      const name = String(body.name || '').trim();
      const key = normalizeNameKey(name);
      if (!ADMIN_NAMES.has(key)) {
        sendJson(res, 400, { error: '只能给 Benjamin、Andrew、安助 设置管理权限' });
        return;
      }
      const perms = Array.isArray(body.permissions) ? body.permissions.filter((item) => ADMIN_PERMISSIONS.includes(item)) : [];
      const roles = getAdminRolesSetting();
      roles[key] = perms.includes('all') || perms.length === ADMIN_PERMISSIONS.length ? ['all'] : perms;
      setSetting('admin_roles', JSON.stringify(roles));
      audit(getAdminSession(req)?.actor || '管理员', '修改管理员权限', `${name}：${roles[key].join(', ') || '无'}`);
      break;
    }
    case 'revokeAdminSession': {
      const tokenPrefix = String(body.token || '').trim();
      if (!tokenPrefix) {
        sendJson(res, 400, { error: '缺少会话编号' });
        return;
      }
      let revoked = 0;
      for (const token of [...adminTokens.keys()]) {
        if (token === tokenPrefix || token.startsWith(tokenPrefix)) {
          destroyAdminSession(token);
          revoked += 1;
        }
      }
      audit(getAdminSession(req)?.actor || '管理员', '下线管理员设备', `撤销 ${revoked} 个管理员登录会话`);
      break;
    }
    default:
      sendJson(res, 400, { error: '不支持的操作' });
      return;
  }

  if (!['deleteMessage', 'clearMessages', 'restoreMessage', 'deleteRecycle', 'clearRecycle', 'setPinnedNotice', 'setAdminRoles', 'revokeAdminSession'].includes(action)) {
    audit(adminSession.actor, action, String(body.name || body.note || body.id || body.tier || '').slice(0, 120), uid || '');
  }
  sendJson(res, 200, { ok: true, state: buildAdminState() });
}

// ---------- 小 AI 使用的站点操作（都要经过服务端权限校验） ----------
async function aiSendAnnouncement(text) {
  const cleaned = String(text ?? '').replace(/\r\n/g, '\n').trim();
  if (!cleaned) throw new Error('公告内容不能为空');
  if (cleaned.length > MAX_TEXT_LENGTH) throw new Error(`公告太长了，最多 ${MAX_TEXT_LENGTH} 个字`);
  if (await findBlockedTerm(cleaned)) throw new Error('公告里有被屏蔽的不文明用语，请换一种说法');
  const message = {
    id: randomUUID(),
    name: '小 AI',
    cid: 'ai-assistant',
    uid: 'ai-assistant',
    text: cleaned,
    time: Date.now(),
    vip: '',
  };
  history.push(message);
  if (history.length > MAX_HISTORY) history = history.slice(-MAX_HISTORY);
  await persistHistory();
  broadcast('message', message);
  scheduleOfflinePush(message, false);
  return message;
}

async function aiModerateByName(rawName, action) {
  const key = normalizeNameKey(rawName);
  const live = [...clients.values()].filter((client) => normalizeNameKey(client.name) === key);
  const matchingMuted = [...muted.entries()].filter(([, info]) => normalizeNameKey(info.name) === key);
  const matchingBanned = [...banned.entries()].filter(([, info]) => normalizeNameKey(info.name) === key);
  const displayName = users[key]?.name || live[0]?.name || matchingMuted[0]?.[1]?.name || matchingBanned[0]?.[1]?.name || String(rawName || '').trim();
  const uidSet = new Set(live.map((client) => client.uid));
  if (action === 'unmute') for (const [uid] of matchingMuted) uidSet.add(uid);
  if (action === 'unban') for (const [uid] of matchingBanned) uidSet.add(uid);
  const uids = [...uidSet];
  if (!uids.length) {
    throw new Error(`找不到 ${displayName || '这名同学'}：禁言、请出、封禁只能对在线同学或已经有处理记录的同学生效`);
  }
  const now = Date.now();
  if (action === 'mute') {
    if (uids.every((uid) => banned.has(uid))) throw new Error(`${displayName} 已被封禁，无需再禁言`);
    for (const uid of uids) {
      if (banned.has(uid)) continue;
      muted.set(uid, { name: displayName, since: now });
      notifyUid(uid, 'moderation', { muted: true });
    }
    await persistModeration();
    return { ok: true, message: `已禁言 ${displayName}` };
  }
  if (action === 'unmute') {
    const active = matchingMuted.length || uids.some((uid) => muted.has(uid));
    if (!active) throw new Error(`${displayName} 当前没有被禁言`);
    for (const uid of uids) {
      if (muted.delete(uid)) notifyUid(uid, 'moderation', { muted: false });
    }
    await persistModeration();
    return { ok: true, message: `已解除 ${displayName} 的禁言` };
  }
  if (action === 'kick') {
    for (const uid of uids) {
      kicks.set(uid, now + KICK_COOLDOWN_MS);
      closeUid(uid, 'kicked', { reason: '你被管理员请出了聊天室，1 分钟后再刷新页面试试吧。' });
    }
    return { ok: true, message: `已把 ${displayName} 请出聊天室（1 分钟冷却）` };
  }
  if (action === 'ban') {
    if (uids.every((uid) => banned.has(uid))) throw new Error(`${displayName} 已经被封禁`);
    for (const uid of uids) {
      banned.set(uid, { name: displayName, since: now });
      muted.delete(uid);
      kicks.delete(uid);
      closeUid(uid, 'banned', { reason: '你已被管理员移出聊天室，无法继续发言。' });
    }
    await persistModeration();
    return { ok: true, message: `已封禁 ${displayName}` };
  }
  if (action === 'unban') {
    if (!matchingBanned.length) throw new Error(`${displayName} 当前没有被封禁`);
    for (const uid of uids) banned.delete(uid);
    await persistModeration();
    return { ok: true, message: `已解除 ${displayName} 的封禁` };
  }
  throw new Error('不支持的管理动作');
}

async function aiDeleteMessage(id) {
  const index = history.findIndex((message) => message.id === String(id || ''));
  if (index === -1) throw new Error('消息不存在或已经被删除了');
  const [removed] = history.splice(index, 1);
  moveToRecycle(removed, '小 AI（管理员确认）', '小 AI 删除');
  await persistHistory();
  broadcast('delete', { id: String(id), notice: '管理员删除了一条消息' });
  audit('小 AI', '删除消息', `${removed.name}：${String(removed.text || '').slice(0, 60)}`, removed.id);
  return { ok: true };
}

async function aiClearMessages() {
  const count = history.length;
  for (const item of history) moveToRecycle(item, '小 AI（管理员确认）', '小 AI 清空聊天记录');
  history = [];
  await persistHistory();
  broadcast('clear', { notice: '管理员清空了聊天记录' });
  audit('小 AI', '清空公开聊天', `清空 ${count} 条公开消息（可在回收站恢复）`);
  return count;
}

async function aiSetUserWallet(rawName, rawCoins, rawTier) {
  const key = normalizeNameKey(rawName);
  const user = users[key];
  if (!user) throw new Error('找不到这个用户账号');
  const coins = Number(rawCoins);
  if (!Number.isInteger(coins) || coins < 0 || coins > 100000000) {
    throw new Error('五三币数量需要是 0 到 100000000 的整数');
  }
  const requestedTier = String(rawTier ?? 'none').trim().toLowerCase();
  if (requestedTier !== 'none' && !VIP_TIERS[requestedTier]) throw new Error('VIP 等级不正确');
  const tier = requestedTier === 'none' ? '' : requestedTier;
  const wallet = ensureVipWallet(key);
  const previousTier = normalizeVipTier(wallet.tier);
  const now = Date.now();
  wallet.coins = coins;
  if (tier) {
    wallet.tier = tier;
    if (previousTier !== tier || !wallet.tierSince) wallet.tierSince = now;
  } else {
    wallet.tier = '';
    wallet.tierSince = null;
  }
  wallet.lastDailyDay = vipDayKey(now);
  wallet.lastDailyAmount = tier ? VIP_TIERS[tier].dailyCoins : VIP_NO_TIER_DAILY_COINS;
  persistVipWallet(key);
  notifyVipChanged(key);
  return {
    ok: true,
    message: `已将 ${user.name} 的五三币设为 ${coins}，VIP 等级设为「${tier ? VIP_TIERS[tier].name : '无 VIP'}」`,
    data: { name: user.name, coins, tier: tier || 'none' },
  };
}

async function aiReviewVipApplication(id, approved) {
  const reviewed = reviewVipApplication(String(id || ''), Boolean(approved));
  if (!reviewed) throw new Error('VIP 申请不存在或已经处理过了');
  if (reviewed.insufficient) throw new Error('申请者的五三币不足，申请已自动拒绝，不会扣币');
  const tierName = VIP_TIERS[reviewed.tier]?.name || reviewed.tier;
  const cost = Number(reviewed.cost) || VIP_TIERS[reviewed.tier]?.unlockCost || 0;
  return {
    ok: true,
    message: approved
      ? `已通过 ${reviewed.name} 的${tierName}申请，并扣除 ${cost} 五三币`
      : `已拒绝 ${reviewed.name} 的${tierName}申请`,
  };
}

aiRuntime = createAiService({
  db,
  rootDir: __dirname,
  dataDir: DATA_DIR,
  roomName: ROOM_NAME,
  env: process.env,
  defaultAi: { apiUrl: AI_API_URL, apiKey: AI_API_KEY, model: AI_MODEL },
  getSetting,
  setSetting,
  getSession: getSessionFromRequest,
  isAdmin,
  adminPermissions: adminPermissionList,
  normalizeNameKey,
  getUsers: () => users,
  vipTiers: VIP_TIERS,
  buildAdminState,
  onlineUsers,
  getHistory: () => history,
  buildVipProfile: (key) => buildVipProfile(key, { claim: true }),
  findBlockedTerm,
  normalizeTodoDueDate,
  readJsonBody,
  maxTextLength: MAX_TEXT_LENGTH,
  aiSendAnnouncement,
  aiModerateByName,
  aiDeleteMessage,
  aiClearMessages,
  aiSetUserWallet,
  aiReviewVipApplication,
});

rewardsRuntime = createRewardsService({
  db,
  ensureWallet: (key) => ensureVipWallet(key),
  persistWallet: (key) => persistVipWallet(key),
  notifyVipChanged: (key) => notifyVipChanged(key),
  vipDayKey,
  getUsers: () => users,
  normalizeNameKey,
  getSession: getSessionFromRequest,
  isAdmin,
  adminCan,
  sendEventToUser: (name, event, data) => sendToUsers(event, data, [name]),
  vipTiers: VIP_TIERS,
  readJsonBody,
});

classRuntime = createClassService({
  db,
  getSession: getSessionFromRequest,
  isAdmin,
  adminCan,
  getUsers: () => users,
  normalizeNameKey,
  broadcast,
  sendJson,
  readJsonBody,
  isAdminName: (name) => ADMIN_NAMES.has(normalizeNameKey(name)),
});

// ---------- 待办：重复任务 / 提醒时间 / 全班共享任务 / 值日表 ----------
function normalizeTodoRecurrence(value) {
  const r = String(value ?? '').trim().toLowerCase();
  return ['daily', 'weekly', 'monthly'].includes(r) ? r : '';
}

function normalizeRemindAt(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  const ms = n < 1e12 ? Math.round(n * 1000) : Math.round(n);
  if (ms < Date.now() - 365 * 24 * 60 * 60 * 1000 || ms > Date.now() + 5 * 365 * 24 * 60 * 60 * 1000) return null;
  return ms;
}

function shiftTodoDateString(dateStr, recurrence) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
  let base = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
  if (!base) {
    const t = beijingToday();
    base = new Date(Date.UTC(t.year, t.month - 1, t.day));
  }
  if (recurrence === 'daily') base.setUTCDate(base.getUTCDate() + 1);
  else if (recurrence === 'weekly') base.setUTCDate(base.getUTCDate() + 7);
  else if (recurrence === 'monthly') {
    const day = base.getUTCDate();
    base.setUTCDate(1);
    base.setUTCMonth(base.getUTCMonth() + 1);
    const dim = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
    base.setUTCDate(Math.min(day, dim));
  } else return '';
  return base.toISOString().slice(0, 10);
}

function spawnNextRecurringTask(row, key) {
  const recurrence = normalizeTodoRecurrence(row.recurrence);
  if (!recurrence) return null;
  const nextDate = shiftTodoDateString(row.due_date, recurrence);
  let nextRemind = null;
  if (row.remind_at) {
    const deltaMs = recurrence === 'daily' ? 86400000 : recurrence === 'weekly' ? 7 * 86400000 : 30 * 86400000;
    nextRemind = Number(row.remind_at) + deltaMs;
  }
  const id = randomUUID();
  const now = Date.now();
  db.prepare(
    `INSERT INTO todo_tasks (id,name_key,title,notes,due_date,priority,completed,completed_at,created_at,updated_at,recurrence,remind_at,last_reminded_at)
     VALUES (?,?,?,?,?,?,0,NULL,?,?,?,?,NULL)`,
  ).run(id, key, String(row.title), String(row.notes || ''), nextDate, row.priority || 'normal', now, now, recurrence, nextRemind);
  return { id, title: String(row.title), notes: String(row.notes || ''), dueDate: nextDate, priority: row.priority || 'normal', completed: false, recurrence, remindAt: nextRemind, createdAt: now, updatedAt: now };
}

function checkTodoReminders() {
  try {
    const now = Date.now();
    const t = beijingToday(now);
    const todayStr = `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
    const rows = db.prepare("SELECT * FROM todo_tasks WHERE completed = 0 AND (remind_at IS NOT NULL OR due_date <> '')").all();
    for (const row of rows) {
      let reason = '';
      if (row.remind_at && Number(row.remind_at) <= now && (!row.last_reminded_at || Number(row.last_reminded_at) < Number(row.remind_at))) reason = 'remind';
      else if (row.due_date && String(row.due_date) <= todayStr && !row.last_reminded_at) reason = 'due';
      if (!reason) continue;
      const user = users[String(row.name_key)];
      if (!user) continue;
      const online = [...clients.values()].some((client) => client.name === user.name);
      if (!online) continue;
      db.prepare('UPDATE todo_tasks SET last_reminded_at = ? WHERE id = ?').run(now, row.id);
      const title = String(row.title);
      const due = String(row.due_date || '');
      const text = reason === 'remind'
        ? `⏰ 提醒：${title}`
        : (due && due < todayStr ? `⏰ 已过期：${title}（${due}）` : `⏰ 今天到期：${title}`);
      sendToUsers('todoReminder', { id: row.id, title, dueDate: due, reason, text, at: now }, [user.name]);
    }
  } catch (error) {
    console.warn('待办提醒检查失败：', error.message);
  }
}

function buildDutyRoster(now = Date.now()) {
  const t = beijingToday(now);
  const names = [...allowedNames.values()];
  const groupSize = 4;
  const groups = [];
  if (names.length) {
    for (let i = 0; i < names.length; i += groupSize) groups.push(names.slice(i, i + groupSize));
  }
  const weekStart = new Date(Date.UTC(t.year, t.month - 1, t.day));
  const dow = weekStart.getUTCDay() || 7;
  weekStart.setUTCDate(weekStart.getUTCDate() - (dow - 1));
  const weekNo = Math.floor((weekStart.getTime() - Date.UTC(2026, 0, 5)) / (7 * 86400000));
  const days = [];
  for (let i = 0; i < 5; i += 1) {
    const date = new Date(weekStart.getTime() + i * 86400000);
    const dateStr = date.toISOString().slice(0, 10);
    const members = groups.length ? groups[(((weekNo * 5 + i) % groups.length) + groups.length) % groups.length] : [];
    days.push({ date: dateStr, weekday: ['周一', '周二', '周三', '周四', '周五'][i], members, isToday: dateStr === `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}` });
  }
  return { days, groupSize, weekStart: weekStart.toISOString().slice(0, 10) };
}

// ---------- 路由 ----------
async function handleRequest(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const { pathname } = url;

  // 后台地址末尾多写了斜杠（/admin/）时跳转到 /admin，避免相对路径的资源加载失败
  if (req.method === 'GET' && pathname === '/admin/') {
    res.writeHead(302, { Location: `/admin${url.search}` });
    res.end();
    return;
  }

  // 应用中心地址末尾多写了斜杠（/apps/）时跳转到 /apps，保证页面里的资源路径正常
  if (req.method === 'GET' && pathname === '/apps/') {
    res.writeHead(302, { Location: `/apps${url.search}` });
    res.end();
    return;
  }

  if (req.method === 'GET' && pathname === '/todo/') {
    res.writeHead(302, { Location: `/todo${url.search}` });
    res.end();
    return;
  }

  if (req.method === 'GET' && pathname === '/ai/') {
    res.writeHead(302, { Location: `/ai${url.search}` });
    res.end();
    return;
  }

  if (req.method === 'GET' && pathname === '/poll/') {
    res.writeHead(302, { Location: `/poll${url.search}` });
    res.end();
    return;
  }

  if (req.method === 'GET' && pathname === '/pick/') {
    res.writeHead(302, { Location: `/pick${url.search}` });
    res.end();
    return;
  }

  if (req.method === 'GET' && pathname === '/rank/') {
    res.writeHead(302, { Location: `/rank${url.search}` });
    res.end();
    return;
  }

  if (req.method === 'GET' && pathname === '/class/') {
    res.writeHead(302, { Location: `/class${url.search}` });
    res.end();
    return;
  }

  if (req.method === 'GET' && pathname === '/rewards/') {
    res.writeHead(302, { Location: `/rewards${url.search}` });
    res.end();
    return;
  }

  // 小 AI：状态、连接设置、会话、聊天与操作确认
  if (pathname.startsWith('/api/ai/')) {
    await aiRuntime.handleRequest(req, res, url);
    return;
  }
  if (pathname.startsWith('/api/rewards/')) {
    await rewardsRuntime.handleRequest(req, res, url);
    return;
  }
  if (pathname.startsWith('/api/class/')) {
    await classRuntime.handleRequest(req, res, url);
    return;
  }

  // 1) 静态文件
  if (req.method === 'GET' && STATIC_FILES[pathname]) {
    const [file, contentType] = STATIC_FILES[pathname];
    try {
      const content = await readFile(path.join(PUBLIC_DIR, file));
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(content);
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('网页文件还没准备好，请检查 public 文件夹。');
    }
    return;
  }

  // 1.5) 五三待办：自然语言拆分、查看、新增、修改和删除
  if (req.method === 'POST' && pathname === '/api/todo/parse') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录再使用智能待办' });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req, 8000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const text = String(body.text ?? '').replace(/\r\n/g, '\n').trim();
    if (!text) {
      sendJson(res, 400, { error: '先写一下你什么时候要做什么' });
      return;
    }
    if (text.length > 4000) {
      sendJson(res, 400, { error: '描述太长了，请控制在 4000 个字符以内' });
      return;
    }
    const result = await aiParseTodoText(text);
    sendJson(res, 200, { ok: true, ...result });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/todo/tasks') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录再查看待办' });
      return;
    }
    const key = normalizeNameKey(session.name);
    try {
      const tasks = db.prepare(
        `SELECT id,title,notes,due_date,priority,completed,completed_at,created_at,updated_at,recurrence,remind_at
         FROM todo_tasks
         WHERE name_key=?
         ORDER BY
           CASE WHEN completed=0 THEN 0 ELSE 1 END,
           CASE WHEN due_date='' THEN '9999-12-31' ELSE due_date END,
           CASE priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END,
           created_at DESC`,
      ).all(key).map((row) => ({
        id: String(row.id),
        title: String(row.title),
        notes: String(row.notes),
        dueDate: String(row.due_date),
        priority: ['high', 'normal', 'low'].includes(row.priority) ? row.priority : 'normal',
        completed: Boolean(row.completed),
        completedAt: row.completed_at ? Number(row.completed_at) : null,
        recurrence: normalizeTodoRecurrence(row.recurrence),
        remindAt: row.remind_at ? Number(row.remind_at) : null,
        createdAt: Number(row.created_at),
        updatedAt: Number(row.updated_at),
      }));
      sendJson(res, 200, { ok: true, tasks });
    } catch (error) {
      console.error('读取待办失败：', error.message);
      sendJson(res, 500, { error: '待办清单暂时没打开，请稍后再试' });
    }
    return;
  }

  if (req.method === 'POST' && pathname === '/api/todo/tasks') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录再添加待办' });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req, 5000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const title = String(body.title ?? '').replace(/\s+/g, ' ').trim();
    if (!title) {
      sendJson(res, 400, { error: '待办名称不能为空' });
      return;
    }
    if (title.length > 120) {
      sendJson(res, 400, { error: '待办名称最多 120 个字' });
      return;
    }
    const notes = String(body.notes ?? '').replace(/\r\n/g, '\n').trim().slice(0, 1000);
    const dueDate = normalizeTodoDueDate(body.dueDate);
    const priority = ['high', 'normal', 'low'].includes(String(body.priority)) ? String(body.priority) : 'normal';
    const recurrence = normalizeTodoRecurrence(body.recurrence);
    const remindAt = normalizeRemindAt(body.remindAt);
    const id = randomUUID();
    const now = Date.now();
    try {
      db.prepare(
        `INSERT INTO todo_tasks
         (id,name_key,title,notes,due_date,priority,completed,completed_at,created_at,updated_at,recurrence,remind_at)
         VALUES (?,?,?,?,?,?,0,NULL,?,?,?,?)`,
      ).run(id, normalizeNameKey(session.name), title, notes, dueDate, priority, now, now, recurrence, remindAt);
      sendJson(res, 201, {
        ok: true,
        task: { id, title, notes, dueDate, priority, completed: false, completedAt: null, recurrence, remindAt, createdAt: now, updatedAt: now },
      });
    } catch (error) {
      console.error('添加待办失败：', error.message);
      sendJson(res, 500, { error: '待办没有记上，请稍后再试' });
    }
    return;
  }

  const todoTaskMatch = pathname.match(/^\/api\/todo\/tasks\/([A-Za-z0-9-]+)$/);
  if (todoTaskMatch && ['PATCH', 'PUT', 'DELETE'].includes(req.method)) {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录再修改待办' });
      return;
    }
    const id = todoTaskMatch[1];
    const key = normalizeNameKey(session.name);
    const row = db.prepare('SELECT * FROM todo_tasks WHERE id=? AND name_key=?').get(id, key);
    if (!row) {
      sendJson(res, 404, { error: '这条待办不存在或已经被删掉了' });
      return;
    }
    if (req.method === 'DELETE') {
      db.prepare('DELETE FROM todo_tasks WHERE id=? AND name_key=?').run(id, key);
      sendJson(res, 200, { ok: true });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req, 5000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const now = Date.now();
    const title = body.title === undefined
      ? String(row.title)
      : String(body.title).replace(/\s+/g, ' ').trim();
    if (!title) {
      sendJson(res, 400, { error: '待办名称不能为空' });
      return;
    }
    if (title.length > 120) {
      sendJson(res, 400, { error: '待办名称最多 120 个字' });
      return;
    }
    const notes = body.notes === undefined ? String(row.notes) : String(body.notes).replace(/\r\n/g, '\n').trim().slice(0, 1000);
    const dueDate = body.dueDate === undefined
      ? String(row.due_date)
      : normalizeTodoDueDate(body.dueDate);
    const priority = body.priority === undefined
      ? (['high', 'normal', 'low'].includes(row.priority) ? row.priority : 'normal')
      : (['high', 'normal', 'low'].includes(String(body.priority)) ? String(body.priority) : 'normal');
    const completed = body.completed === undefined
      ? Boolean(row.completed)
      : Boolean(body.completed);
    const completedAt = completed
      ? (body.completed ? now : (row.completed_at ? Number(row.completed_at) : now))
      : null;
    const recurrence = body.recurrence === undefined ? normalizeTodoRecurrence(row.recurrence) : normalizeTodoRecurrence(body.recurrence);
    const remindAt = body.remindAt === undefined ? (row.remind_at ? Number(row.remind_at) : null) : normalizeRemindAt(body.remindAt);
    try {
      db.prepare(
        `UPDATE todo_tasks
         SET title=?,notes=?,due_date=?,priority=?,completed=?,completed_at=?,updated_at=?,recurrence=?,remind_at=?
         WHERE id=? AND name_key=?`,
      ).run(title, notes, dueDate, priority, completed ? 1 : 0, completedAt, now, recurrence, remindAt, id, key);
      let nextTask = null;
      if (completed && !row.completed && recurrence) {
        nextTask = spawnNextRecurringTask({ ...row, title, notes, due_date: dueDate, priority, recurrence, remind_at: remindAt }, key);
      }
      sendJson(res, 200, {
        ok: true,
        task: {
          id,
          title,
          notes,
          dueDate,
          priority,
          completed,
          completedAt,
          recurrence,
          remindAt,
          createdAt: Number(row.created_at),
          updatedAt: now,
        },
        ...(nextTask ? { nextTask } : {}),
      });
    } catch (error) {
      console.error('修改待办失败：', error.message);
      sendJson(res, 500, { error: '待办没有改好，请稍后再试' });
    }
    return;
  }

  // 1.8) 53 班级小工具：五三投票
  if (req.method === 'GET' && pathname === '/api/polls') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录后再查看投票' });
      return;
    }
    const viewerKey = normalizeNameKey(session.name);
    sendJson(res, 200, { ok: true, polls: listPollPayloads(viewerKey, pollIsAdmin(req, viewerKey)) });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/polls') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录后再发起投票' });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req, 8000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const viewerKey = normalizeNameKey(session.name);
    const viewer = users[viewerKey];
    if (!viewer) {
      sendJson(res, 401, { error: '登录状态已失效，请重新登录' });
      return;
    }
    const question = cleanShortText(body.question);
    if (!question) {
      sendJson(res, 400, { error: '先写下要投票的问题吧' });
      return;
    }
    if ([...question].length > POLL_QUESTION_MAX) {
      sendJson(res, 400, { error: `问题太长了，最多 ${POLL_QUESTION_MAX} 个字` });
      return;
    }
    const optionsResult = sanitizePollOptions(body.options);
    if (optionsResult.error) {
      sendJson(res, 400, { error: optionsResult.error });
      return;
    }
    const now = Date.now();
    const recent = (pollCreateLog.get(viewerKey) || []).filter((ts) => now - ts < POLL_CREATE_WINDOW_MS);
    if (recent.length >= POLL_CREATE_MAX) {
      sendJson(res, 429, { error: '发起得有点频繁，过几分钟再来吧' });
      return;
    }
    let pollCount = 0;
    try {
      pollCount = Number(db.prepare('SELECT COUNT(*) AS n FROM polls').get()?.n) || 0;
    } catch {
      // ignore
    }
    if (pollCount >= 500) {
      sendJson(res, 400, { error: '存下来的投票太多啦，先请管理员清理一些旧投票吧' });
      return;
    }
    const id = randomUUID();
    try {
      db.prepare(
        `INSERT INTO polls (id, question, options, created_by, created_by_key, created_at, closed_at, closed_by)
         VALUES (?, ?, ?, ?, ?, ?, NULL, '')`,
      ).run(id, question, JSON.stringify(optionsResult.options), viewer.name, viewerKey, now);
    } catch (error) {
      console.error('发起投票失败：', error.message);
      sendJson(res, 500, { error: '投票没有发起来，请稍后再试' });
      return;
    }
    recent.push(now);
    pollCreateLog.set(viewerKey, recent);
    sendJson(res, 201, {
      ok: true,
      poll: buildPollPayload(readPollRow(id), viewerKey, pollIsAdmin(req, viewerKey)),
    });
    return;
  }

  const pollMatch = pathname.match(/^\/api\/polls\/([A-Za-z0-9-]+)(?:\/(vote|close|reopen))?$/);
  if (pollMatch) {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录后再使用投票' });
      return;
    }
    const viewerKey = normalizeNameKey(session.name);
    const viewer = users[viewerKey];
    if (!viewer) {
      sendJson(res, 401, { error: '登录状态已失效，请重新登录' });
      return;
    }
    const id = pollMatch[1];
    const action = pollMatch[2] || '';
    const row = readPollRow(id);
    if (!row) {
      sendJson(res, 404, { error: '这个投票不存在，可能已经被删掉了' });
      return;
    }
    const adminViewer = pollIsAdmin(req, viewerKey);
    const canManage = adminViewer || viewerKey === row.created_by_key;

    if (req.method === 'POST' && action === 'vote') {
      let body;
      try {
        body = await readJsonBody(req, 2000);
      } catch (error) {
        sendJson(res, error.status || 400, { error: error.message });
        return;
      }
      if (row.closed_at) {
        sendJson(res, 400, { error: '这个投票已经结束了，不能再投票' });
        return;
      }
      const options = pollOptionsOf(row);
      const option = Number(body.option);
      if (!Number.isInteger(option) || option < 0 || option >= options.length) {
        sendJson(res, 400, { error: '请选择一个有效的选项' });
        return;
      }
      try {
        db.prepare(
          `INSERT INTO poll_votes (poll_id, name_key, name, option_index, created_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(poll_id, name_key) DO UPDATE SET
             option_index = excluded.option_index,
             name = excluded.name,
             created_at = excluded.created_at`,
        ).run(id, viewerKey, viewer.name, option, Date.now());
      } catch (error) {
        console.error('投票失败：', error.message);
        sendJson(res, 500, { error: '这一票没有记上，请稍后再试' });
        return;
      }
      sendJson(res, 200, {
        ok: true,
        poll: buildPollPayload(readPollRow(id), viewerKey, adminViewer),
      });
      return;
    }

    if (req.method === 'POST' && (action === 'close' || action === 'reopen')) {
      if (!canManage) {
        sendJson(res, 403, { error: '只有发起投票的同学或管理员可以结束或重新开放这个投票' });
        return;
      }
      if (action === 'close') {
        if (row.closed_at) {
          sendJson(res, 400, { error: '这个投票已经结束了' });
          return;
        }
        db.prepare('UPDATE polls SET closed_at = ?, closed_by = ? WHERE id = ?').run(Date.now(), viewer.name, id);
      } else {
        if (!row.closed_at) {
          sendJson(res, 400, { error: '这个投票还在进行中' });
          return;
        }
        db.prepare('UPDATE polls SET closed_at = NULL, closed_by = ? WHERE id = ?').run('', id);
      }
      sendJson(res, 200, {
        ok: true,
        poll: buildPollPayload(readPollRow(id), viewerKey, adminViewer),
      });
      return;
    }

    if (req.method === 'DELETE' && !action) {
      if (!canManage) {
        sendJson(res, 403, { error: '只有发起投票的同学或管理员可以删除这个投票' });
        return;
      }
      try {
        db.prepare('DELETE FROM poll_votes WHERE poll_id = ?').run(id);
        db.prepare('DELETE FROM polls WHERE id = ?').run(id);
      } catch (error) {
        console.error('删除投票失败：', error.message);
        sendJson(res, 500, { error: '投票没有删掉，请稍后再试' });
        return;
      }
      sendJson(res, 200, { ok: true, id });
      return;
    }

    sendJson(res, 405, { error: '投票接口不支持这个操作' });
    return;
  }

  // 1.9) 五三荣誉榜：按五三币排行（只返回已注册同学）
  if (req.method === 'GET' && pathname === '/api/leaderboard') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录后再查看五三荣誉榜' });
      return;
    }
    sendJson(res, 200, { ok: true, ...buildLeaderboardPayload(normalizeNameKey(session.name)) });
    return;
  }

  // ---------- 全班共享任务 / 值日表 ----------
  if (pathname === '/api/todo/shared' || pathname.startsWith('/api/todo/shared/')) {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    const key = normalizeNameKey(session.name);
    const canManage = typeof adminCan === 'function' ? adminCan(req, 'moderation') : isAdmin(req);
    const sharedMatch = pathname.match(/^\/api\/todo\/shared\/([A-Za-z0-9-]+)(\/done)?$/);
    try {
      if (req.method === 'GET' && pathname === '/api/todo/shared') {
        const rows = db.prepare(
          `SELECT * FROM shared_todo_tasks ORDER BY completed ASC,
             CASE WHEN due_date='' THEN '9999-12-31' ELSE due_date END ASC, created_at DESC LIMIT 100`,
        ).all();
        sendJson(res, 200, {
          ok: true,
          tasks: rows.map((r) => ({
            id: String(r.id), title: String(r.title), notes: String(r.notes || ''),
            assignee: String(r.assignee_name || ''), assigneeKey: String(r.assignee_key || ''),
            dueDate: String(r.due_date || ''), completed: Boolean(r.completed),
            completedAt: r.completed_at ? Number(r.completed_at) : null,
            createdBy: String(r.created_by || ''), createdAt: Number(r.created_at) || 0,
          })),
        });
        return;
      }
      if (req.method === 'POST' && pathname === '/api/todo/shared') {
        if (!canManage) {
          sendJson(res, 403, { error: '只有管理员可以发布班级任务' });
          return;
        }
        let body;
        try {
          body = await readJsonBody(req, 4000);
        } catch (error) {
          sendJson(res, error.status || 400, { error: error.message });
          return;
        }
        const title = String(body.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
        if (!title) {
          sendJson(res, 400, { error: '任务名称不能为空' });
          return;
        }
        const assigneeName = String(body.assignee ?? '').trim();
        let assigneeKey = '';
        let canonicalAssignee = '';
        if (assigneeName) {
          const found = Object.values(users).find((u) => normalizeNameKey(u.name) === normalizeNameKey(assigneeName));
          if (!found) {
            sendJson(res, 400, { error: '找不到这个同学' });
            return;
          }
          assigneeKey = normalizeNameKey(found.name);
          canonicalAssignee = found.name;
        }
        const dueDate = normalizeTodoDueDate(body.dueDate);
        const notes = String(body.notes ?? '').replace(/\r\n/g, '\n').trim().slice(0, 500);
        const id = randomUUID();
        const now = Date.now();
        db.prepare(
          `INSERT INTO shared_todo_tasks (id,title,notes,assignee_key,assignee_name,due_date,created_by,created_at,completed,completed_at)
           VALUES (?,?,?,?,?,?,?,?,0,NULL)`,
        ).run(id, title, notes, assigneeKey, canonicalAssignee, dueDate, session.name, now);
        const task = { id, title, notes, assignee: canonicalAssignee, assigneeKey, dueDate, completed: false, completedAt: null, createdBy: session.name, createdAt: now };
        broadcast('sharedTodo', { action: 'created', task });
        if (canonicalAssignee) {
          sendToUsers('todoReminder', { id, title, text: `📋 新班级任务：${title}${dueDate ? `（${dueDate}）` : ''}`, reason: 'shared', at: now }, [canonicalAssignee]);
        }
        audit(session.name, '发布班级任务', `${title}${canonicalAssignee ? ` → ${canonicalAssignee}` : ''}`);
        sendJson(res, 201, { ok: true, task });
        return;
      }
      if (sharedMatch && req.method === 'POST' && sharedMatch[2]) {
        const id = sharedMatch[1];
        const row = db.prepare('SELECT * FROM shared_todo_tasks WHERE id = ?').get(id);
        if (!row) {
          sendJson(res, 404, { error: '找不到这个班级任务' });
          return;
        }
        const can = canManage || (row.assignee_key && String(row.assignee_key) === key);
        if (!can) {
          sendJson(res, 403, { error: '只有管理员或被指派的同学可以完成这个任务' });
          return;
        }
        let body = {};
        try {
          body = await readJsonBody(req, 1000);
        } catch {
          body = {};
        }
        const done = body.done === undefined ? true : Boolean(body.done);
        const now = Date.now();
        db.prepare('UPDATE shared_todo_tasks SET completed = ?, completed_at = ? WHERE id = ?').run(done ? 1 : 0, done ? now : null, id);
        const task = {
          id: String(row.id), title: String(row.title), notes: String(row.notes || ''),
          assignee: String(row.assignee_name || ''), assigneeKey: String(row.assignee_key || ''),
          dueDate: String(row.due_date || ''), completed: done, completedAt: done ? now : null,
          createdBy: String(row.created_by || ''), createdAt: Number(row.created_at) || 0,
        };
        broadcast('sharedTodo', { action: 'updated', task });
        sendJson(res, 200, { ok: true, task });
        return;
      }
      if (sharedMatch && req.method === 'DELETE' && !sharedMatch[2]) {
        if (!canManage) {
          sendJson(res, 403, { error: '只有管理员可以删除班级任务' });
          return;
        }
        const id = sharedMatch[1];
        const deleted = db.prepare('DELETE FROM shared_todo_tasks WHERE id = ?').run(id);
        if (!deleted.changes) {
          sendJson(res, 404, { error: '找不到这个班级任务' });
          return;
        }
        broadcast('sharedTodo', { action: 'deleted', id });
        sendJson(res, 200, { ok: true });
        return;
      }
    } catch (error) {
      console.error('班级共享任务处理失败：', error.message);
      sendJson(res, 500, { error: '班级任务暂时处理失败，请稍后再试' });
      return;
    }
  }
  if (req.method === 'GET' && pathname === '/api/todo/duty') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    sendJson(res, 200, { ok: true, ...buildDutyRoster() });
    return;
  }

  // 2) 健康检查
  if (req.method === 'GET' && pathname === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      room: ROOM_NAME,
      online: onlineNames().length,
      nameListCount: allowedNames.size,
      storage: process.env.DATA_DIR ? 'persistent-volume' : 'project-directory',
      dataDir: DATA_DIR,
    });
    return;
  }

  // 2.5) 检查名字是否在班级名单里
  if (req.method === 'GET' && pathname === '/api/name/check') {
    const rawName = url.searchParams.get('name') || '';
    if (!String(rawName).trim()) {
      sendJson(res, 200, { allowed: false, error: '请输入你的真实英文名。' });
      return;
    }
    const resolved = await resolveAllowedName(rawName);
    if (!resolved) {
      sendJson(res, 200, { allowed: false, error: '这个名字不在班级名单里，请输入你真实的英文名。' });
      return;
    }
    sendJson(res, 200, { allowed: true, name: resolved });
    return;
  }

  // 2.8) 学生账号：注册 / 登录 / 当前登录状态 / 退出
  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 200, { authenticated: false });
      return;
    }
    const user = users[normalizeNameKey(session.name)];
    const key = normalizeNameKey(session.name);
    sendJson(res, 200, {
      authenticated: true,
      name: session.name,
      avatar: avatarUrlFor(user),
      vip: buildVipProfile(key, { claim: true }),
    });
    return;
  }

  // 2.9) VIP 会员中心：查看自己的 VIP 等级和 五三币余额
  if (req.method === 'GET' && pathname === '/api/vip/me') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    const key = normalizeNameKey(session.name);
    if (!users[key]) {
      sendJson(res, 401, { error: '登录状态已失效，请重新登录' });
      return;
    }
    sendJson(res, 200, {
      ok: true,
      name: session.name,
      tiers: Object.values(VIP_TIERS).map((info) => ({ ...info })),
      vip: buildVipProfile(key, { claim: true }),
    });
    return;
  }

  // 2.10) 申请 / 升级 VIP：申请进入后台审核，只有管理员批准后才生效
  if (req.method === 'POST' && pathname === '/api/vip/apply') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录后再申请 VIP' });
      return;
    }
    const key = normalizeNameKey(session.name);
    const user = users[key];
    if (!user) {
      sendJson(res, 401, { error: '登录状态已失效，请重新登录' });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req, 1000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const tier = normalizeVipTier(body && body.tier);
    if (!tier) {
      sendJson(res, 400, { error: '请选择白钻、金钻或红钻' });
      return;
    }
    const application = submitVipApplication(key, user.name, tier);
    if (application && application.insufficient) {
      sendJson(res, 400, {
        error: `五三币不足：解锁${VIP_TIERS[tier].name}需要 ${application.cost} 五三币，你当前还有 ${application.coins} 五三币`,
        cost: application.cost,
        coins: application.coins,
      });
      return;
    }
    if (!application) {
      sendJson(res, 500, { error: 'VIP 申请没有提交成功，请稍后再试' });
      return;
    }
    broadcast('vipApplicationPending', {
      name: user.name,
      tier,
      id: application.id,
    });
    sendJson(res, 200, {
      ok: true,
      pending: true,
      duplicate: application.duplicate,
      autoApproved: false,
      name: user.name,
      vip: buildVipProfile(key),
      message: application.duplicate
        ? '这项 VIP 申请正在后台等待审核'
        : 'VIP 申请已发送到后台，等待管理员批准',
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/avatar') {
    const session = getSessionFromRequest(req);
    if (!session) {
      res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('请先登录');
      return;
    }
    const user = users[normalizeNameKey(url.searchParams.get('name') || '')];
    if (!user || !user.avatar) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('没有头像');
      return;
    }
    res.writeHead(200, {
      'Content-Type': user.avatar.mime,
      'Content-Length': user.avatar.data.length,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(user.avatar.data);
    return;
  }

  if (req.method === 'GET' && pathname === '/api/members') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    sendJson(res, 200, { members: await getMemberList() });
    return;
  }

  // 设置自定义头像：保存到 SQLite，并通知所有在线同学更新
  if (req.method === 'PUT' && pathname === '/api/profile/avatar') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    const key = normalizeNameKey(session.name);
    const user = users[key];
    if (!user) {
      sendJson(res, 401, { error: '登录状态已失效，请重新登录' });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req, 800_000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const parsed = parseAvatarDataUrl(body.image);
    if (!parsed) {
      sendJson(res, 400, {
        error: '头像图片格式不支持或太大，请选择 512 KB 以内的 JPG、PNG 或 WebP 图片',
      });
      return;
    }
    const updatedAt = Math.max(Date.now(), (Number(user.avatar && user.avatar.updatedAt) || 0) + 1);
    try {
      db.prepare(
        `INSERT INTO avatars (name_key, mime, data, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(name_key) DO UPDATE SET
           mime = excluded.mime, data = excluded.data, updated_at = excluded.updated_at`,
      ).run(key, parsed.mime, parsed.data, updatedAt);
    } catch (error) {
      console.error('⚠️ 保存自定义头像失败：', error.message);
      sendJson(res, 500, { error: '头像没有保存成功，请稍后再试' });
      return;
    }
    user.avatar = { mime: parsed.mime, data: parsed.data, updatedAt };
    const avatar = avatarUrlFor(user);
    broadcast('avatar', { name: user.name, avatar });
    sendJson(res, 200, { ok: true, avatar });
    return;
  }

  // 移除自定义头像：恢复为名字首字母头像
  if (req.method === 'DELETE' && pathname === '/api/profile/avatar') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    const key = normalizeNameKey(session.name);
    const user = users[key];
    if (!user) {
      sendJson(res, 401, { error: '登录状态已失效，请重新登录' });
      return;
    }
    try {
      db.prepare('DELETE FROM avatars WHERE name_key = ?').run(key);
    } catch (error) {
      console.error('⚠️ 移除自定义头像失败：', error.message);
      sendJson(res, 500, { error: '头像没有移除成功，请稍后再试' });
      return;
    }
    user.avatar = null;
    broadcast('avatar', { name: user.name, avatar: '' });
    sendJson(res, 200, { ok: true, avatar: '' });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/signup-info') {
    const signupPolicy = getSignupPolicy();
    sendJson(res, 200, {
      ok: true,
      mode: signupPolicy.mode,
      requiresCode: signupPolicy.mode === 'code',
      requiresApproval: signupPolicy.mode === 'approval',
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/auth/signup') {
    let body;
    try {
      body = await readJsonBody(req, 4000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }

    const canonical = await resolveAllowedName(body.name);
    if (!canonical) {
      sendJson(res, 400, { error: '请输入班级名单里的真实英文名（首字母要大写，例如 Karl）。' });
      return;
    }

    const password = typeof body.password === 'string' ? body.password : '';
    const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';
    if (password.length < MIN_PASSWORD_LENGTH) {
      sendJson(res, 400, { error: `密码至少需要 ${MIN_PASSWORD_LENGTH} 位` });
      return;
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      sendJson(res, 400, { error: `密码最多 ${MAX_PASSWORD_LENGTH} 位` });
      return;
    }
    if (password !== confirmPassword) {
      sendJson(res, 400, { error: '两次输入的密码不一样，请重新确认' });
      return;
    }

    const key = normalizeNameKey(canonical);
    if (users[key]) {
      sendJson(res, 409, { error: '这个英文名已经注册过了，请直接 Log in' });
      return;
    }
    const role = String(body.role || 'user').toLowerCase();
    if (role === 'admin' && !ADMIN_NAMES.has(key)) {
      sendJson(res, 403, { error: '只有管理员账号可以使用管理员身份' });
      return;
    }

    const salt = randomBytes(16).toString('hex');
    const hash = hashStudentPassword(password, salt);
    const signupPolicy = getSignupPolicy();
    const signupIp = getClientIp(req);
    if (signupPolicy.mode === 'code') {
      if (signupCodeBlocked(signupIp)) {
        sendJson(res, 429, { error: '注册口令试错太多次了，请 5 分钟后再试' });
        return;
      }
      const suppliedCode = String(body.signupCode ?? '').trim();
      if (!suppliedCode || suppliedCode !== signupPolicy.code) {
        noteSignupCodeFailure(signupIp);
        sendJson(res, 400, { error: '注册口令不正确，请向管理员或老师确认后再试' });
        return;
      }
      signupCodeFailures.delete(signupIp);
    }
    if (signupPolicy.mode === 'approval') {
      const now = Date.now();
      const recent = (signupApplyLog.get(signupIp) || []).filter((ts) => now - ts < 10 * 60 * 1000);
      if (recent.length >= 10) {
        sendJson(res, 429, { error: '提交注册申请太频繁了，请过一会儿再试' });
        return;
      }
      let pending = null;
      try {
        pending = db.prepare('SELECT id FROM signup_applications WHERE name_key = ?').get(key);
      } catch {
        pending = null;
      }
      if (pending) {
        sendJson(res, 409, { error: '这个英文名的注册申请已经在等管理员审核了，请耐心等待，不要重复提交。' });
        return;
      }
      let totalPending = 0;
      try {
        totalPending = Number(db.prepare('SELECT COUNT(*) AS n FROM signup_applications').get()?.n) || 0;
      } catch {
        totalPending = 0;
      }
      if (totalPending >= 200) {
        sendJson(res, 429, { error: '现在等待审核的注册申请太多了，请让管理员先处理一些再试。' });
        return;
      }
      const applicationId = randomUUID();
      try {
        db.prepare(
          `INSERT INTO signup_applications (id, name_key, name, salt, hash, created_at, ip, user_agent)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          applicationId,
          key,
          canonical,
          salt,
          hash,
          now,
          signupIp,
          String(req.headers['user-agent'] || '').slice(0, 300),
        );
      } catch (error) {
        console.error('保存注册申请失败：', error.message);
        sendJson(res, 500, { error: '注册申请没有提交成功，请稍后再试' });
        return;
      }
      recent.push(now);
      signupApplyLog.set(signupIp, recent);
      sendJson(res, 202, {
        ok: true,
        pending: true,
        name: canonical,
        message: '注册申请已提交，管理员确认是你本人后就能登录啦。',
      });
      return;
    }
    users[key] = { name: canonical, salt, hash, createdAt: Date.now() };
    await persistUsers();
    ensureVipWallet(key);
    const vip = buildVipProfile(key, { claim: true });

    const token = await createSession(canonical);
    const adminCookies = [];
    if (role === 'admin' && ADMIN_NAMES.has(key)) {
      const adminToken = createAdminSession(req, { actor: canonical, isSuper: false, role: 'named' });
      adminCookies.push(adminCookie(req, adminToken, Math.floor(ADMIN_TOKEN_TTL_MS / 1000)));
    }
    res.writeHead(201, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Set-Cookie': [
        sessionCookie(req, token, Math.floor(SESSION_TTL_MS / 1000)),
        ...adminCookies,
      ],
    });
    res.end(JSON.stringify({ ok: true, name: canonical, avatar: '', vip, admin: role === 'admin' && ADMIN_NAMES.has(key) }));
    return;
  }

  if (req.method === 'POST' && pathname === '/api/auth/login') {
    const attempts = getStudentLoginAttempts(req);
    if (attempts.count >= 15) {
      sendJson(res, 429, { error: '尝试次数太多了，请过几分钟再试' });
      return;
    }

    let body;
    try {
      body = await readJsonBody(req, 4000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }

    const canonical = await resolveAllowedName(body.name);
    const user = canonical ? users[normalizeNameKey(canonical)] : null;
    const password = typeof body.password === 'string' ? body.password : '';
    if (!user || !verifyStudentPassword(password, user)) {
      if (!user && canonical) {
        let pendingRow = null;
        try {
          pendingRow = db
            .prepare('SELECT salt, hash FROM signup_applications WHERE name_key = ?')
            .get(normalizeNameKey(canonical));
        } catch {
          pendingRow = null;
        }
        if (pendingRow && verifyStudentPassword(password, { salt: pendingRow.salt, hash: pendingRow.hash })) {
          sendJson(res, 403, { error: '你的注册申请还在等待管理员批准，通过后再登录。' });
          return;
        }
      }
      attempts.count += 1;
      sendJson(res, 401, { error: '英文名或密码不正确，请检查后再试一次' });
      return;
    }
    const role = String(body.role || 'user').toLowerCase();
    const loginKey = normalizeNameKey(canonical);
    if (role === 'admin' && !ADMIN_NAMES.has(loginKey)) {
      sendJson(res, 403, { error: '只有管理员账号可以使用管理员身份' });
      return;
    }
    studentLoginFailures.delete(getClientIp(req));
    const token = await createSession(user.name);
    const key = normalizeNameKey(user.name);
    ensureVipWallet(key);
    const vip = buildVipProfile(key, { claim: true });
    const adminCookies = [];
    if (role === 'admin' && ADMIN_NAMES.has(key)) {
      const adminToken = createAdminSession(req, { actor: user.name, isSuper: false, role: 'named' });
      adminCookies.push(adminCookie(req, adminToken, Math.floor(ADMIN_TOKEN_TTL_MS / 1000)));
    }
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Set-Cookie': [
        sessionCookie(req, token, Math.floor(SESSION_TTL_MS / 1000)),
        ...adminCookies,
      ],
    });
    res.end(JSON.stringify({ ok: true, name: user.name, avatar: avatarUrlFor(user), vip, admin: role === 'admin' && ADMIN_NAMES.has(key) }));
    return;
  }

  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    const token = getSessionToken(req);
    if (token) {
      delete sessions[token];
      await persistSessions();
      let changed = false;
      for (const [connId, client] of [...clients]) {
        if (client.sessionToken !== token) continue;
        try {
          client.res.end();
        } catch {
          // ignore
        }
        clients.delete(connId);
        changed = true;
      }
      if (changed) broadcastOnline();
    }
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Set-Cookie': sessionCookie(req, '', 0),
    });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  // 注销账号：删除账号、注销该账号在所有设备上的登录，并关闭它们的聊天连接
  if (req.method === 'POST' && pathname === '/api/auth/delete-account') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    const attempts = getStudentLoginAttempts(req);
    if (attempts.count >= 15) {
      sendJson(res, 429, { error: '尝试次数太多了，请过几分钟再试' });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req, 2000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const key = normalizeNameKey(session.name);
    const user = users[key];
    const password = typeof body.password === 'string' ? body.password : '';
    if (!user || !verifyStudentPassword(password, user)) {
      attempts.count += 1;
      sendJson(res, 403, { error: '密码不正确，账号没有注销' });
      return;
    }

    delete users[key];
    await persistUsers();
    try {
      db.prepare('DELETE FROM avatars WHERE name_key = ?').run(key);
    } catch (error) {
      console.warn('⚠️ 删除账号时清理头像失败：', error.message);
    }
    try {
      db.prepare('DELETE FROM push_subscriptions WHERE name_key = ?').run(key);
    } catch (error) {
      console.warn('⚠️ 删除账号时清理离线通知订阅失败：', error.message);
    }
    // Jack 以前获得的红钻保留；其他账号注销后钱包也一起删除
    if (!VIP_LEGACY_RED_NAMES.has(key)) {
      vipWallets.delete(key);
      try {
        db.prepare('DELETE FROM vip_wallets WHERE name_key = ?').run(key);
      } catch (error) {
        console.warn('⚠️ 删除账号时清理 VIP 钱包失败：', error.message);
      }
    }

    const tokensToClose = new Set();
    for (const [token, entry] of Object.entries(sessions)) {
      if (normalizeNameKey(entry.name) !== key) continue;
      delete sessions[token];
      tokensToClose.add(token);
    }
    await persistSessions();

    let changed = false;
    for (const [connId, client] of [...clients]) {
      if (!client.sessionToken || !tokensToClose.has(client.sessionToken)) continue;
      try {
        client.res.end();
      } catch {
        // ignore
      }
      clients.delete(connId);
      changed = true;
    }
    if (changed) broadcastOnline();
    studentLoginFailures.delete(getClientIp(req));

    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Set-Cookie': sessionCookie(req, '', 0),
    });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  // 3) 实时消息通道（SSE）
  if (req.method === 'GET' && pathname === '/api/stream') {
    const session = getSessionFromRequest(req);
    if (!session) {
      res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('请先登录');
      return;
    }
    const name = cleanName(session.name);
    const cid = cleanCid(url.searchParams.get('cid'));
    const uid = cleanCid(url.searchParams.get('uid'));
    if (!name || !cid || !uid) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('身份标识不正确');
      return;
    }

    res.writeHead(200, SSE_HEADERS);

    // 被封禁 / 被请出的同学：用事件告诉他原因，然后关闭连接
    if (banned.has(uid)) {
      sendEvent(res, 'banned', { reason: '你已被管理员移出聊天室，无法继续发言。' });
      res.end();
      return;
    }
    if ((kicks.get(uid) || 0) > Date.now()) {
      sendEvent(res, 'kicked', { reason: '你被管理员请出了聊天室，1 分钟后再刷新页面试试吧。' });
      res.end();
      return;
    }
    kicks.delete(uid);

    res.write('retry: 3000\n\n');

    const connId = randomUUID();
    const client = { res, name, cid, uid, sessionToken: session.token, joinedAt: Date.now() };
    clients.set(connId, client);

    // 先把完整历史、在线名单和禁言状态发给新来的同学
    const selfKey = normalizeNameKey(name);
    ensureVipWallet(selfKey);
    sendEvent(res, 'init', {
      messages: history,
      privateMessages: privateHistory.filter((m) => m.from === name || m.to === name).slice(-200),
      online: onlineNames(),
      you: {
        name,
        cid,
        uid,
        avatar: avatarUrlFor(users[selfKey]),
        vip: buildVipProfile(selfKey, { claim: true }),
      },
      vipTiers: vipTierMap(),
      room: ROOM_NAME,
      muted: muted.has(uid),
      pinnedNotice: getPinnedNotice(),
      reads: readsSummary(),
      reactions: Object.fromEntries(history.map((m) => [m.id, reactionsFor(m.id)]).filter(([, list]) => list.length)),
      myReactions: [...db.prepare('SELECT message_id, emoji FROM message_reactions WHERE name_key = ?').all(selfKey)].map((row) => `${row.message_id}|${row.emoji}`),
      meName: name,
    });
    broadcastOnline();

    let cleaned = false;
    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      removeClient(connId);
    }
    req.on('close', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
    return;
  }

  // 4) 发送消息
  if (req.method === 'POST' && pathname === '/api/messages') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录后再发言' });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }

    const cid = cleanCid(body.cid);
    const sender = cid ? findClientByCid(cid) : null;
    if (!sender) {
      sendJson(res, 400, { error: '还没连接好，请稍等片刻再发送' });
      return;
    }
    if (sender.sessionToken !== session.token) {
      sendJson(res, 403, { error: '登录状态已经变化，请刷新页面后再试' });
      return;
    }

    const block = blockReason(sender.uid);
    if (block === 'ban') {
      sendJson(res, 403, { error: '你已被管理员移出聊天室，无法继续发言' });
      return;
    }
    if (block === 'kick') {
      sendJson(res, 403, { error: '你被管理员请出了聊天室，稍后再来吧' });
      return;
    }
    if (block === 'mute') {
      sendJson(res, 403, { error: '你已被管理员禁言，暂时不能发言' });
      return;
    }

    const rawText = String(body.text ?? '').replace(/\r\n/g, '\n').trim();
    if (!rawText) {
      sendJson(res, 400, { error: '不能发送空消息哦' });
      return;
    }
    if (rawText.length > MAX_TEXT_LENGTH) {
      sendJson(res, 400, { error: `消息太长了，最多 ${MAX_TEXT_LENGTH} 个字` });
      return;
    }

    // 以 @英文名 开头的是私聊消息，只发给发送者和接收者
    const aiAsk = parseAiRoomMention(rawText);
    if (aiAsk) {
      if (!aiAsk.question) {
        sendJson(res, 400, { error: '想问小 AI 什么？在 @小 AI 后面写上问题就可以。' });
        return;
      }
      if (aiAsk.question.length > 1000) {
        sendJson(res, 400, { error: '问题太长了，请控制在 1000 字以内。' });
        return;
      }
      const askBlocked = await findBlockedTerm(aiAsk.question);
      if (askBlocked) {
        sendJson(res, 400, { error: BLOCKED_MESSAGE, blocked: true });
        return;
      }
      if (isFlooding(cid)) {
        sendJson(res, 429, { error: '发得太快啦，休息几秒再发吧～' });
        return;
      }
      if (!aiRuntime) {
        sendJson(res, 503, { error: '小 AI 暂时还没有准备好，请稍后再试。' });
        return;
      }
      const askerName = sender.name;
      sendJson(res, 202, { ok: true, aiPending: true });
      setImmediate(async () => {
        let answerText = '';
        try {
          const answer = await aiRuntime.answerRoomQuestion({ req, senderName: askerName, question: aiAsk.question });
          if (answer.ok) {
            answerText = String(answer.content || '').trim();
          } else {
            answerText = `小 AI 没能回答：${answer.error || '请稍后再试'}`;
          }
        } catch (error) {
          console.warn('聊天室 @小 AI 处理失败：', error.message);
          answerText = '小 AI 暂时没能回答，请稍后再试。';
        }
        if (!answerText) answerText = '小 AI 没有返回内容，请换个问法再试一次。';
        if ([...answerText].length > MAX_TEXT_LENGTH) {
          answerText = `${[...answerText].slice(0, MAX_TEXT_LENGTH - 1).join('')}…`;
        }
        try {
          await aiSendAnnouncement(`@${askerName} ${answerText}`.slice(0, MAX_TEXT_LENGTH));
        } catch (error) {
          console.warn('聊天室 @小 AI 回复发送失败：', error.message);
        }
      });
      return;
    }

    const mention = parsePrivateMention(rawText);
    if (mention.error) {
      sendJson(res, 400, { error: mention.error });
      return;
    }
    const isPrivate = Boolean(mention.to);
    const text = isPrivate ? mention.text : rawText;
    if (isPrivate && mention.to === sender.name) {
      sendJson(res, 400, { error: '不能私聊自己哦' });
      return;
    }
    if (!text) {
      sendJson(res, 400, { error: isPrivate ? '私聊内容不能为空哦' : '不能发送空消息哦' });
      return;
    }
    if (text.length > MAX_TEXT_LENGTH) {
      sendJson(res, 400, { error: `消息太长了，最多 ${MAX_TEXT_LENGTH} 个字` });
      return;
    }
    const blockedTerm = await findBlockedTerm(text);
    if (blockedTerm) {
      sendJson(res, 400, { error: BLOCKED_MESSAGE, blocked: true });
      return;
    }
    if (isFlooding(cid)) {
      sendJson(res, 429, { error: '发得太快啦，休息几秒再发吧～' });
      return;
    }
    const atAllMatch = /^@全体(?:成员)?(?=$|[\s，,：:])/.test(text);
    if (atAllMatch && !(isAdmin(req) || ADMIN_NAMES.has(normalizeNameKey(sender.name)))) {
      sendJson(res, 403, { error: '只有管理员可以 @全体成员' });
      return;
    }

    if (isPrivate) {
      const privateMessage = {
        id: randomUUID(),
        type: 'private',
        from: sender.name,
        to: mention.to,
        text,
        time: Date.now(),
        vip: vipTierFor(normalizeNameKey(sender.name)),
      };
      privateHistory.push(privateMessage);
      if (privateHistory.length > MAX_PRIVATE_HISTORY) {
        privateHistory = privateHistory.slice(-MAX_PRIVATE_HISTORY);
      }
      await persistPrivateHistory();
      sendToUsers('privateMessage', privateMessage, [sender.name, mention.to]);
      scheduleOfflinePush(privateMessage, true);
      sendJson(res, 201, { ok: true, message: privateMessage, private: true });
      return;
    }

    let replyTo = '';
    let replyText = '';
    let replyName = '';
    if (body.replyTo) {
      const target = history.find((m) => m.id === String(body.replyTo));
      if (target) {
        replyTo = target.id;
        replyName = target.name;
        replyText = String(target.text || '').slice(0, 120);
      }
    }
    const message = {
      id: randomUUID(),
      name: sender.name,
      cid: sender.cid,
      uid: sender.uid,
      text,
      time: Date.now(),
      vip: vipTierFor(normalizeNameKey(sender.name)),
      ...(replyTo ? { replyTo, replyText, replyName } : {}),
    };
    history.push(message);
    if (history.length > MAX_HISTORY) history = history.slice(-MAX_HISTORY);
    await persistHistory();
    broadcast('message', message);
    if (atAllMatch) broadcast('atAll', { id: message.id, from: sender.name, time: message.time, text: text.slice(0, 120) });
    scheduleOfflinePush(message, false);
    sendJson(res, 201, { ok: true, message });
    return;
  }

  // 4.5) 表情回应：登录用户可对公开消息添加 / 取消回应
  const reactMatch = pathname.match(/^\/api\/messages\/([A-Za-z0-9-]+)\/react$/);
  if (req.method === 'POST' && reactMatch) {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    const messageId = reactMatch[1];
    const target = history.find((m) => m.id === messageId);
    if (!target) {
      sendJson(res, 404, { error: '消息不存在或已经被删除' });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req, 1000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const emoji = String(body.emoji || '');
    if (!ALLOWED_REACTIONS.includes(emoji)) {
      sendJson(res, 400, { error: '不支持这个表情回应' });
      return;
    }
    const key = normalizeNameKey(session.name);
    const existing = db.prepare('SELECT 1 AS hit FROM message_reactions WHERE message_id = ? AND name_key = ? AND emoji = ?').get(messageId, key, emoji);
    if (existing) {
      db.prepare('DELETE FROM message_reactions WHERE message_id = ? AND name_key = ? AND emoji = ?').run(messageId, key, emoji);
    } else {
      const recent = db.prepare('SELECT COUNT(*) AS n FROM message_reactions WHERE name_key = ? AND created_at > ?').get(key, Date.now() - 60_000).n;
      if (Number(recent) >= 30) {
        sendJson(res, 429, { error: '回应得太快啦，休息一下再试～' });
        return;
      }
      db.prepare('INSERT INTO message_reactions (message_id, name_key, name, emoji, created_at) VALUES (?, ?, ?, ?, ?)').run(messageId, key, session.name, emoji, Date.now());
    }
    loadChatExtras();
    target.reactions = reactionsFor(messageId);
    broadcast('reaction', { messageId, reactions: target.reactions, by: session.name, emoji, added: !existing });
    sendJson(res, 200, { ok: true, messageId, reactions: target.reactions, reacted: !existing });
    return;
  }

  // 4.6) 搜索公开聊天记录（最近 300 条内，按内容或发言人）
  if (req.method === 'GET' && pathname === '/api/messages/search') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    const q = String(url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 60);
    if (!q) {
      sendJson(res, 200, { ok: true, results: [] });
      return;
    }
    const results = history
      .filter((m) => String(m.text || '').toLowerCase().includes(q) || String(m.name || '').toLowerCase().includes(q))
      .slice(-40)
      .reverse()
      .map((m) => ({ id: m.id, name: m.name, text: String(m.text || '').slice(0, 200), time: m.time }));
    sendJson(res, 200, { ok: true, results });
    return;
  }

  // 4.7) 已读进度：记录本人读到哪里，并广播给在线同学
  if (req.method === 'POST' && pathname === '/api/read') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    const key = normalizeNameKey(session.name);
    const now = Date.now();
    db.prepare(
      `INSERT INTO chat_reads (name_key, name, last_read_at) VALUES (?, ?, ?)
       ON CONFLICT(name_key) DO UPDATE SET name = excluded.name, last_read_at = excluded.last_read_at`,
    ).run(key, session.name, now);
    readProgress.set(key, { name: session.name, lastReadAt: now });
    broadcast('read', { name: session.name, at: now });
    sendJson(res, 200, { ok: true, at: now });
    return;
  }

  // 5) 撤回自己的消息（发出后 2 分钟内）
  const recallMatch = pathname.match(/^\/api\/messages\/([A-Za-z0-9-]+)\/recall$/);
  if (req.method === 'POST' && recallMatch) {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    const id = recallMatch[1];
    let body;
    try {
      body = await readJsonBody(req, 2000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const cid = cleanCid(body.cid);
    const sender = cid ? findClientByCid(cid) : null;
    if (!sender) {
      sendJson(res, 400, { error: '还没连接好，请稍等片刻再试' });
      return;
    }
    if (sender.sessionToken !== session.token) {
      sendJson(res, 403, { error: '登录状态已经变化，请刷新页面后再试' });
      return;
    }
    const index = history.findIndex((m) => m.id === id);
    if (index === -1) {
      sendJson(res, 404, { error: '这条消息已经不在了' });
      return;
    }
    const message = history[index];
    // 账号登录后，同一个账号换页面或换设备也能撤回自己 2 分钟内发的消息
    if (normalizeNameKey(message.name) !== normalizeNameKey(session.name)) {
      sendJson(res, 403, { error: '只能撤回自己的消息哦' });
      return;
    }
    if (Date.now() - message.time > RECALL_WINDOW_MS) {
      sendJson(res, 400, { error: '超过 2 分钟的消息不能撤回了' });
      return;
    }
    history.splice(index, 1);
    await persistHistory();
    broadcast('delete', {
      id,
      cid: message.cid,
      name: message.name,
      notice: `${message.name} 撤回了一条消息`,
    });
    sendJson(res, 200, { ok: true });
    return;
  }

  // 5.5) 发语音消息（公开或私聊）
  if (req.method === 'POST' && pathname === '/api/messages/voice') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录后再发语音' });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req, 3_000_000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const cid = cleanCid(body.cid);
    const sender = cid ? findClientByCid(cid) : null;
    if (!sender) {
      sendJson(res, 400, { error: '还没连接好，请等一秒再发送' });
      return;
    }
    if (sender.sessionToken !== session.token) {
      sendJson(res, 403, { error: '登录状态已经变化，请刷新页面后再试' });
      return;
    }
    const block = blockReason(sender.uid);
    if (block === 'ban') {
      sendJson(res, 403, { error: '你已被管理员移出聊天室，无法继续发言' });
      return;
    }
    if (block === 'kick') {
      sendJson(res, 403, { error: '你被管理员请出了聊天室，稍后再来吧' });
      return;
    }
    if (block === 'mute') {
      sendJson(res, 403, { error: '你已被管理员禁言，暂时不能发言' });
      return;
    }
    const parsed = parseVoiceDataUrl(body.data);
    if (!parsed) {
      sendJson(res, 400, { error: '语音格式不支持，或者文件太大了（最长 60 秒、约 1.5 MB）' });
      return;
    }
    const rawDuration = Number(body.durationMs);
    const durationMs = Number.isFinite(rawDuration) && rawDuration > 0 ? Math.round(rawDuration) : 0;
    if (durationMs > VOICE_MAX_DURATION_MS) {
      sendJson(res, 400, { error: '语音最长 60 秒，请分段发送' });
      return;
    }
    if (isFlooding(cid)) {
      sendJson(res, 429, { error: '发得太快啦，休息几秒再发吧～' });
      return;
    }
    const rawTo = cleanShortText(body.to || '');
    const isPrivate = Boolean(rawTo);
    let target = null;
    if (isPrivate) {
      const targetKey = normalizeNameKey(rawTo);
      target = users[targetKey] || null;
      if (!target) {
        sendJson(res, 400, { error: '对方还没有注册账号，暂时不能发私聊语音' });
        return;
      }
      if (targetKey === normalizeNameKey(sender.name)) {
        sendJson(res, 400, { error: '不能私聊自己哦' });
        return;
      }
    }
    const id = randomUUID();
    const now = Date.now();
    try {
      db.prepare(
        `INSERT INTO voice_clips (id, scope, from_name, to_name, mime, duration_ms, size, data, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        isPrivate ? 'private' : 'public',
        sender.name,
        target ? target.name : '',
        parsed.mime,
        durationMs,
        parsed.data.length,
        parsed.data,
        now,
      );
    } catch (error) {
      console.error('保存语音失败：', error.message);
      sendJson(res, 500, { error: '语音没有保存成功，请稍后再试' });
      return;
    }
    const voice = { mime: parsed.mime, durationMs, size: parsed.data.length };
    const vip = vipTierFor(normalizeNameKey(sender.name));
    if (isPrivate) {
      const privateMessage = {
        id,
        type: 'private',
        from: sender.name,
        to: target.name,
        text: VOICE_MESSAGE_TEXT,
        time: now,
        kind: 'voice',
        voice,
        vip,
      };
      privateHistory.push(privateMessage);
      if (privateHistory.length > MAX_PRIVATE_HISTORY) {
        privateHistory = privateHistory.slice(-MAX_PRIVATE_HISTORY);
      }
      await persistPrivateHistory();
      sendToUsers('privateMessage', privateMessage, [sender.name, target.name]);
      scheduleOfflinePush(privateMessage, true);
      sendJson(res, 201, { ok: true, message: privateMessage, private: true });
      return;
    }
    const message = {
      id,
      name: sender.name,
      cid: sender.cid,
      uid: sender.uid,
      text: VOICE_MESSAGE_TEXT,
      time: now,
      kind: 'voice',
      voice,
      vip,
    };
    history.push(message);
    if (history.length > MAX_HISTORY) history = history.slice(-MAX_HISTORY);
    await persistHistory();
    broadcast('message', message);
    scheduleOfflinePush(message, false);
    sendJson(res, 201, { ok: true, message });
    return;
  }

  // 5.6) 播放语音：需要登录；私聊语音只有发送者和接收者能听
  const voiceMatch = pathname.match(/^\/api\/voice\/([A-Za-z0-9-]+)$/);
  if (req.method === 'GET' && voiceMatch) {
    const session = getSessionFromRequest(req);
    if (!session) {
      res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('请先登录');
      return;
    }
    let row = null;
    try {
      row = db
        .prepare('SELECT id, scope, from_name, to_name, mime, data FROM voice_clips WHERE id = ?')
        .get(voiceMatch[1]);
    } catch {
      row = null;
    }
    if (!row) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('没有这条语音');
      return;
    }
    if (row.scope === 'private') {
      const viewerKey = normalizeNameKey(session.name);
      if (viewerKey !== normalizeNameKey(row.from_name) && viewerKey !== normalizeNameKey(row.to_name)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('不能听别人的私聊语音');
        return;
      }
    }
    const data = Buffer.from(row.data);
    const total = data.length;
    const baseHeaders = {
      'Content-Type': row.mime || 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    };
    const range = req.headers.range;
    if (range) {
      const matchRange = /^bytes=(\d*)-(\d*)$/.exec(String(range));
      if (matchRange) {
        let start = matchRange[1] ? Number(matchRange[1]) : 0;
        let end = matchRange[2] ? Number(matchRange[2]) : total - 1;
        if (matchRange[1] === '' && matchRange[2]) {
          // bytes=-500：最后 500 字节
          start = Math.max(0, total - Number(matchRange[2]));
          end = total - 1;
        }
        if (Number.isFinite(start) && Number.isFinite(end)) {
          start = Math.max(0, Math.floor(start));
          end = Math.min(total - 1, Math.floor(end));
          if (start <= end && start < total) {
            res.writeHead(206, {
              ...baseHeaders,
              'Content-Range': `bytes ${start}-${end}/${total}`,
              'Content-Length': end - start + 1,
            });
            res.end(data.subarray(start, end + 1));
            return;
          }
        }
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }
    }
    res.writeHead(200, { ...baseHeaders, 'Content-Length': total });
    res.end(data);
    return;
  }

  // 5.7) 离线推送（Web Push）订阅
  if (req.method === 'GET' && pathname === '/api/push/status') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    const key = normalizeNameKey(session.name);
    let count = 0;
    try {
      count = Number(db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions WHERE name_key = ?').get(key)?.n) || 0;
    } catch {
      count = 0;
    }
    sendJson(res, 200, { ok: true, publicKey: getVapidKeys().publicKey, subscriptions: count });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/push/subscribe') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req, 6000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const sub = body && body.subscription && typeof body.subscription === 'object' ? body.subscription : {};
    const endpoint = String(sub.endpoint || '').trim();
    const p256dh = String((sub.keys && sub.keys.p256dh) || '').trim();
    const auth = String((sub.keys && sub.keys.auth) || '').trim();
    let endpointOk = false;
    try {
      const parsedEndpoint = new URL(endpoint);
      endpointOk = parsedEndpoint.protocol === 'https:';
    } catch {
      endpointOk = false;
    }
    if (!endpoint || endpoint.length > 700 || !endpointOk) {
      sendJson(res, 400, { error: '推送订阅地址不正确' });
      return;
    }
    if (!p256dh || p256dh.length > 200 || !auth || auth.length > 100) {
      sendJson(res, 400, { error: '推送订阅密钥不正确' });
      return;
    }
    const key = normalizeNameKey(session.name);
    const user = users[key];
    if (!user) {
      sendJson(res, 401, { error: '登录状态已失效，请重新登录' });
      return;
    }
    const now = Date.now();
    const expiration = Number(sub.expirationTime);
    try {
      db.prepare(
        `INSERT INTO push_subscriptions (endpoint, name_key, name, p256dh, auth, expiration_time, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(endpoint) DO UPDATE SET
           name_key = excluded.name_key,
           name = excluded.name,
           p256dh = excluded.p256dh,
           auth = excluded.auth,
           expiration_time = excluded.expiration_time,
           updated_at = excluded.updated_at`,
      ).run(
        endpoint,
        key,
        user.name,
        p256dh,
        auth,
        Number.isFinite(expiration) && expiration > 0 ? Math.round(expiration) : null,
        now,
        now,
      );
    } catch (error) {
      console.error('保存推送订阅失败：', error.message);
      sendJson(res, 500, { error: '通知没有开启成功，请稍后再试' });
      return;
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/push/unsubscribe') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req, 4000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const key = normalizeNameKey(session.name);
    try {
      if (body && body.all === true) {
        db.prepare('DELETE FROM push_subscriptions WHERE name_key = ?').run(key);
      } else {
        const endpoint = String((body && body.endpoint) || '').trim();
        if (!endpoint) {
          sendJson(res, 400, { error: '缺少订阅地址' });
          return;
        }
        db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND name_key = ?').run(endpoint, key);
      }
    } catch {
      // ignore
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  // 5.8) 语音通话信令：offer / answer / ice / hangup（服务器只转发，不保存声音）
  if (req.method === 'POST' && pathname === '/api/calls/offer') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录后再打电话' });
      return;
    }
    const callerKey = normalizeNameKey(session.name);
    const caller = users[callerKey];
    if (!caller) {
      sendJson(res, 401, { error: '登录状态已失效，请重新登录' });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req, 40_000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const targetKey = normalizeNameKey(body.to || '');
    const target = targetKey ? users[targetKey] : null;
    if (!target) {
      sendJson(res, 404, { error: '找不到这位已注册的同学' });
      return;
    }
    if (targetKey === callerKey) {
      sendJson(res, 400, { error: '不能打给自己哦' });
      return;
    }
    const sdp = typeof body.sdp === 'string' ? body.sdp : '';
    if (!sdp || sdp.length > 30_000) {
      sendJson(res, 400, { error: '通话信息不正确' });
      return;
    }
    if (findActiveCall(callerKey)) {
      sendJson(res, 409, { error: '你正在通话中，先挂断再打吧' });
      return;
    }
    if (findActiveCall(targetKey)) {
      sendJson(res, 409, { error: '对方正在通话中，请稍后再打' });
      return;
    }
    if (!isNameOnline(targetKey)) {
      sendJson(res, 409, { error: '对方现在不在线，不能打电话' });
      return;
    }
    const callId = randomUUID();
    const now = Date.now();
    calls.set(callId, {
      id: callId,
      callerKey,
      callerName: caller.name,
      calleeKey: targetKey,
      calleeName: target.name,
      status: 'ringing',
      createdAt: now,
      lastActivity: now,
    });
    sendToUsers('callOffer', { callId, from: caller.name, sdp }, [target.name]);
    sendJson(res, 200, { ok: true, callId, to: target.name });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/calls/answer') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录后再接听电话' });
      return;
    }
    const viewerKey = normalizeNameKey(session.name);
    let body;
    try {
      body = await readJsonBody(req, 40_000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const callId = String(body.callId || '');
    const call = calls.get(callId);
    if (!call) {
      sendJson(res, 404, { error: '这个通话已经结束了' });
      return;
    }
    if (viewerKey !== call.calleeKey) {
      sendJson(res, 403, { error: '这不是打给你的电话' });
      return;
    }
    if (call.status !== 'ringing') {
      sendJson(res, 409, { error: '这个通话已经接听过了' });
      return;
    }
    const sdp = typeof body.sdp === 'string' ? body.sdp : '';
    if (!sdp || sdp.length > 30_000) {
      sendJson(res, 400, { error: '通话信息不正确' });
      return;
    }
    call.status = 'answered';
    call.answeredAt = Date.now();
    call.lastActivity = Date.now();
    sendToUsers('callAnswer', { callId, sdp }, [call.callerName]);
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/calls/ice') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    const viewerKey = normalizeNameKey(session.name);
    let body;
    try {
      body = await readJsonBody(req, 8000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const call = calls.get(String(body.callId || ''));
    if (!call) {
      sendJson(res, 404, { error: '这个通话已经结束了' });
      return;
    }
    if (viewerKey !== call.callerKey && viewerKey !== call.calleeKey) {
      sendJson(res, 403, { error: '你不是这个通话的参与者' });
      return;
    }
    const candidate = body.candidate && typeof body.candidate === 'object' ? body.candidate : null;
    if (!candidate || typeof candidate.candidate !== 'string' || candidate.candidate.length > 3000) {
      sendJson(res, 400, { error: '通话连接信息不正确' });
      return;
    }
    call.lastActivity = Date.now();
    const otherName = viewerKey === call.callerKey ? call.calleeName : call.callerName;
    sendToUsers('callIce', {
      callId: call.id,
      candidate: {
        candidate: candidate.candidate,
        sdpMid: typeof candidate.sdpMid === 'string' ? candidate.sdpMid : null,
        sdpMLineIndex: Number.isInteger(candidate.sdpMLineIndex) ? candidate.sdpMLineIndex : null,
        usernameFragment: typeof candidate.usernameFragment === 'string' ? candidate.usernameFragment : null,
      },
    }, [otherName]);
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/calls/hangup') {
    const session = getSessionFromRequest(req);
    if (!session) {
      sendJson(res, 401, { error: '请先登录' });
      return;
    }
    const viewerKey = normalizeNameKey(session.name);
    let body;
    try {
      body = await readJsonBody(req, 4000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    const callId = String(body.callId || '');
    const call = calls.get(callId);
    if (!call) {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (viewerKey !== call.callerKey && viewerKey !== call.calleeKey) {
      sendJson(res, 403, { error: '你不是这个通话的参与者' });
      return;
    }
    calls.delete(callId);
    const isCaller = viewerKey === call.callerKey;
    const otherName = isCaller ? call.calleeName : call.callerName;
    const reason = ['ended', 'declined', 'canceled', 'busy'].includes(body.reason) ? body.reason : 'ended';
    sendToUsers(
      'callEnded',
      { callId, reason, by: isCaller ? call.callerName : call.calleeName },
      [otherName],
    );
    sendJson(res, 200, { ok: true });
    return;
  }

  // 6) 管理员登录 / 退出
  if (req.method === 'POST' && pathname === '/api/admin/login') {
    const ip = getClientIp(req);
    const now = Date.now();
    let attempt = loginAttempts.get(ip);
    if (!attempt || attempt.resetAt < now) {
      attempt = { count: 0, resetAt: now + 60_000 };
      loginAttempts.set(ip, attempt);
    }
    if (attempt.count >= 10) {
      sendJson(res, 429, { error: '尝试次数太多，请 1 分钟后再试' });
      return;
    }
    let body;
    try {
      body = await readJsonBody(req, 2000);
    } catch (error) {
      sendJson(res, error.status || 400, { error: error.message });
      return;
    }
    attempt.count += 1;
    const adminName = typeof body.name === 'string'
      ? String(body.name).trim()
      : '';
    const adminKey = normalizeNameKey(adminName);
    const adminUser = ADMIN_NAMES.has(adminKey) ? users[adminKey] : null;
    const namedAdminLogin = Boolean(
      adminUser
      && typeof body.password === 'string'
      && verifyStudentPassword(body.password, adminUser),
    );
    if (!passwordMatches(body.password) && !namedAdminLogin) {
      sendJson(res, 401, { error: '密码不对，再试一次' });
      return;
    }
    loginAttempts.delete(ip);
    const token = createAdminSession(req, namedAdminLogin
      ? { actor: adminUser.name, isSuper: false, role: 'named' }
      : { actor: 'admin', isSuper: true, role: 'super' });
    audit(namedAdminLogin ? adminUser.name : '管理员密码', '管理员登录', `${ip} · ${String(req.headers['user-agent'] || '').slice(0, 80)}`);
    let userCookie = '';
    if (namedAdminLogin) {
      const sessionToken = await createSession(adminUser.name);
      userCookie = sessionCookie(req, sessionToken, Math.floor(SESSION_TTL_MS / 1000));
    }
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Set-Cookie': [
        adminCookie(req, token, Math.floor(ADMIN_TOKEN_TTL_MS / 1000)),
        ...(userCookie ? [userCookie] : []),
      ],
    });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (req.method === 'POST' && pathname === '/api/admin/logout') {
    const token = getAdminToken(req);
    if (token) destroyAdminSession(token);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Set-Cookie': adminCookie(req, '', 0),
    });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  // 7) 管理后台接口（需要登录）
  if (pathname.startsWith('/api/admin/')) {
    if (!isAdmin(req)) {
      sendJson(res, 401, { error: '请先登录管理员账号' });
      return;
    }
    if (req.method === 'GET' && pathname === '/api/admin/state') {
      const state = buildAdminState();
      const sess = getAdminSession(req);
      state.me = {
        actor: sess?.actor || 'admin',
        super: Boolean(sess?.super),
        permissions: adminPermissionList(req),
        tokenPrefix: sess?.token ? sess.token.slice(0, 8) : '',
      };
      if (Array.isArray(state.adminSessions)) {
        for (const item of state.adminSessions) item.current = item.token === state.me.tokenPrefix;
      }
      sendJson(res, 200, state);
      return;
    }
    if (req.method === 'GET' && pathname === '/api/admin/backup') {
      if (!adminCan(req, 'system')) {
        sendJson(res, 403, { error: '当前管理员身份没有备份权限' });
        return;
      }
      try {
        const payload = buildBackupPayload();
        setSetting('last_backup_at', String(Date.now()));
        audit(getAdminSession(req)?.actor || '管理员', '导出备份', `包含数据库与加密主密钥（约 ${Math.round((payload.dbBase64.length * 0.75) / 1024)} KB）`);
        const stamp = new Date(Date.now() + 8 * 3600 * 1000).toISOString().replace(/[-:T]/g, '').slice(0, 12);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="g53-backup-${stamp}.json"`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(JSON.stringify(payload));
      } catch (error) {
        sendJson(res, 500, { error: error.message || '导出备份失败' });
      }
      return;
    }
    if (req.method === 'POST' && pathname === '/api/admin/restore') {
      if (!adminCan(req, 'system')) {
        sendJson(res, 403, { error: '当前管理员身份没有恢复权限' });
        return;
      }
      if (!getAdminSession(req)?.super) {
        sendJson(res, 403, { error: '恢复备份会覆盖全部数据，只有用管理员总密码登录的会话可以操作。' });
        return;
      }
      let body;
      try {
        body = await readJsonBody(req, 80 * 1024 * 1024);
      } catch (error) {
        sendJson(res, error.status || 400, { error: error.message });
        return;
      }
      if (String(body.confirm || '') !== 'RESTORE') {
        sendJson(res, 400, { error: '请输入 RESTORE 确认恢复' });
        return;
      }
      if (!body.backup || typeof body.backup !== 'object') {
        sendJson(res, 400, { error: '请选择备份文件内容' });
        return;
      }
      try {
        const result = restoreBackupPayload(body.backup);
        await reloadAllStateAfterRestore();
        setSetting('last_restore_at', String(Date.now()));
        audit(getAdminSession(req)?.actor || '管理员', '恢复备份', `恢复了 ${result.tables} 张表的数据`);
        sendJson(res, 200, { ok: true, tables: result.tables, state: buildAdminState() });
      } catch (error) {
        console.warn('恢复备份失败：', error.message);
        sendJson(res, error.status || 500, { error: error.message || '恢复备份失败' });
      }
      return;
    }
    if (req.method === 'POST' && pathname === '/api/admin/action') {
      let body;
      try {
        body = await readJsonBody(req, 4000);
      } catch (error) {
        sendJson(res, error.status || 400, { error: error.message });
        return;
      }
      await handleAdminAction(req, body, res);
      return;
    }
    sendJson(res, 404, { error: '接口不存在' });
    return;
  }

  // 8) 其他请求
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('404 找不到这个页面');
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    console.error('请求处理出错：', error);
    if (!res.headersSent) {
      sendJson(res, 500, { error: '服务器开小差了，请稍后再试' });
    } else {
      res.end();
    }
  });
});

mkdirSync(DATA_DIR, { recursive: true });
await loadHistory();
loadChatExtras();
await loadPrivateHistory();
await loadModeration();
await loadUsers();
await loadVipWallets();
await loadSessions();
loadAdminSessions();
await refreshNameList();
await refreshBlockedTerms();
claimAllVipRewards();

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`❌ 端口 ${PORT} 已被占用。可以先关掉占用它的程序，或者换个端口启动：`);
    console.error(`   set PORT=3001 && node server.js`);
    process.exit(1);
  }
  throw error;
});

server.listen(PORT, HOST, () => {
  console.log('\n✅ G5-3 聊天室已经启动！');
  console.log(`   在浏览器打开：http://localhost:${PORT}`);
  for (const nets of Object.values(os.networkInterfaces())) {
    for (const net of nets || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`   同一 Wi-Fi 的同学打开：http://${net.address}:${PORT}`);
      }
    }
  }
  console.log(`   数据库文件（SQLite）：${DB_FILE}`);
  console.log(`\n🛡️  管理后台：http://localhost:${PORT}/admin`);
  if (ADMIN_PASSWORD_FROM_ENV) {
    console.log('   管理员密码：使用环境变量 ADMIN_PASSWORD 中设置的密码');
  } else if (adminPasswordGenerated) {
    console.log(`   管理员密码：${adminPassword}（已自动生成并保存到 data/chatroom.db）`);
  } else {
    console.log(`   管理员密码：${adminPassword}（来自 data/chatroom.db）`);
  }
  console.log('   按 Ctrl + C 可以停止服务器\n');
});

// 定时心跳：防止长时间没人说话时连接被代理断开
setInterval(() => {
  for (const [connId, client] of clients) {
    try {
      client.res.write(': keep-alive\n\n');
    } catch {
      clients.delete(connId);
    }
  }
}, 20_000).unref();

// 定时检查每日 VIP 奖励：到北京时间 0 点后，在线和离线的同学都会自动到账
setInterval(() => {
  try {
    claimAllVipRewards();
  } catch (error) {
    console.warn('⚠️ 发放每日 VIP 奖励失败：', error.message);
  }
}, 30_000).unref();

// 定时清理超时没人接听的语音通话（响铃 60 秒后自动取消）
setInterval(() => {
  try {
    cleanupStaleCalls();
  } catch (error) {
    console.warn('⚠️ 清理超时通话失败：', error.message);
  }
}, 10_000).unref();

// 定时检查待办提醒 / 到期提醒（只推给在线且未完成的待办本人）
setInterval(() => {
  checkTodoReminders();
}, 45_000).unref();
