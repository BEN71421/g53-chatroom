// ============================================================
// 班级互动中心 · 后端模块（接龙报名 / 班级课表 / 匿名建议箱）
//
// 零第三方依赖，只使用 Node.js 自带模块。
// 数据库表统一使用 class_ 前缀，不碰其它模块的表。
//
// 主智能体的接线方式：
//   import { createClassService } from './class-service.js';
//   const runtime = createClassService({
//     db, getSession, isAdmin, adminCan, getUsers, normalizeNameKey,
//     broadcast, sendJson, readJsonBody, isAdminName,
//   });
//   // 路由里：
//   if (pathname.startsWith('/api/class/')) { await runtime.handleRequest(req, res, url); return; }
//
// 所有路由（全部在 /api/class/ 下）：
//   GET    /api/class/admin-hint
//   GET    /api/class/chains
//   POST   /api/class/chains
//   GET    /api/class/chains/:id
//   DELETE /api/class/chains/:id
//   POST   /api/class/chains/:id/join | /leave | /close
//   GET    /api/class/timetable
//   PUT    /api/class/timetable   （POST 等价）
//   GET    /api/class/timetable/today
//   GET    /api/class/suggestions        （?status=）
//   POST   /api/class/suggestions
//   POST   /api/class/suggestions/:id/reply
//   DELETE /api/class/suggestions/:id
// ============================================================
import { randomBytes } from 'node:crypto';

const API_PREFIX = '/api/class';

// ---------- 业务常量 ----------
const CHAIN_TITLE_MAX = 60;
const CHAIN_NOTE_MAX = 500;
const CHAIN_CAPACITY_MIN = 1;
const CHAIN_CAPACITY_MAX = 200;
const CHAIN_CREATE_WINDOW_MS = 10 * 60 * 1000; // 每个账号 10 分钟最多发起 5 个
const CHAIN_CREATE_MAX = 5;
const CHAIN_TITLE_WINDOW_MS = 60 * 60 * 1000; // 同一标题 1 小时内不能重复
const CHAIN_LIST_MAX = 50;
const CHAIN_SCAN_MAX = 200;
const CHAIN_PREVIEW_MAX = 5;

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const TIMETABLE_DAYS = 7;
const TIMETABLE_DEFAULT_PERIODS = 8;
const TIMETABLE_MAX_PERIODS = 12;
const TIMETABLE_CELL_MAX = 30;

const SUGGESTION_CATEGORIES = ['study', 'food', 'activity', 'facility', 'other'];
const SUGGESTION_STATUSES = ['new', 'planned', 'done', 'hidden'];
const SUGGESTION_PUBLIC_STATUSES = ['planned', 'done'];
const SUGGESTION_CONTENT_MIN = 5;
const SUGGESTION_CONTENT_MAX = 500;
const SUGGESTION_REPLY_MAX = 500;
const SUGGESTION_RATE_WINDOW_MS = 60 * 60 * 1000; // 每个账号 1 小时最多 5 条（只记在内存里）
const SUGGESTION_RATE_MAX = 5;
const SUGGESTION_LIST_MAX = 200;

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;

// ---------- 小工具 ----------

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

function charLen(value) {
  return Array.from(String(value ?? '')).length;
}

function clipChars(value, max) {
  const chars = Array.from(String(value ?? ''));
  return chars.length > max ? chars.slice(0, max).join('') : chars.join('');
}

/** 清理单行文本：去控制字符、压缩空白、去首尾空白 */
function cleanLine(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 清理多行文本：统一换行、去控制字符、最多保留一个空行 */
function cleanBlock(value) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeTitle(value) {
  return cleanLine(value).normalize('NFKC').replace(/\s+/g, '').toLowerCase();
}

function toBool(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const text = String(value ?? '').trim().toLowerCase();
  return text === 'true' || text === '1' || text === 'on' || text === 'yes';
}

function normalizeColor(value) {
  const text = String(value ?? '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(text) ? text.toLowerCase() : '';
}

function isoOf(ms) {
  const n = Number(ms);
  return Number.isFinite(n) ? new Date(n).toISOString() : null;
}

// ---------- 建表 ----------

function ensureSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS class_chains (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      capacity INTEGER,
      close_at TEXT,
      closed INTEGER NOT NULL DEFAULT 0,
      created_by_key TEXT NOT NULL,
      created_by_name TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_class_chains_created ON class_chains (created_at DESC);

    CREATE TABLE IF NOT EXISTS class_chain_signups (
      chain_id TEXT NOT NULL,
      name_key TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (chain_id, name_key)
    );
    CREATE INDEX IF NOT EXISTS idx_class_chain_signups_time ON class_chain_signups (chain_id, created_at);

    CREATE TABLE IF NOT EXISTS class_timetable (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      data TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      updated_by TEXT NOT NULL DEFAULT ''
    );

    -- 匿名建议箱：刻意不保存提交者姓名 / nameKey / 任何可反推的身份。
    -- anon_key 是每次提交都重新生成的随机值（randomBytes），和账号没有任何关系，接口也永不返回它。
    CREATE TABLE IF NOT EXISTS class_suggestions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'other',
      status TEXT NOT NULL DEFAULT 'new',
      reply TEXT NOT NULL DEFAULT '',
      replied_at INTEGER,
      created_at INTEGER NOT NULL,
      anon_key TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_class_suggestions_created ON class_suggestions (created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_class_suggestions_status ON class_suggestions (status, created_at DESC);
  `);
}

// ---------- 课表的默认结构与归一化 ----------

function defaultPeriodsFor(day) {
  if (day >= 6) return []; // 周六周日默认没课
  return Array.from({ length: TIMETABLE_DEFAULT_PERIODS }, (_, i) => ({ index: i + 1, subject: '', note: '' }));
}

function defaultTimetableDays() {
  return Array.from({ length: TIMETABLE_DAYS }, (_, i) => ({ day: i + 1, periods: defaultPeriodsFor(i + 1) }));
}

/** 把数据库里读出来的课表数据修成稳定结构（坏数据不抛错，直接当成空课） */
function normalizeStoredDays(rawDays) {
  const map = new Map();
  if (Array.isArray(rawDays)) {
    for (const entry of rawDays) {
      const day = Number(entry?.day);
      if (!Number.isInteger(day) || day < 1 || day > TIMETABLE_DAYS) continue;
      const cells = new Map();
      const periodsIn = Array.isArray(entry?.periods) ? entry.periods : [];
      periodsIn.forEach((p, i) => {
        const hasIndex = p && p.index !== undefined && p.index !== null && String(p.index).trim() !== '';
        const index = hasIndex ? Number(p.index) : i + 1;
        if (!Number.isInteger(index) || index < 1 || index > TIMETABLE_MAX_PERIODS || cells.has(index)) return;
        const subject = clipChars(cleanLine(p?.subject), TIMETABLE_CELL_MAX);
        const note = clipChars(cleanLine(p?.note), TIMETABLE_CELL_MAX);
        const color = normalizeColor(p?.color);
        // 空课也保留下来：管理员提交了几节，读回来就是几节（1..N 连续）
        cells.set(index, color ? { index, subject, note, color } : { index, subject, note });
      });
      const max = cells.size ? Math.max(...cells.keys()) : 0;
      const periods = [];
      for (let i = 1; i <= max; i += 1) periods.push(cells.get(i) || { index: i, subject: '', note: '' });
      map.set(day, periods);
    }
  }
  return Array.from({ length: TIMETABLE_DAYS }, (_, i) => {
    const day = i + 1;
    return { day, periods: map.has(day) ? map.get(day) : defaultPeriodsFor(day) };
  });
}

function beijingToday(now = Date.now()) {
  const shifted = new Date(now + BEIJING_OFFSET_MS);
  const jsDay = shifted.getUTCDay(); // 0 = 周日
  const day = jsDay === 0 ? 7 : jsDay;
  return { day, weekday: WEEKDAY_LABELS[day - 1], date: shifted.toISOString().slice(0, 10) };
}

// ============================================================
// 工厂
// ============================================================

export function createClassService(ctx = {}) {
  const db = ctx.db;
  if (!db || typeof db.prepare !== 'function' || typeof db.exec !== 'function') {
    throw new Error('createClassService 需要传入已经打开的 ctx.db（node:sqlite 的 DatabaseSync）');
  }
  ensureSchema(db);

  // 内存限流：nameKey -> [时间戳]。只在内存里，不落库。
  const chainCreateLog = new Map();
  const suggestionLog = new Map();

  // ---------- ctx 适配 ----------

  function nameKeyOf(name) {
    if (typeof ctx.normalizeNameKey === 'function') {
      const key = ctx.normalizeNameKey(name);
      if (key) return String(key);
    }
    return String(name ?? '')
      .normalize('NFKC')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  /** 登录学生（没登录返回 null） */
  function readSession(req) {
    let raw = null;
    try {
      raw = typeof ctx.getSession === 'function' ? ctx.getSession(req) : null;
    } catch {
      raw = null;
    }
    const name = raw && raw.name != null ? String(raw.name).trim() : '';
    if (!name) return null;
    const key = nameKeyOf(name);
    if (!key) return null;
    return { name, key };
  }

  function adminLoggedIn(req) {
    try {
      return typeof ctx.isAdmin === 'function' ? Boolean(ctx.isAdmin(req)) : false;
    } catch {
      return false;
    }
  }

  /** 管理员是否拥有某个后台权限；ctx.adminCan 不存在时退回 isAdmin */
  function adminHas(req, permission) {
    try {
      if (typeof ctx.adminCan === 'function') return Boolean(ctx.adminCan(req, permission));
    } catch {
      /* 当作没有权限 */
    }
    return adminLoggedIn(req);
  }

  function adminOrContent(req) {
    return adminLoggedIn(req) || adminHas(req, 'content');
  }

  function adminDisplayName(req) {
    try {
      const value = typeof ctx.isAdminName === 'function' ? ctx.isAdminName(req) : ctx.isAdminName;
      if (typeof value === 'string' && value.trim()) return value.trim();
    } catch {
      /* 忽略 */
    }
    return '';
  }

  function reply(res, status, data) {
    if (typeof ctx.sendJson === 'function') {
      ctx.sendJson(res, status, data);
      return;
    }
    if (!res || res.writableEnded) return;
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(JSON.stringify(data));
  }

  function broadcast(event, data) {
    if (typeof ctx.broadcast !== 'function') return;
    try {
      ctx.broadcast(event, data);
    } catch {
      /* 推送失败不影响主流程 */
    }
  }

  /** 读 JSON 请求体；ctx.readJsonBody 不存在时用自己的实现 */
  function fallbackReadJsonBody(req, limit) {
    return new Promise((resolve, reject) => {
      if (!req || typeof req.on !== 'function') {
        const raw = req && req.body;
        if (typeof raw === 'string') {
          try {
            resolve(JSON.parse(raw));
          } catch {
            reject(new HttpError(400, '请求格式不正确'));
          }
          return;
        }
        resolve(raw && typeof raw === 'object' ? raw : {});
        return;
      }
      let size = 0;
      let done = false;
      const chunks = [];
      req.on('data', (chunk) => {
        if (done) return;
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
        size += buf.length;
        if (size > limit) {
          done = true;
          reject(new HttpError(413, '提交的内容太大了'));
          try {
            req.destroy();
          } catch {
            /* 忽略 */
          }
          return;
        }
        chunks.push(buf);
      });
      req.on('end', () => {
        if (done) return;
        const text = Buffer.concat(chunks).toString('utf8').trim();
        if (!text) {
          resolve({});
          return;
        }
        try {
          resolve(JSON.parse(text));
        } catch {
          reject(new HttpError(400, '请求格式不正确'));
        }
      });
      req.on('error', () => {
        if (done) return;
        done = true;
        reject(new HttpError(400, '请求没有读取成功'));
      });
    });
  }

  async function readBody(req, limit = 8000) {
    let parsed;
    try {
      parsed = typeof ctx.readJsonBody === 'function'
        ? await ctx.readJsonBody(req, limit)
        : await fallbackReadJsonBody(req, limit);
    } catch (err) {
      if (err instanceof HttpError) throw err;
      const status = Number(err && err.status) || 400;
      throw new HttpError(status >= 400 && status < 500 ? status : 400, String((err && err.message) || '请求格式不正确'));
    }
    if (parsed === undefined || parsed === null) return {};
    if (typeof parsed !== 'object' || Array.isArray(parsed)) throw new HttpError(400, '请求格式不正确');
    return parsed;
  }

  /** 用名单里的最新名字；拿不到就用报名时记下的名字 */
  function displayName(key, fallback) {
    try {
      if (typeof ctx.getUsers === 'function' && key) {
        const users = ctx.getUsers();
        const found = users ? users[key] : null;
        if (found && typeof found.name === 'string' && found.name.trim()) return found.name.trim();
      }
    } catch {
      /* 忽略 */
    }
    return fallback || '';
  }

  function pruneLog(map, key, now, windowMs) {
    const kept = (map.get(key) || []).filter((t) => now - t < windowMs);
    map.set(key, kept);
    return kept;
  }

  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    let result;
    try {
      result = fn();
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* 忽略 */
      }
      throw err;
    }
    try {
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* 忽略 */
      }
      throw err;
    }
    return result;
  }

  // ============================================================
  // 一、接龙报名
  // ============================================================

  function chainState(row, now) {
    const manual = Boolean(Number(row.closed));
    const deadline = row.close_at ? Date.parse(row.close_at) : NaN;
    const expired = Number.isFinite(deadline) && deadline <= now;
    return { manual, expired, closed: manual || expired };
  }

  function signupRowsOf(chainId) {
    return db
      .prepare('SELECT chain_id, name_key, name, created_at FROM class_chain_signups WHERE chain_id = ? ORDER BY created_at ASC, rowid ASC')
      .all(chainId);
  }

  function signupRowsFor(ids) {
    const map = new Map();
    if (!ids.length) return map;
    const placeholders = ids.map(() => '?').join(', ');
    const rows = db
      .prepare(
        `SELECT chain_id, name_key, name, created_at FROM class_chain_signups
         WHERE chain_id IN (${placeholders}) ORDER BY created_at ASC, rowid ASC`,
      )
      .all(...ids);
    for (const row of rows) {
      const list = map.get(row.chain_id);
      if (list) list.push(row);
      else map.set(row.chain_id, [row]);
    }
    return map;
  }

  function buildChain(row, signups, viewer, admin, now) {
    const state = chainState(row, now);
    const list = signups.map((s, i) => ({
      position: i + 1,
      name: displayName(s.name_key, s.name),
      joinedAt: isoOf(s.created_at),
      mine: Boolean(viewer && s.name_key === viewer.key),
    }));
    const count = list.length;
    const capacity = row.capacity == null ? null : Number(row.capacity);
    const full = capacity != null && count >= capacity;
    const isOwner = Boolean(viewer && row.created_by_key === viewer.key);
    return {
      id: row.id,
      title: row.title,
      note: row.note || '',
      capacity,
      closeAt: row.close_at || null,
      closed: state.closed,
      manuallyClosed: state.manual,
      expired: state.expired,
      full,
      count,
      signupCount: count,
      remaining: capacity == null ? null : Math.max(0, capacity - count),
      createdBy: displayName(row.created_by_key, row.created_by_name),
      createdAt: isoOf(row.created_at),
      joined: list.some((item) => item.mine),
      isOwner,
      canManage: isOwner || admin,
      preview: list.slice(0, CHAIN_PREVIEW_MAX).map((item) => item.name),
      signups: list,
    };
  }

  function chainOr404(id) {
    const row = db.prepare('SELECT * FROM class_chains WHERE id = ?').get(id);
    if (!row) throw new HttpError(404, '这个接龙不存在，可能已经被删除了');
    return row;
  }

  function chainResponse(row, viewer, admin) {
    return buildChain(row, signupRowsOf(row.id), viewer, admin, Date.now());
  }

  function parseCapacity(value) {
    if (value === undefined || value === null) return null;
    if (typeof value === 'string' && value.trim() === '') return null;
    let n;
    if (typeof value === 'number') n = value;
    else if (typeof value === 'string' && /^\d+$/.test(value.trim())) n = Number(value.trim());
    else throw new HttpError(400, `名额需要是 ${CHAIN_CAPACITY_MIN} 到 ${CHAIN_CAPACITY_MAX} 的整数`);
    if (!Number.isInteger(n) || n < CHAIN_CAPACITY_MIN || n > CHAIN_CAPACITY_MAX) {
      throw new HttpError(400, `名额需要是 ${CHAIN_CAPACITY_MIN} 到 ${CHAIN_CAPACITY_MAX} 的整数`);
    }
    return n;
  }

  function parseCloseAt(value) {
    if (value === undefined || value === null) return null;
    const text = String(value).trim();
    if (!text) return null;
    const ms = Date.parse(text);
    if (!Number.isFinite(ms)) throw new HttpError(400, '截止时间格式不正确');
    return new Date(ms).toISOString();
  }

  function listChains(req, res) {
    const viewer = readSession(req);
    const admin = adminOrContent(req);
    const now = Date.now();
    const rows = db.prepare('SELECT * FROM class_chains ORDER BY created_at DESC, id DESC LIMIT ?').all(CHAIN_SCAN_MAX);
    // 未关闭优先，再按创建时间倒序（sort 是稳定的，rows 本来就是时间倒序）
    rows.sort((a, b) => Number(chainState(a, now).closed) - Number(chainState(b, now).closed) || Number(b.created_at) - Number(a.created_at));
    const top = rows.slice(0, CHAIN_LIST_MAX);
    const signups = signupRowsFor(top.map((row) => row.id));
    const chains = top.map((row) => buildChain(row, signups.get(row.id) || [], viewer, admin, now));
    return reply(res, 200, { ok: true, chains, total: chains.length, now: isoOf(now) });
  }

  async function createChain(req, res) {
    const session = readSession(req);
    if (!session) return reply(res, 401, { error: '请先登录' });
    const body = await readBody(req, 8000);

    const title = cleanLine(body.title);
    if (charLen(title) < 1) return reply(res, 400, { error: '请填写接龙标题' });
    if (charLen(title) > CHAIN_TITLE_MAX) return reply(res, 400, { error: `标题最多 ${CHAIN_TITLE_MAX} 个字` });

    const note = cleanBlock(body.note);
    if (charLen(note) > CHAIN_NOTE_MAX) return reply(res, 400, { error: `说明最多 ${CHAIN_NOTE_MAX} 个字` });

    const capacity = parseCapacity(body.capacity);
    const closeAt = parseCloseAt(body.closeAt);

    const now = Date.now();
    const log = pruneLog(chainCreateLog, session.key, now, CHAIN_CREATE_WINDOW_MS);
    if (log.length >= CHAIN_CREATE_MAX) {
      return reply(res, 429, { error: '发起得太频繁了，过 10 分钟再试' });
    }

    const titleKey = normalizeTitle(title);
    const recentTitles = db.prepare('SELECT title FROM class_chains WHERE created_at > ?').all(now - CHAIN_TITLE_WINDOW_MS);
    if (recentTitles.some((row) => normalizeTitle(row.title) === titleKey)) {
      return reply(res, 409, { error: '一小时内已经有同名的接龙了，换个标题吧' });
    }

    const id = randomBytes(9).toString('base64url');
    db.prepare(
      `INSERT INTO class_chains (id, title, note, capacity, close_at, closed, created_by_key, created_by_name, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`,
    ).run(id, title, note, capacity, closeAt, session.key, session.name, now);
    log.push(now);
    chainCreateLog.set(session.key, log);

    broadcast('class:chains', { action: 'created', id });
    const row = db.prepare('SELECT * FROM class_chains WHERE id = ?').get(id);
    return reply(res, 200, { ok: true, chain: buildChain(row, [], session, adminOrContent(req), now) });
  }

  function getChain(req, res, id) {
    const viewer = readSession(req);
    const admin = adminOrContent(req);
    let row;
    try {
      row = chainOr404(id);
    } catch (err) {
      if (err instanceof HttpError) return reply(res, err.status, { error: err.message });
      throw err;
    }
    return reply(res, 200, { ok: true, chain: chainResponse(row, viewer, admin) });
  }

  async function joinChain(req, res, id) {
    const session = readSession(req);
    if (!session) return reply(res, 401, { error: '请先登录' });
    const now = Date.now();

    // 事务保证：不会超员、不会重复报名（同一人只能报一次）
    transaction(() => {
      const chain = db.prepare('SELECT * FROM class_chains WHERE id = ?').get(id);
      if (!chain) throw new HttpError(404, '这个接龙不存在，可能已经被删除了');
      if (chainState(chain, now).closed) throw new HttpError(409, '接龙已经关闭，不能再报名了');
      const existing = db.prepare('SELECT 1 AS ok FROM class_chain_signups WHERE chain_id = ? AND name_key = ?').get(id, session.key);
      if (existing) throw new HttpError(409, '你已经报过名了');
      const capacity = chain.capacity == null ? null : Number(chain.capacity);
      if (capacity != null) {
        const row = db.prepare('SELECT COUNT(*) AS c FROM class_chain_signups WHERE chain_id = ?').get(id);
        if (Number(row ? row.c : 0) >= capacity) throw new HttpError(409, '名额已经满了');
      }
      db.prepare('INSERT INTO class_chain_signups (chain_id, name_key, name, created_at) VALUES (?, ?, ?, ?)').run(id, session.key, session.name, now);
    });

    broadcast('class:chains', { action: 'joined', id });
    const row = db.prepare('SELECT * FROM class_chains WHERE id = ?').get(id);
    return reply(res, 200, { ok: true, chain: chainResponse(row, session, adminOrContent(req)) });
  }

  async function leaveChain(req, res, id) {
    const session = readSession(req);
    if (!session) return reply(res, 401, { error: '请先登录' });
    const row = chainOr404(id);
    const info = db.prepare('DELETE FROM class_chain_signups WHERE chain_id = ? AND name_key = ?').run(id, session.key);
    if (!Number(info.changes)) return reply(res, 404, { error: '你还没有报名这个接龙' });
    broadcast('class:chains', { action: 'left', id });
    return reply(res, 200, { ok: true, chain: chainResponse(row, session, adminOrContent(req)) });
  }

  async function closeChain(req, res, id) {
    const session = readSession(req);
    const admin = adminOrContent(req);
    if (!session && !admin) return reply(res, 401, { error: '请先登录' });
    const body = await readBody(req, 2000);
    const row = chainOr404(id);
    if (!admin && !(session && row.created_by_key === session.key)) {
      return reply(res, 403, { error: '只有发起人或管理员可以关闭这个接龙' });
    }
    const closed = body.closed === undefined || body.closed === null ? true : toBool(body.closed);
    db.prepare('UPDATE class_chains SET closed = ? WHERE id = ?').run(closed ? 1 : 0, id);
    broadcast('class:chains', { action: closed ? 'closed' : 'reopened', id });
    const fresh = db.prepare('SELECT * FROM class_chains WHERE id = ?').get(id);
    return reply(res, 200, { ok: true, chain: chainResponse(fresh, session, admin) });
  }

  async function deleteChain(req, res, id) {
    const session = readSession(req);
    const admin = adminOrContent(req);
    if (!session && !admin) return reply(res, 401, { error: '请先登录' });
    const row = chainOr404(id);
    if (!admin && !(session && row.created_by_key === session.key)) {
      return reply(res, 403, { error: '只有发起人或管理员可以删除这个接龙' });
    }
    transaction(() => {
      db.prepare('DELETE FROM class_chain_signups WHERE chain_id = ?').run(id);
      db.prepare('DELETE FROM class_chains WHERE id = ?').run(id);
    });
    broadcast('class:chains', { action: 'deleted', id });
    return reply(res, 200, { ok: true, id, deleted: true });
  }

  // ============================================================
  // 二、班级课表
  // ============================================================

  function loadTimetable() {
    const row = db.prepare('SELECT data, updated_at, updated_by FROM class_timetable WHERE id = 1').get();
    if (!row) return { days: defaultTimetableDays(), updatedAt: null, updatedBy: '' };
    let parsed = null;
    try {
      parsed = JSON.parse(String(row.data || '{}'));
    } catch {
      parsed = null;
    }
    return {
      days: normalizeStoredDays(parsed && parsed.days),
      updatedAt: row.updated_at == null ? null : isoOf(row.updated_at),
      updatedBy: row.updated_by || '',
    };
  }

  function getTimetable(req, res) {
    const tt = loadTimetable();
    return reply(res, 200, {
      ok: true,
      days: tt.days,
      updatedAt: tt.updatedAt,
      updatedBy: tt.updatedBy,
      defaultPeriods: TIMETABLE_DEFAULT_PERIODS,
      maxPeriods: TIMETABLE_MAX_PERIODS,
      today: beijingToday(),
    });
  }

  /** 校验并归一化管理员提交的课表；任何不合法都抛 400 */
  function normalizeSubmittedDays(rawDays) {
    if (!Array.isArray(rawDays)) throw new HttpError(400, '课表数据格式不正确');
    if (rawDays.length > TIMETABLE_DAYS) throw new HttpError(400, `课表最多 ${TIMETABLE_DAYS} 天`);
    const map = new Map();
    for (const entry of rawDays) {
      const day = Number(entry && entry.day);
      if (!Number.isInteger(day) || day < 1 || day > TIMETABLE_DAYS) throw new HttpError(400, '星期只能是 1 到 7');
      if (map.has(day)) throw new HttpError(400, '同一天不能重复出现');
      const periodsIn = Array.isArray(entry && entry.periods) ? entry.periods : [];
      if (periodsIn.length > TIMETABLE_MAX_PERIODS) throw new HttpError(400, `每天最多 ${TIMETABLE_MAX_PERIODS} 节课`);
      const cells = new Map();
      periodsIn.forEach((p, i) => {
        const hasIndex = p && p.index !== undefined && p.index !== null && String(p.index).trim() !== '';
        const index = hasIndex ? Number(p.index) : i + 1;
        if (!Number.isInteger(index) || index < 1 || index > TIMETABLE_MAX_PERIODS) {
          throw new HttpError(400, `节次只能是 1 到 ${TIMETABLE_MAX_PERIODS}`);
        }
        if (cells.has(index)) throw new HttpError(400, '同一节次不能重复出现');
        const subject = cleanLine(p && p.subject);
        if (charLen(subject) > TIMETABLE_CELL_MAX) throw new HttpError(400, `每节课的名称最多 ${TIMETABLE_CELL_MAX} 个字`);
        const note = cleanLine(p && p.note);
        if (charLen(note) > TIMETABLE_CELL_MAX) throw new HttpError(400, `每节课的备注最多 ${TIMETABLE_CELL_MAX} 个字`);
        const color = normalizeColor(p && p.color);
        cells.set(index, color ? { index, subject, note, color } : { index, subject, note });
      });
      const max = cells.size ? Math.max(...cells.keys()) : 0;
      const periods = [];
      for (let i = 1; i <= max; i += 1) periods.push(cells.get(i) || { index: i, subject: '', note: '' });
      map.set(day, periods);
    }
    return Array.from({ length: TIMETABLE_DAYS }, (_, i) => {
      const day = i + 1;
      return { day, periods: map.has(day) ? map.get(day) : defaultPeriodsFor(day) };
    });
  }

  async function putTimetable(req, res) {
    const session = readSession(req);
    const admin = adminOrContent(req);
    if (!session && !admin) return reply(res, 401, { error: '请先登录' });
    if (!admin) return reply(res, 403, { error: '只有管理员可以修改课表' });
    const body = await readBody(req, 32_000);
    const days = normalizeSubmittedDays(body.days);
    const now = Date.now();
    const updatedBy = (session && session.name) || adminDisplayName(req) || '管理员';
    db.prepare('INSERT OR REPLACE INTO class_timetable (id, data, updated_at, updated_by) VALUES (1, ?, ?, ?)').run(
      JSON.stringify({ days }),
      now,
      updatedBy,
    );
    broadcast('class:timetable', { action: 'saved' });
    return reply(res, 200, { ok: true, days, updatedAt: isoOf(now), updatedBy });
  }

  function timetableToday(req, res) {
    const tt = loadTimetable();
    const today = beijingToday();
    const dayData = tt.days.find((d) => d.day === today.day);
    const periods = (dayData ? dayData.periods : [])
      .filter((p) => p && String(p.subject || '').trim())
      .map((p) => ({ ...p }));
    return reply(res, 200, {
      ok: true,
      day: today.day,
      weekday: today.weekday,
      date: today.date,
      isWeekend: today.day >= 6,
      periods,
      updatedAt: tt.updatedAt,
      updatedBy: tt.updatedBy,
    });
  }

  // ============================================================
  // 三、匿名建议箱
  // ============================================================

  function suggestionView(row) {
    return {
      id: Number(row.id),
      content: row.content,
      category: row.category,
      status: row.status,
      reply: row.reply || '',
      repliedAt: row.replied_at == null ? null : isoOf(row.replied_at),
      createdAt: isoOf(row.created_at),
    };
  }

  function parseSuggestionId(rawId) {
    const text = String(rawId ?? '').trim();
    if (!/^\d+$/.test(text)) throw new HttpError(404, '这条建议不存在');
    return Number(text);
  }

  /** 建议箱的管理员校验：不是管理员时，未登录 401、已登录但不是管理员 403 */
  function requireSuggestionAdmin(req) {
    if (adminOrContent(req)) return;
    const session = readSession(req);
    if (!session) throw new HttpError(401, '请先登录');
    throw new HttpError(403, '只有管理员可以处理建议');
  }

  function listSuggestions(req, res, url) {
    const session = readSession(req);
    const admin = adminOrContent(req);
    if (!admin && !session) return reply(res, 401, { error: '请先登录' });

    const filterRaw = String(url.searchParams.get('status') || '').trim().toLowerCase();
    if (filterRaw && !SUGGESTION_STATUSES.includes(filterRaw)) return reply(res, 400, { error: '状态不正确' });

    let rows;
    if (admin) {
      rows = filterRaw
        ? db
            .prepare('SELECT * FROM class_suggestions WHERE status = ? ORDER BY created_at DESC, id DESC LIMIT ?')
            .all(filterRaw, SUGGESTION_LIST_MAX)
        : db.prepare('SELECT * FROM class_suggestions ORDER BY created_at DESC, id DESC LIMIT ?').all(SUGGESTION_LIST_MAX);
    } else if (filterRaw && !SUGGESTION_PUBLIC_STATUSES.includes(filterRaw)) {
      // 普通学生不能通过 ?status= 看到 new / hidden
      rows = [];
    } else if (filterRaw) {
      rows = db
        .prepare("SELECT * FROM class_suggestions WHERE status = ? AND status IN ('planned', 'done') ORDER BY created_at DESC, id DESC LIMIT ?")
        .all(filterRaw, SUGGESTION_LIST_MAX);
    } else {
      rows = db
        .prepare("SELECT * FROM class_suggestions WHERE status IN ('planned', 'done') ORDER BY created_at DESC, id DESC LIMIT ?")
        .all(SUGGESTION_LIST_MAX);
    }

    const suggestions = rows.map(suggestionView);

    let counts;
    if (admin) {
      counts = { new: 0, planned: 0, done: 0, hidden: 0, total: 0 };
      for (const row of db.prepare('SELECT status, COUNT(*) AS c FROM class_suggestions GROUP BY status').all()) {
        const n = Number(row.c) || 0;
        if (row.status in counts) counts[row.status] = n;
        else counts[row.status] = n;
        counts.total += n;
      }
    } else {
      counts = { planned: 0, done: 0, total: suggestions.length };
      for (const item of suggestions) {
        if (item.status in counts) counts[item.status] += 1;
      }
    }

    return reply(res, 200, { ok: true, admin, suggestions, counts, total: suggestions.length });
  }

  async function createSuggestion(req, res) {
    const session = readSession(req);
    if (!session) return reply(res, 401, { error: '请先登录' });
    const body = await readBody(req, 8000);

    const content = cleanBlock(body.content);
    const len = charLen(content);
    if (len < SUGGESTION_CONTENT_MIN) return reply(res, 400, { error: `建议内容至少写 ${SUGGESTION_CONTENT_MIN} 个字` });
    if (len > SUGGESTION_CONTENT_MAX) return reply(res, 400, { error: `建议内容最多 ${SUGGESTION_CONTENT_MAX} 个字` });

    let category = 'other';
    if (body.category !== undefined && body.category !== null && String(body.category).trim() !== '') {
      const raw = String(body.category).trim().toLowerCase();
      if (!SUGGESTION_CATEGORIES.includes(raw)) return reply(res, 400, { error: '类别不正确' });
      category = raw;
    }

    const now = Date.now();
    const log = pruneLog(suggestionLog, session.key, now, SUGGESTION_RATE_WINDOW_MS);
    if (log.length >= SUGGESTION_RATE_MAX) {
      return reply(res, 429, { error: '提交得太频繁了，过一会儿再试' });
    }

    // 严格匿名：这里只写入内容、类别、状态、时间和一个「每次提交都重新随机」的 anonKey。
    // 不写提交者姓名、nameKey，也不写任何由账号派生的值；anonKey 是 randomBytes，和账号无关，接口也永不返回。
    const anonKey = randomBytes(16).toString('hex');
    const info = db
      .prepare('INSERT INTO class_suggestions (content, category, status, reply, replied_at, created_at, anon_key) VALUES (?, ?, ?, ?, NULL, ?, ?)')
      .run(content, category, 'new', '', now, anonKey);
    log.push(now);
    suggestionLog.set(session.key, log);

    broadcast('class:suggestions', { action: 'created' });
    return reply(res, 200, { ok: true, id: Number(info.lastInsertRowid), status: 'new', createdAt: isoOf(now) });
  }

  async function replySuggestion(req, res, rawId) {
    requireSuggestionAdmin(req);
    const id = parseSuggestionId(rawId);
    const body = await readBody(req, 8000);
    const row = db.prepare('SELECT * FROM class_suggestions WHERE id = ?').get(id);
    if (!row) return reply(res, 404, { error: '这条建议不存在' });

    let status = row.status;
    if (body.status !== undefined && body.status !== null && String(body.status).trim() !== '') {
      const next = String(body.status).trim().toLowerCase();
      if (!SUGGESTION_STATUSES.includes(next)) return reply(res, 400, { error: '状态只能是 new、planned、done、hidden' });
      status = next;
    }

    let text = row.reply || '';
    if (body.reply !== undefined) {
      text = cleanBlock(body.reply);
      if (charLen(text) > SUGGESTION_REPLY_MAX) return reply(res, 400, { error: `回复最多 ${SUGGESTION_REPLY_MAX} 个字` });
    }

    const now = Date.now();
    let repliedAt = row.replied_at == null ? null : Number(row.replied_at);
    if (status !== row.status || text !== (row.reply || '')) {
      repliedAt = text ? now : (status === 'new' ? null : now);
    }

    db.prepare('UPDATE class_suggestions SET status = ?, reply = ?, replied_at = ? WHERE id = ?').run(status, text, repliedAt, id);
    broadcast('class:suggestions', { action: 'updated', id });
    const fresh = db.prepare('SELECT * FROM class_suggestions WHERE id = ?').get(id);
    return reply(res, 200, { ok: true, suggestion: suggestionView(fresh) });
  }

  async function deleteSuggestion(req, res, rawId) {
    requireSuggestionAdmin(req);
    const id = parseSuggestionId(rawId);
    const info = db.prepare('DELETE FROM class_suggestions WHERE id = ?').run(id);
    if (!Number(info.changes)) return reply(res, 404, { error: '这条建议不存在' });
    broadcast('class:suggestions', { action: 'deleted', id });
    return reply(res, 200, { ok: true, id, deleted: true });
  }

  // ============================================================
  // 页面用的小接口：告诉前端「现在是不是管理员 / 我是谁」
  // （管理员可能只输过管理员密码、没有学生 session，所以不能只看 /api/auth/me）
  // ============================================================

  function adminHint(req) {
    const session = readSession(req);
    return {
      ok: true,
      admin: adminLoggedIn(req),
      canContent: adminHas(req, 'content'),
      canManage: adminOrContent(req),
      adminName: adminDisplayName(req) || null,
      me: session ? { name: session.name } : null,
    };
  }

  // ============================================================
  // 路由
  // ============================================================

  function notFound(res) {
    return reply(res, 404, { error: '接口不存在' });
  }

  function methodNotAllowed(res) {
    return reply(res, 405, { error: '请求方式不对' });
  }

  async function handleChains(req, res, method, parts) {
    if (parts.length === 0) {
      if (method === 'GET') return listChains(req, res);
      if (method === 'POST') return createChain(req, res);
      return methodNotAllowed(res);
    }
    const id = parts[0];
    if (parts.length === 1) {
      if (method === 'GET') return getChain(req, res, id);
      if (method === 'DELETE') return deleteChain(req, res, id);
      return methodNotAllowed(res);
    }
    if (parts.length === 2 && method === 'POST') {
      if (parts[1] === 'join') return joinChain(req, res, id);
      if (parts[1] === 'leave') return leaveChain(req, res, id);
      if (parts[1] === 'close') return closeChain(req, res, id);
    }
    return notFound(res);
  }

  async function handleTimetable(req, res, method, parts) {
    if (parts.length === 0) {
      if (method === 'GET') return getTimetable(req, res);
      if (method === 'PUT' || method === 'POST') return putTimetable(req, res);
      return methodNotAllowed(res);
    }
    if (parts.length === 1 && parts[0] === 'today' && method === 'GET') return timetableToday(req, res);
    return notFound(res);
  }

  async function handleSuggestions(req, res, method, parts, url) {
    if (parts.length === 0) {
      if (method === 'GET') return listSuggestions(req, res, url);
      if (method === 'POST') return createSuggestion(req, res);
      return methodNotAllowed(res);
    }
    if (parts.length === 1 && method === 'DELETE') return deleteSuggestion(req, res, parts[0]);
    if (parts.length === 2 && parts[1] === 'reply' && method === 'POST') return replySuggestion(req, res, parts[0]);
    return notFound(res);
  }

  async function route(req, res, url) {
    const method = String(req.method || 'GET').toUpperCase();
    const pathname = String(url && url.pathname ? url.pathname : '');
    if (!pathname.startsWith(API_PREFIX)) return notFound(res);

    let sub = pathname.slice(API_PREFIX.length);
    while (sub.length > 1 && sub.endsWith('/')) sub = sub.slice(0, -1);
    const parts = sub
      .split('/')
      .filter(Boolean)
      .map((part) => {
        try {
          return decodeURIComponent(part);
        } catch {
          return part;
        }
      });

    const head = parts[0] || '';
    const rest = parts.slice(1);
    if (head === 'chains') return handleChains(req, res, method, rest);
    if (head === 'timetable') return handleTimetable(req, res, method, rest);
    if (head === 'suggestions') return handleSuggestions(req, res, method, rest, url);
    if (head === 'admin-hint' && rest.length === 0) {
      if (method !== 'GET') return methodNotAllowed(res);
      return reply(res, 200, adminHint(req));
    }
    return notFound(res);
  }

  async function handleRequest(req, res, url) {
    try {
      await route(req, res, url);
    } catch (err) {
      if (res && res.writableEnded) return;
      if (err instanceof HttpError) {
        reply(res, err.status, { error: err.message });
        return;
      }
      if (err && typeof err.status === 'number' && err.status >= 400 && err.status < 500) {
        reply(res, err.status, { error: String(err.message || '请求不正确') });
        return;
      }
      console.error('[class-service] 处理请求出错：', err);
      reply(res, 500, { error: '服务器开小差了，请稍后再试' });
    }
  }

  return { handleRequest };
}
