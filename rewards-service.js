// 53 公司 · 五三币奖励中心（每日任务领取 + 兑换商店 + 五三币流水）
//
// 设计约定：
// - 本模块只通过 ctx 回调读写钱包（ctx.ensureWallet / ctx.persistWallet / ctx.notifyVipChanged），
//   不直接写 vip_wallets，不创建用户，也不改 VIP 等级。
// - 所有奖励金额、任务目标、商品价格都写死在本文件里，服务端重新校验，前端传什么都不信。
// - 自己的数据表统一前缀 reward_，与主库共用同一个 DatabaseSync 连接。
//
// 用法（主智能体接线）：
//   import { createRewardsService } from './rewards-service.js';
//   const rewards = createRewardsService({ db, ensureWallet: ensureVipWallet, persistWallet: persistVipWallet, ... });
//   if (pathname.startsWith('/api/rewards/')) { await rewards.handleRequest(req, res, url); return; }
//   其他活动送币：rewards.award(nameKey, 20, '活动奖励', 'event:xxx');

import { randomBytes, randomUUID } from 'node:crypto';

export const REWARDS_DAY_MS = 24 * 60 * 60 * 1000;
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const MAX_GRANT_AMOUNT = 100000;
const MAX_AWARD_AMOUNT = 1000000;
const LEDGER_MAX_LIMIT = 200;
const LEDGER_DEFAULT_LIMIT = 50;
const SUMMARY_LEDGER_LIMIT = 20;
const EQUIP_SLOTS = Object.freeze(['badge', 'theme', 'cosmetic']);

// ---------- 每日任务（规则公开） ----------
// progress 由服务端按当天（北京时间）真实记录计算；reward 为完成任务后可领的五三币。
export const REWARD_TASKS = Object.freeze([
  Object.freeze({
    task: 'checkin',
    title: '每日签到',
    desc: '每天来奖励中心点一下，10 五三币直接到手。',
    reward: 10,
    target: 1,
    href: '',
  }),
  Object.freeze({
    task: 'todo3',
    title: '完成 3 件待办',
    desc: '在「五三待办」里今天做完 3 件待办（以勾选完成的时间为准）。',
    reward: 15,
    target: 3,
    href: '/todo',
  }),
  Object.freeze({
    task: 'chat5',
    title: '发 5 条公开聊天消息',
    desc: '今天在聊天室公开发 5 条消息（私聊不算）。',
    reward: 10,
    target: 5,
    href: '/',
  }),
  Object.freeze({
    task: 'ai1',
    title: '今天用过小 AI',
    desc: '今天和小 AI 聊过一次天就算完成。',
    reward: 10,
    target: 1,
    href: '/ai',
  }),
  Object.freeze({
    task: 'vote1',
    title: '今天参与过投票',
    desc: '今天在班级投票里投过一票就算完成。',
    reward: 10,
    target: 1,
    href: '/poll',
  }),
]);

// ---------- 兑换商店（价格公开，服务端为准） ----------
// kind: permanent = 永久拥有；consumable = 消耗券（每次购买都会生成新的兑换码）
// type: badge 徽章 / theme 聊天主题 / cosmetic 昵称装扮 / coupon 兑换券
export const REWARD_ITEMS = Object.freeze([
  Object.freeze({
    id: 'badge_star',
    name: '小星星',
    desc: '戴在名字旁边的一颗金色小星星，闪闪发光。',
    price: 150,
    type: 'badge',
    kind: 'permanent',
    slot: 'badge',
    emoji: '⭐',
  }),
  Object.freeze({
    id: 'badge_rocket',
    name: '火箭',
    desc: '一枚冲上云霄的火箭徽章，适合想飞得更高的你。',
    price: 300,
    type: 'badge',
    kind: 'permanent',
    slot: 'badge',
    emoji: '🚀',
  }),
  Object.freeze({
    id: 'badge_crown',
    name: '小皇冠',
    desc: '全班最亮的小皇冠，戴上就是今天的主角。',
    price: 600,
    type: 'badge',
    kind: 'permanent',
    slot: 'badge',
    emoji: '👑',
  }),
  Object.freeze({
    id: 'theme_paper',
    name: '暖纸',
    desc: '把聊天室换成暖暖的纸张颜色，看着就很舒服。',
    price: 200,
    type: 'theme',
    kind: 'permanent',
    slot: 'theme',
    emoji: '📜',
  }),
  Object.freeze({
    id: 'theme_forest',
    name: '森林',
    desc: '清爽的森林绿聊天室主题，上课偷看也不刺眼。',
    price: 200,
    type: 'theme',
    kind: 'permanent',
    slot: 'theme',
    emoji: '🌲',
  }),
  Object.freeze({
    id: 'pin_card',
    name: '全班置顶卡',
    desc: '买到一张 7 天兑换券：把兑换码交给管理员，就能在聊天室公告顶栏展示一句话。',
    price: 80,
    type: 'coupon',
    kind: 'consumable',
    slot: '',
    emoji: '📌',
    durationDays: 7,
  }),
  Object.freeze({
    id: 'rename_color',
    name: '昵称彩色',
    desc: '让聊天室里的昵称带上渐变色，一眼就被认出来。',
    price: 120,
    type: 'cosmetic',
    kind: 'permanent',
    slot: 'cosmetic',
    emoji: '🌈',
  }),
]);

export const REWARD_RULES = Object.freeze([
  '每天按北京时间 0 点重置，每个任务每天只能领一次。',
  '任务进度由服务器核对真实记录：待办要真的做完、消息要真的发出，不达标领不了。',
  '全部任务都做完，一天最多能领 55 五三币。',
  '五三币来自签到、每日任务、管理员发放或活动奖励；兑换后立即扣除，不可退款。',
  '充值（兑换）记录、领取记录和余额变动都会写进五三币流水，规则对所有人一样。',
]);

const TASK_MAP = new Map(REWARD_TASKS.map((task) => [task.task, task]));
const ITEM_MAP = new Map(REWARD_ITEMS.map((item) => [item.id, item]));
const CONSUMABLE_ITEM_IDS = REWARD_ITEMS.filter((item) => item.kind === 'consumable').map((item) => item.id);
const PERMANENT_ITEM_IDS = new Set(REWARD_ITEMS.filter((item) => item.kind === 'permanent').map((item) => item.id));

class RewardError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.name = 'RewardError';
    this.status = status;
    this.extra = extra || null;
  }
}

function toInt(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

function textLength(value) {
  return [...String(value ?? '')].length;
}

function sliceText(value, max) {
  const chars = [...String(value ?? '')];
  return chars.length > max ? chars.slice(0, max).join('') : chars.join('');
}

function parseIntegerField(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null;
  if (typeof value === 'string' && /^[+-]?\d{1,12}$/.test(value.trim())) {
    const n = Number(value.trim());
    return Number.isSafeInteger(n) ? n : null;
  }
  return null;
}

function isUniqueError(error) {
  const message = String(error && error.message ? error.message : '');
  return /UNIQUE constraint failed|PRIMARY KEY|constraint failed/i.test(message);
}

function parseMeta(text) {
  try {
    const value = JSON.parse(String(text ?? '{}'));
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

function sendJson(res, status, data) {
  if (res.headersSent) {
    try {
      res.end();
    } catch {
      // ignore
    }
    return;
  }
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(data));
}

function readJsonBodyLocal(req, limit = 4096) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('请求内容太大了'), { status: 413 }));
        try {
          req.destroy();
        } catch {
          // ignore
        }
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error('请求格式不正确'), { status: 400 }));
      }
    });
    req.on('error', (error) => reject(Object.assign(error, { status: 400 })));
  });
}

export function createRewardsService(ctx) {
  if (!ctx || !ctx.db || typeof ctx.db.prepare !== 'function' || typeof ctx.db.exec !== 'function') {
    throw new Error('createRewardsService 需要传入 ctx.db（DatabaseSync）');
  }
  const db = ctx.db;

  // ---------- 自建数据表（与主库共用连接） ----------
  db.exec(`
    CREATE TABLE IF NOT EXISTS reward_claims (
      owner_key TEXT NOT NULL,
      day TEXT NOT NULL,
      task TEXT NOT NULL,
      amount INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (owner_key, day, task)
    );
    CREATE TABLE IF NOT EXISTS reward_purchases (
      id TEXT PRIMARY KEY,
      owner_key TEXT NOT NULL,
      item_id TEXT NOT NULL,
      price INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'owned',
      meta TEXT NOT NULL DEFAULT '{}'
    );
    CREATE INDEX IF NOT EXISTS idx_reward_purchases_owner ON reward_purchases(owner_key, created_at);
    CREATE INDEX IF NOT EXISTS idx_reward_purchases_created ON reward_purchases(created_at);
    CREATE TABLE IF NOT EXISTS reward_ledger (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_key TEXT NOT NULL,
      delta INTEGER NOT NULL,
      reason TEXT NOT NULL,
      ref TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_reward_ledger_owner ON reward_ledger(owner_key, created_at);
    CREATE TABLE IF NOT EXISTS reward_inventory (
      owner_key TEXT NOT NULL,
      item_id TEXT NOT NULL,
      acquired_at INTEGER NOT NULL,
      PRIMARY KEY (owner_key, item_id)
    );
    CREATE TABLE IF NOT EXISTS reward_equipped (
      owner_key TEXT NOT NULL,
      slot TEXT NOT NULL,
      item_id TEXT NOT NULL,
      equipped_at INTEGER NOT NULL,
      PRIMARY KEY (owner_key, slot)
    );
  `);

  // ---------- ctx 小工具 ----------
  function nowMs() {
    try {
      if (typeof ctx.now === 'function') {
        const value = Number(ctx.now());
        if (Number.isFinite(value)) return Math.trunc(value);
      }
    } catch {
      // 回退到系统时间
    }
    return Date.now();
  }

  function normalizeKey(value) {
    try {
      if (typeof ctx.normalizeNameKey === 'function') return String(ctx.normalizeNameKey(value) ?? '');
    } catch {
      // 回退
    }
    return String(value ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .normalize('NFKC')
      .toLowerCase();
  }

  function usersMap() {
    try {
      if (typeof ctx.getUsers === 'function') {
        const users = ctx.getUsers();
        if (users && typeof users === 'object') return users;
      }
    } catch {
      // 回退为空名单
    }
    return {};
  }

  function displayNameOf(key) {
    const users = usersMap();
    const user = users[key];
    return user && user.name ? String(user.name) : '';
  }

  function getWallet(key) {
    if (typeof ctx.ensureWallet !== 'function') throw new RewardError(500, '钱包服务暂时不可用');
    const wallet = ctx.ensureWallet(key);
    if (!wallet || typeof wallet !== 'object') throw new RewardError(500, '钱包服务暂时不可用');
    return wallet;
  }

  function walletCoins(wallet) {
    return Math.max(0, toInt(wallet && wallet.coins));
  }

  function tierNameFor(tier) {
    const value = String(tier || '');
    if (!value) return '';
    try {
      const info = ctx.vipTiers && ctx.vipTiers[value];
      if (info && info.name) return String(info.name);
    } catch {
      // ignore
    }
    return value;
  }

  // 钱包变动后的统一收尾：持久化 → 广播余额 → （可选）给在线用户推一条事件
  function afterWalletChange(key, coins) {
    try {
      if (typeof ctx.persistWallet === 'function') ctx.persistWallet(key);
    } catch (error) {
      console.warn('⚠️ 奖励中心：保存钱包失败', error && error.message ? error.message : error);
    }
    try {
      if (typeof ctx.notifyVipChanged === 'function') {
        const result = ctx.notifyVipChanged(key);
        if (result && typeof result.catch === 'function') result.catch(() => {});
      }
    } catch {
      // ignore
    }
    try {
      if (typeof ctx.sendEventToUser === 'function') {
        const name = displayNameOf(key);
        if (name) {
          const result = ctx.sendEventToUser(name, 'rewards:changed', { coins: Math.max(0, toInt(coins)) });
          if (result && typeof result.catch === 'function') result.catch(() => {});
        }
      }
    } catch {
      // ignore
    }
  }

  // ---------- 北京时间「今天」 ----------
  function dayKeyFor(now) {
    if (typeof ctx.vipDayKey === 'function') {
      try {
        const value = String(ctx.vipDayKey(now) ?? '');
        if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
      } catch {
        // 回退
      }
    }
    return new Date(now + BEIJING_OFFSET_MS).toISOString().slice(0, 10);
  }

  function dayRange(now) {
    const day = dayKeyFor(now);
    const utcMidnight = Date.parse(`${day}T00:00:00.000Z`);
    let start = Number.isFinite(utcMidnight) ? utcMidnight - BEIJING_OFFSET_MS : NaN;
    if (!Number.isFinite(start)) {
      start = Math.floor((now + BEIJING_OFFSET_MS) / REWARDS_DAY_MS) * REWARDS_DAY_MS - BEIJING_OFFSET_MS;
    }
    return { day, start, end: start + REWARDS_DAY_MS };
  }

  // ---------- 小查询（表缺失时安全降级） ----------
  function safeCount(sql, params) {
    try {
      const row = db.prepare(sql).get(...params);
      if (!row) return 0;
      const value = row.c !== undefined ? row.c : row.count !== undefined ? row.count : Object.values(row)[0];
      return Math.max(0, toInt(value));
    } catch {
      return null;
    }
  }

  function voteTaskAvailable() {
    try {
      const columns = db.prepare('PRAGMA table_info(poll_votes)').all();
      if (!columns || columns.length === 0) return false;
      const names = new Set(columns.map((column) => String(column.name)));
      if (!names.has('name_key') || !names.has('created_at')) return false;
      const polls = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'polls'").get();
      return Boolean(polls);
    } catch {
      return false;
    }
  }

  // 每个任务当天的进度：{ available, progress }
  function taskProgress(task, key, range) {
    const target = task.target;
    switch (task.task) {
      case 'checkin':
        return { available: true, progress: 1 };
      case 'todo3': {
        const count = safeCount(
          'SELECT COUNT(*) AS c FROM todo_tasks WHERE name_key = ? AND completed = 1 AND completed_at >= ?',
          [key, range.start],
        );
        if (count === null) return { available: false, progress: 0 };
        return { available: true, progress: Math.min(count, target) };
      }
      case 'chat5': {
        const name = displayNameOf(key);
        if (!name) return { available: true, progress: 0 };
        const count = safeCount('SELECT COUNT(*) AS c FROM messages WHERE name = ? AND time >= ? AND time < ?', [
          name,
          range.start,
          range.end,
        ]);
        if (count === null) return { available: false, progress: 0 };
        return { available: true, progress: Math.min(count, target) };
      }
      case 'ai1': {
        // 老库可能没有 ai_conversations 表：当作未完成，不报错
        const count = safeCount(
          'SELECT COUNT(*) AS c FROM ai_conversations WHERE owner_key = ? AND updated_at >= ?',
          [`user:${key}`, range.start],
        );
        return { available: true, progress: count === null ? 0 : Math.min(count, target) };
      }
      case 'vote1': {
        if (!voteTaskAvailable()) return { available: false, progress: 0 };
        const count = safeCount(
          'SELECT COUNT(*) AS c FROM poll_votes WHERE name_key = ? AND created_at >= ? AND created_at < ?',
          [key, range.start, range.end],
        );
        if (count === null) return { available: false, progress: 0 };
        return { available: true, progress: Math.min(count, target) };
      }
      default:
        return { available: false, progress: 0 };
    }
  }

  function readTodayClaims(key, day) {
    try {
      return db
        .prepare('SELECT task, amount, created_at FROM reward_claims WHERE owner_key = ? AND day = ?')
        .all(key, day)
        .map((row) => ({ task: String(row.task), amount: toInt(row.amount), createdAt: toInt(row.created_at) }));
    } catch {
      return [];
    }
  }

  function buildTasks(key, range, claims) {
    const claimedMap = new Map(claims.map((row) => [row.task, toInt(row.amount)]));
    return REWARD_TASKS.map((task) => {
      const progressInfo = taskProgress(task, key, range);
      const claimed = claimedMap.has(task.task);
      return {
        task: task.task,
        title: task.title,
        desc: task.desc,
        reward: task.reward,
        progress: progressInfo.available ? progressInfo.progress : 0,
        target: task.target,
        claimed,
        claimable: progressInfo.available && !claimed && progressInfo.progress >= task.target,
        available: progressInfo.available,
        href: task.href || '',
      };
    });
  }

  // ---------- 背包 / 佩戴 / 兑换券 ----------
  function readInventory(key) {
    try {
      return db
        .prepare('SELECT item_id, acquired_at FROM reward_inventory WHERE owner_key = ? ORDER BY acquired_at ASC, item_id ASC')
        .all(key)
        .map((row) => ({ itemId: String(row.item_id), acquiredAt: toInt(row.acquired_at) }));
    } catch {
      return [];
    }
  }

  function readEquipped(key, ownedSet) {
    const equipped = { badge: '', theme: '', cosmetic: '' };
    try {
      const rows = db.prepare('SELECT slot, item_id FROM reward_equipped WHERE owner_key = ?').all(key);
      for (const row of rows) {
        const slot = String(row.slot);
        const itemId = String(row.item_id);
        if (!(slot in equipped)) continue;
        const item = ITEM_MAP.get(itemId);
        if (!item || item.slot !== slot || !ownedSet.has(itemId)) continue;
        equipped[slot] = itemId;
      }
    } catch {
      // 表缺失时视为没有佩戴
    }
    return equipped;
  }

  function readCoupons(key, now) {
    if (CONSUMABLE_ITEM_IDS.length === 0) return [];
    try {
      const placeholders = CONSUMABLE_ITEM_IDS.map(() => '?').join(',');
      const rows = db
        .prepare(
          `SELECT id, item_id, price, created_at, status, meta FROM reward_purchases
           WHERE owner_key = ? AND item_id IN (${placeholders})
           ORDER BY created_at DESC, rowid DESC LIMIT 20`,
        )
        .all(key, ...CONSUMABLE_ITEM_IDS);
      return rows.map((row) => {
        const meta = parseMeta(row.meta);
        const item = ITEM_MAP.get(String(row.item_id));
        const expiresAt = toInt(meta.expiresAt) || toInt(row.created_at) + (item && item.durationDays ? item.durationDays : 7) * REWARDS_DAY_MS;
        const status = String(row.status || 'active');
        return {
          id: String(row.id),
          itemId: String(row.item_id),
          itemName: item ? item.name : String(row.item_id),
          emoji: item ? item.emoji : '🎟️',
          price: toInt(row.price),
          code: String(meta.code || ''),
          durationDays: toInt(meta.durationDays) || (item && item.durationDays ? item.durationDays : 7),
          createdAt: toInt(row.created_at),
          expiresAt,
          status,
          used: status === 'used',
          expired: status !== 'used' && expiresAt <= now,
        };
      });
    } catch {
      return [];
    }
  }

  // ---------- 流水 ----------
  function readLedger(key, limit, offset = 0) {
    try {
      return db
        .prepare(
          `SELECT id, delta, reason, ref, created_at FROM reward_ledger
           WHERE owner_key = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
        )
        .all(key, limit, offset)
        .map((row) => ({
          id: toInt(row.id),
          delta: toInt(row.delta),
          reason: String(row.reason || ''),
          ref: String(row.ref || ''),
          createdAt: toInt(row.created_at),
        }));
    } catch {
      return [];
    }
  }

  function ledgerTotal(key) {
    const count = safeCount('SELECT COUNT(*) AS c FROM reward_ledger WHERE owner_key = ?', [key]);
    return count === null ? 0 : count;
  }

  // ---------- 汇总（GET /api/rewards/summary 的主体） ----------
  function buildSummary(key, now = nowMs()) {
    const range = dayRange(now);
    const wallet = getWallet(key);
    const coins = walletCoins(wallet);
    const tier = String(wallet.tier || '');
    const claims = readTodayClaims(key, range.day);
    const tasks = buildTasks(key, range, claims);
    const dailyEarned = claims.reduce((sum, row) => sum + Math.max(0, toInt(row.amount)), 0);
    const dailyCap = tasks.reduce((sum, task) => sum + (task.available ? task.reward : 0), 0);

    const inventory = readInventory(key);
    const ownedSet = new Set(inventory.map((row) => row.itemId).filter((id) => PERMANENT_ITEM_IDS.has(id)));
    const equipped = readEquipped(key, ownedSet);
    const items = REWARD_ITEMS.map((item) => {
      const owned = item.kind === 'permanent' && ownedSet.has(item.id);
      const isEquipped = Boolean(item.slot) && equipped[item.slot] === item.id;
      return {
        id: item.id,
        name: item.name,
        desc: item.desc,
        price: item.price,
        type: item.type,
        kind: item.kind,
        slot: item.slot || '',
        emoji: item.emoji,
        badge: item.kind === 'consumable' ? `${item.durationDays || 7} 天券` : '永久',
        owned,
        equipped: isEquipped,
        canAfford: coins >= item.price,
        shortfall: Math.max(0, item.price - coins),
      };
    });

    return {
      ok: true,
      day: range.day,
      resetAt: range.end,
      serverNow: now,
      coins,
      tier,
      tierName: tierNameFor(tier),
      tasks,
      items,
      owned: [...ownedSet],
      inventory: inventory.filter((row) => ownedSet.has(row.itemId)),
      equipped,
      coupons: readCoupons(key, now),
      dailyEarned,
      dailyCap,
      taskTotal: dailyCap,
      ledger: readLedger(key, SUMMARY_LEDGER_LIMIT, 0),
      rules: REWARD_RULES,
    };
  }

  // ---------- 领取每日任务 ----------
  function claimTask(key, task, now) {
    const range = dayRange(now);
    const wallet = getWallet(key);
    const prevCoins = walletCoins(wallet);
    let gain = 0;

    db.exec('BEGIN IMMEDIATE');
    try {
      const existing = db
        .prepare('SELECT 1 AS x FROM reward_claims WHERE owner_key = ? AND day = ? AND task = ?')
        .get(key, range.day, task.task);
      if (existing) throw new RewardError(409, '今天已经领过啦');

      const progressInfo = taskProgress(task, key, range);
      if (!progressInfo.available) throw new RewardError(400, '这个任务今天暂时不能领');
      if (progressInfo.progress < task.target) {
        throw new RewardError(400, `还没完成哦，${task.title}还差 ${task.target - progressInfo.progress} 步`, {
          progress: progressInfo.progress,
          target: task.target,
        });
      }

      const inserted = db
        .prepare('INSERT INTO reward_claims (owner_key, day, task, amount, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(key, range.day, task.task, task.reward, now);
      if (!inserted || Number(inserted.changes) !== 1) throw new RewardError(409, '今天已经领过啦');

      db.prepare('INSERT INTO reward_ledger (owner_key, delta, reason, ref, created_at) VALUES (?, ?, ?, ?, ?)').run(
        key,
        task.reward,
        `每日任务：${task.title}`,
        `claim:${range.day}:${task.task}`,
        now,
      );

      wallet.coins = prevCoins + task.reward;
      db.exec('COMMIT');
      gain = task.reward;
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      wallet.coins = prevCoins;
      if (!(error instanceof RewardError) && isUniqueError(error)) throw new RewardError(409, '今天已经领过啦');
      throw error;
    }

    afterWalletChange(key, wallet.coins);
    return { gain };
  }

  // ---------- 兑换商品 ----------
  function makeCouponCode() {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = `PIN-${randomBytes(3).toString('hex').toUpperCase()}`;
      try {
        const exists = db.prepare('SELECT 1 AS x FROM reward_purchases WHERE meta LIKE ? LIMIT 1').get(`%${code}%`);
        if (!exists) return code;
      } catch {
        return code;
      }
    }
    return `PIN-${Date.now().toString(36).toUpperCase()}`;
  }

  function buyItem(key, item, now) {
    const wallet = getWallet(key);
    const prevCoins = walletCoins(wallet);
    const permanent = item.kind === 'permanent';
    const purchaseId = `rp_${randomUUID()}`;
    let coupon = null;

    db.exec('BEGIN IMMEDIATE');
    try {
      // 先看是不是已经拥有（已拥有优先返回 409，而不是「币不够」）
      if (permanent) {
        const existing = db.prepare('SELECT 1 AS x FROM reward_inventory WHERE owner_key = ? AND item_id = ?').get(key, item.id);
        if (existing) throw new RewardError(409, '你已经拥有它啦');
      }

      if (prevCoins < item.price) {
        throw new RewardError(400, `五三币不够，还差 ${item.price - prevCoins} 枚`, {
          shortfall: item.price - prevCoins,
          coins: prevCoins,
          price: item.price,
        });
      }

      let status = 'owned';
      let meta = {};
      if (!permanent) {
        const durationDays = toInt(item.durationDays) || 7;
        const expiresAt = now + durationDays * REWARDS_DAY_MS;
        const code = makeCouponCode();
        meta = { code, durationDays, expiresAt, note: '把兑换码交给管理员，在聊天室公告顶栏展示；过期作废。' };
        status = 'active';
        coupon = { code, expiresAt, durationDays };
      }

      db.prepare(
        'INSERT INTO reward_purchases (id, owner_key, item_id, price, created_at, status, meta) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).run(purchaseId, key, item.id, item.price, now, status, JSON.stringify(meta));

      if (permanent) {
        db.prepare('INSERT INTO reward_inventory (owner_key, item_id, acquired_at) VALUES (?, ?, ?)').run(key, item.id, now);
      }

      db.prepare('INSERT INTO reward_ledger (owner_key, delta, reason, ref, created_at) VALUES (?, ?, ?, ?, ?)').run(
        key,
        -item.price,
        `兑换：${item.name}`,
        `buy:${purchaseId}`,
        now,
      );

      wallet.coins = prevCoins - item.price;
      db.exec('COMMIT');
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      wallet.coins = prevCoins;
      if (!(error instanceof RewardError) && isUniqueError(error)) throw new RewardError(409, '你已经拥有它啦');
      throw error;
    }

    afterWalletChange(key, wallet.coins);
    return { purchaseId, coupon };
  }

  // ---------- 发币 / 扣币（内部通用，其他模块可调用） ----------
  function award(nameKey, amount, reason, ref) {
    try {
      const key = normalizeKey(nameKey);
      const users = usersMap();
      if (!key || !users[key]) return { ok: false, error: '找不到这个账号', coins: 0 };

      const value = parseIntegerField(amount);
      if (value === null || value === 0) {
        return { ok: false, error: '五三币数量必须是整数且不能为 0', coins: walletCoins(getWallet(key)) };
      }
      if (Math.abs(value) > MAX_AWARD_AMOUNT) {
        return { ok: false, error: `一次最多发放或扣除 ${MAX_AWARD_AMOUNT} 枚五三币`, coins: walletCoins(getWallet(key)) };
      }

      let text = String(reason ?? '').replace(/\s+/g, ' ').trim() || (value > 0 ? '奖励' : '扣减');
      text = sliceText(text, 80);
      const refText = sliceText(String(ref ?? '').replace(/\s+/g, ' ').trim(), 120);

      const wallet = getWallet(key);
      const prevCoins = walletCoins(wallet);
      if (value < 0 && prevCoins + value < 0) {
        return { ok: false, error: `五三币不够，还差 ${-value - prevCoins} 枚`, coins: prevCoins };
      }

      const now = nowMs();
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('INSERT INTO reward_ledger (owner_key, delta, reason, ref, created_at) VALUES (?, ?, ?, ?, ?)').run(
          key,
          value,
          text,
          refText,
          now,
        );
        wallet.coins = prevCoins + value;
        db.exec('COMMIT');
      } catch (error) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignore
        }
        wallet.coins = prevCoins;
        throw error;
      }

      afterWalletChange(key, wallet.coins);
      return { ok: true, coins: Math.max(0, toInt(wallet.coins)), ownerKey: key, delta: value };
    } catch (error) {
      console.error('⚠️ 奖励中心发币失败：', error && error.message ? error.message : error);
      return { ok: false, error: '发放五三币失败，请稍后再试', coins: 0 };
    }
  }

  // ---------- 管理员：手动发放 / 扣减 ----------
  function findUser(rawName) {
    const raw = String(rawName ?? '').replace(/\s+/g, ' ').trim();
    if (!raw) return null;
    const users = usersMap();
    const key = normalizeKey(raw);
    if (key && users[key]) return { key, name: String(users[key].name || raw) };
    for (const candidate of Object.keys(users)) {
      const user = users[candidate];
      if (normalizeKey(user && user.name ? user.name : candidate) === key) {
        return { key: candidate, name: String((user && user.name) || candidate) };
      }
    }
    return null;
  }

  function adminGrant(body) {
    const target = findUser(body && body.name);
    if (!target) throw new RewardError(404, '找不到这个同学，请检查名字');

    const amount = parseIntegerField(body && body.amount);
    if (amount === null || amount === 0) throw new RewardError(400, '五三币数量要填整数，且不能为 0');
    if (Math.abs(amount) > MAX_GRANT_AMOUNT) throw new RewardError(400, `一次最多发放或扣除 ${MAX_GRANT_AMOUNT} 枚五三币`);

    const rawReason = String((body && body.reason) ?? '').replace(/\s+/g, ' ').trim();
    if (textLength(rawReason) > 60) throw new RewardError(400, '理由最多 60 个字');

    const reason = amount > 0 ? `管理员发放：${rawReason || '额外奖励'}` : `管理员扣减：${rawReason || '调整余额'}`;
    const result = award(target.key, amount, reason, 'admin:grant');
    if (!result.ok) throw new RewardError(400, result.error || '操作失败', { coins: result.coins });

    return { ok: true, ownerKey: target.key, name: target.name, amount, reason, coins: result.coins };
  }

  // ---------- 管理员：运营总览 ----------
  function buildAdminOverview(now = nowMs()) {
    const range = dayRange(now);
    const users = usersMap();
    const nameOf = (key) => {
      const user = users[key];
      return user && user.name ? String(user.name) : String(key || '');
    };

    const claimedToday = safeCount('SELECT COUNT(*) AS c FROM reward_claims WHERE day = ?', [range.day]) || 0;
    const purchasesToday =
      safeCount('SELECT COUNT(*) AS c FROM reward_purchases WHERE created_at >= ? AND created_at < ?', [range.start, range.end]) || 0;

    let coinsInCirculation = 0;
    for (const key of Object.keys(users)) {
      try {
        coinsInCirculation += walletCoins(getWallet(key));
      } catch {
        // ignore
      }
    }

    let topItems = [];
    try {
      topItems = db
        .prepare('SELECT item_id, COUNT(*) AS c, COALESCE(SUM(price), 0) AS total FROM reward_purchases GROUP BY item_id ORDER BY c DESC, item_id ASC LIMIT 5')
        .all()
        .map((row) => {
          const item = ITEM_MAP.get(String(row.item_id));
          return {
            itemId: String(row.item_id),
            name: item ? item.name : String(row.item_id),
            count: toInt(row.c),
            coins: toInt(row.total),
          };
        });
    } catch {
      topItems = [];
    }

    let coinsEarnedToday = 0;
    let coinsSpentToday = 0;
    try {
      const row = db
        .prepare(
          `SELECT COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0) AS plus,
                  COALESCE(SUM(CASE WHEN delta < 0 THEN -delta ELSE 0 END), 0) AS minus
           FROM reward_ledger WHERE created_at >= ? AND created_at < ?`,
        )
        .get(range.start, range.end);
      coinsEarnedToday = toInt(row && row.plus);
      coinsSpentToday = toInt(row && row.minus);
    } catch {
      // ignore
    }

    let recentClaims = [];
    try {
      recentClaims = db
        .prepare('SELECT owner_key, day, task, amount, created_at FROM reward_claims ORDER BY created_at DESC, rowid DESC LIMIT 30')
        .all()
        .map((row) => {
          const task = TASK_MAP.get(String(row.task));
          return {
            ownerKey: String(row.owner_key),
            name: nameOf(String(row.owner_key)),
            day: String(row.day),
            task: String(row.task),
            title: task ? task.title : String(row.task),
            amount: toInt(row.amount),
            createdAt: toInt(row.created_at),
          };
        });
    } catch {
      recentClaims = [];
    }

    let recentPurchases = [];
    try {
      recentPurchases = db
        .prepare('SELECT id, owner_key, item_id, price, created_at, status, meta FROM reward_purchases ORDER BY created_at DESC, rowid DESC LIMIT 30')
        .all()
        .map((row) => {
          const item = ITEM_MAP.get(String(row.item_id));
          const meta = parseMeta(row.meta);
          return {
            id: String(row.id),
            ownerKey: String(row.owner_key),
            name: nameOf(String(row.owner_key)),
            itemId: String(row.item_id),
            itemName: item ? item.name : String(row.item_id),
            price: toInt(row.price),
            createdAt: toInt(row.created_at),
            status: String(row.status || 'owned'),
            code: meta.code ? String(meta.code) : '',
            expiresAt: toInt(meta.expiresAt) || 0,
          };
        });
    } catch {
      recentPurchases = [];
    }

    return {
      ok: true,
      day: range.day,
      resetAt: range.end,
      stats: {
        claimedToday,
        purchasesToday,
        coinsInCirculation,
        topItems,
        coinsEarnedToday,
        coinsSpentToday,
      },
      recentClaims,
      recentPurchases,
      rules: REWARD_RULES,
      taskTotal: REWARD_TASKS.reduce((sum, task) => sum + task.reward, 0),
    };
  }

  // ---------- 请求上下文 ----------
  function currentUser(req) {
    let session = null;
    try {
      if (typeof ctx.getSession === 'function') session = ctx.getSession(req);
    } catch {
      session = null;
    }
    if (!session || !session.name) return null;
    const key = normalizeKey(session.name);
    if (!key) return null;
    const users = usersMap();
    if (!users[key]) return null;
    return { key, name: String(users[key].name || session.name) };
  }

  async function isAdminRequest(req) {
    try {
      if (typeof ctx.isAdmin === 'function') {
        const result = ctx.isAdmin(req);
        if (result && typeof result.then === 'function') {
          if (await result) return true;
        } else if (result) {
          return true;
        }
      }
    } catch {
      // 继续尝试 adminCan
    }
    try {
      if (typeof ctx.adminCan === 'function') {
        const result = ctx.adminCan(req, 'wallet');
        if (result && typeof result.then === 'function') return Boolean(await result);
        return Boolean(result);
      }
    } catch {
      // ignore
    }
    return false;
  }

  async function readBody(req, limit = 4096) {
    if (typeof ctx.readJsonBody === 'function') {
      try {
        const body = await ctx.readJsonBody(req, limit);
        return body && typeof body === 'object' ? body : {};
      } catch (error) {
        throw new RewardError(error && error.status ? error.status : 400, (error && error.message) || '请求格式不正确');
      }
    }
    try {
      const body = await readJsonBodyLocal(req, limit);
      return body && typeof body === 'object' ? body : {};
    } catch (error) {
      throw new RewardError(error && error.status ? error.status : 400, (error && error.message) || '请求格式不正确');
    }
  }

  // ---------- 各接口 ----------
  function handleSummary(req, res) {
    const user = currentUser(req);
    if (!user) return sendJson(res, 401, { error: '请先登录再查看五三奖励' });
    return sendJson(res, 200, buildSummary(user.key));
  }

  function handleTasks(req, res) {
    const user = currentUser(req);
    if (!user) return sendJson(res, 401, { error: '请先登录再查看每日任务' });
    const now = nowMs();
    const range = dayRange(now);
    const claims = readTodayClaims(user.key, range.day);
    const tasks = buildTasks(user.key, range, claims);
    const taskTotal = tasks.reduce((sum, task) => sum + (task.available ? task.reward : 0), 0);
    return sendJson(res, 200, {
      ok: true,
      day: range.day,
      resetAt: range.end,
      tasks,
      taskTotal,
      dailyCap: taskTotal,
      rules: REWARD_RULES,
    });
  }

  async function handleClaim(req, res) {
    const user = currentUser(req);
    if (!user) return sendJson(res, 401, { error: '请先登录再领五三币' });
    const body = await readBody(req, 2048);
    const taskId = String((body && body.task) ?? '').trim();
    if (!taskId) return sendJson(res, 400, { error: '请告诉我要领哪个任务' });
    const task = TASK_MAP.get(taskId);
    if (!task) return sendJson(res, 400, { error: '没有这个任务' });

    const result = claimTask(user.key, task, nowMs());
    return sendJson(res, 200, {
      ok: true,
      gain: result.gain,
      task: task.task,
      summary: buildSummary(user.key),
    });
  }

  async function handleBuy(req, res) {
    const user = currentUser(req);
    if (!user) return sendJson(res, 401, { error: '请先登录再兑换' });
    const body = await readBody(req, 2048);
    const itemId = String((body && body.itemId) ?? '').trim();
    if (!itemId) return sendJson(res, 400, { error: '请告诉我要兑换哪件物品' });
    const item = ITEM_MAP.get(itemId);
    if (!item) return sendJson(res, 400, { error: '没有这件物品' });

    const result = buyItem(user.key, item, nowMs());
    return sendJson(res, 200, {
      ok: true,
      itemId: item.id,
      itemName: item.name,
      price: item.price,
      coupon: result.coupon,
      purchaseId: result.purchaseId,
      summary: buildSummary(user.key),
    });
  }

  async function handleEquip(req, res) {
    const user = currentUser(req);
    if (!user) return sendJson(res, 401, { error: '请先登录再佩戴' });
    const body = await readBody(req, 2048);
    const slot = String((body && body.slot) ?? '').trim();
    const itemId = String((body && body.itemId) ?? '').trim();
    if (!EQUIP_SLOTS.includes(slot)) return sendJson(res, 400, { error: '不能佩戴到这个位置' });

    if (!itemId) {
      db.prepare('DELETE FROM reward_equipped WHERE owner_key = ? AND slot = ?').run(user.key, slot);
      return sendJson(res, 200, { ok: true, slot, itemId: '', summary: buildSummary(user.key) });
    }

    const item = ITEM_MAP.get(itemId);
    if (!item) return sendJson(res, 400, { error: '没有这件物品' });
    if (item.slot !== slot) return sendJson(res, 400, { error: '这件物品不能佩戴在这个位置' });
    const owned = db.prepare('SELECT 1 AS x FROM reward_inventory WHERE owner_key = ? AND item_id = ?').get(user.key, itemId);
    if (!owned) return sendJson(res, 400, { error: '你还没有这件物品' });

    db.prepare(
      `INSERT INTO reward_equipped (owner_key, slot, item_id, equipped_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(owner_key, slot) DO UPDATE SET item_id = excluded.item_id, equipped_at = excluded.equipped_at`,
    ).run(user.key, slot, itemId, nowMs());

    return sendJson(res, 200, { ok: true, slot, itemId, summary: buildSummary(user.key) });
  }

  function handleLedger(req, res, url) {
    const user = currentUser(req);
    if (!user) return sendJson(res, 401, { error: '请先登录再查看流水' });
    const rawLimit = Number(url.searchParams.get('limit') ?? LEDGER_DEFAULT_LIMIT);
    let limit = Number.isFinite(rawLimit) ? Math.trunc(rawLimit) : LEDGER_DEFAULT_LIMIT;
    limit = Math.min(LEDGER_MAX_LIMIT, Math.max(1, limit));
    const rawOffset = Number(url.searchParams.get('offset') ?? 0);
    let offset = Number.isFinite(rawOffset) ? Math.trunc(rawOffset) : 0;
    offset = Math.min(100000, Math.max(0, offset));
    const total = ledgerTotal(user.key);
    const entries = readLedger(user.key, limit, offset);
    return sendJson(res, 200, { ok: true, entries, total, limit, offset, hasMore: offset + entries.length < total });
  }

  async function handleAdminOverview(req, res) {
    if (!(await isAdminRequest(req))) return sendJson(res, 403, { error: '需要管理员权限' });
    return sendJson(res, 200, buildAdminOverview());
  }

  async function handleAdminGrant(req, res) {
    if (!(await isAdminRequest(req))) return sendJson(res, 403, { error: '需要管理员权限' });
    const body = await readBody(req, 4096);
    const result = adminGrant(body);
    return sendJson(res, 200, result);
  }

  async function handleRequest(req, res, url) {
    let parsedUrl = url;
    if (!parsedUrl || typeof parsedUrl.pathname !== 'string') {
      try {
        parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      } catch {
        return false;
      }
    }
    const pathname = parsedUrl.pathname;
    if (!pathname.startsWith('/api/rewards/')) return false;

    const method = String(req.method || 'GET').toUpperCase();
    try {
      if (method === 'GET' && pathname === '/api/rewards/summary') {
        handleSummary(req, res);
        return true;
      }
      if (method === 'GET' && pathname === '/api/rewards/tasks') {
        handleTasks(req, res);
        return true;
      }
      if (method === 'GET' && pathname === '/api/rewards/ledger') {
        handleLedger(req, res, parsedUrl);
        return true;
      }
      if (method === 'POST' && pathname === '/api/rewards/claim') {
        await handleClaim(req, res);
        return true;
      }
      if (method === 'POST' && pathname === '/api/rewards/buy') {
        await handleBuy(req, res);
        return true;
      }
      if (method === 'POST' && pathname === '/api/rewards/equip') {
        await handleEquip(req, res);
        return true;
      }
      if (method === 'GET' && pathname === '/api/rewards/admin/overview') {
        await handleAdminOverview(req, res);
        return true;
      }
      if (method === 'POST' && pathname === '/api/rewards/admin/grant') {
        await handleAdminGrant(req, res);
        return true;
      }
      sendJson(res, 404, { error: '没有这个奖励接口' });
      return true;
    } catch (error) {
      if (error instanceof RewardError) {
        sendJson(res, error.status, { error: error.message, ...(error.extra || {}) });
        return true;
      }
      console.error('⚠️ 奖励中心处理失败：', error);
      sendJson(res, 500, { error: '奖励中心开小差了，请稍后再试' });
      return true;
    }
  }

  return {
    handleRequest,
    award,
    buildSummary: (nameKey, now) => buildSummary(normalizeKey(nameKey), now),
    getAdminOverview: (now) => buildAdminOverview(now),
    tasks: REWARD_TASKS,
    items: REWARD_ITEMS,
    rules: REWARD_RULES,
  };
}
