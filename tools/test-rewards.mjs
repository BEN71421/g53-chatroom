// 五三币奖励中心（每日任务 + 兑换商店 + 五三币流水）的本地集成测试。
// 使用临时目录里的 SQLite 文件 + 临时 HTTP 服务，不读写真实的 data/chatroom.db。
// 运行：node tools/test-rewards.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { createRewardsService, REWARD_TASKS, REWARD_ITEMS } from '../rewards-service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const START = Date.parse('2026-12-31T13:00:00.000Z'); // 北京时间 2026-12-31 21:00
const DAY_START = Date.parse('2026-12-31T00:00:00.000Z') - 8 * 60 * 60 * 1000; // 北京时间当天 0 点（毫秒）

let passed = 0;
const failures = [];

function pass(label) {
  passed += 1;
  console.log(`  ✓ ${label}`);
}
function section(title) {
  console.log(`\n${title}`);
}
function eq(actual, expected, label) {
  assert.deepStrictEqual(actual, expected, label);
  pass(label);
}
function ok(value, label) {
  assert.ok(value, `${label}（实际值：${JSON.stringify(value)}）`);
  pass(label);
}

function parseCookie(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    out[part.slice(0, index).trim()] = part.slice(index + 1).trim();
  }
  return out;
}

// ---------- 主测试库：模拟 server.js 里会被奖励中心读到的表 ----------
function createMainSchema(db) {
  db.exec(`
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
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      text TEXT NOT NULL DEFAULT '',
      time INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ai_conversations (
      id TEXT PRIMARY KEY,
      owner_key TEXT NOT NULL,
      title TEXT NOT NULL,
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
  `);
}

// ---------- ctx 桩：实现主智能体会注入的那些回调 ----------
function makeContext(db, { users, wallets, clock, vipTiers = {} }) {
  const stats = { persisted: 0, notified: 0, events: [] };
  const ctx = {
    db,
    vipTiers,
    ensureWallet(key) {
      let wallet = wallets.get(key);
      if (!wallet) {
        wallet = { coins: 100, tier: '' };
        wallets.set(key, wallet);
      }
      return wallet;
    },
    persistWallet() {
      stats.persisted += 1;
    },
    notifyVipChanged() {
      stats.notified += 1;
    },
    vipDayKey(ts = Date.now()) {
      return new Date(ts + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
    },
    getUsers() {
      return users;
    },
    normalizeNameKey(value) {
      return String(value ?? '')
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .normalize('NFKC')
        .toLowerCase();
    },
    getSession(req) {
      const sid = parseCookie(req.headers.cookie).sid;
      if (!sid) return null;
      const user = users[sid];
      return user ? { name: user.name } : null;
    },
    isAdmin(req) {
      return parseCookie(req.headers.cookie).adm === '1';
    },
    sendEventToUser(name, event, data) {
      stats.events.push({ name, event, data });
    },
    now: () => clock.value,
  };
  return { ctx, stats };
}

async function startServer(service) {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      const handled = await service.handleRequest(req, res, url);
      if (!handled) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'not found' }));
      }
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: String(error && error.message) }));
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

async function request(baseUrl, pathname, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(baseUrl + pathname, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }
  return { status: response.status, data };
}

const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'g53-rewards-test-'));
const db = new DatabaseSync(path.join(tmpDir, 'rewards-test.db'));
let server = null;
let bareServer = null;
let bareDb = null;

try {
  createMainSchema(db);

  const users = {
    alice: { name: 'Alice' },
    bob: { name: 'Bob' },
    carol: { name: 'Carol' },
    eve: { name: 'Eve' },
    frank: { name: 'Frank' },
  };
  const wallets = new Map([
    ['alice', { coins: 100, tier: 'white' }],
    ['bob', { coins: 100, tier: '' }],
    ['carol', { coins: 100, tier: '' }],
    ['eve', { coins: 100, tier: '' }],
    ['frank', { coins: 1000, tier: '' }],
  ]);
  const clock = { value: START };
  const { ctx, stats } = makeContext(db, {
    users,
    wallets,
    clock,
    vipTiers: { white: { name: '白钻' }, gold: { name: '金钻' } },
  });
  const service = createRewardsService(ctx);
  const started = await startServer(service);
  server = started.server;
  const baseUrl = started.baseUrl;

  const ALICE = 'sid=alice';
  const BOB = 'sid=bob';
  const ADMIN = 'adm=1';
  const api = (pathname, options) => request(baseUrl, pathname, options);

  const summaryOf = async (cookie) => {
    const result = await api('/api/rewards/summary', { cookie });
    eq(result.status, 200, `summary 200（${cookie}）`);
    return result.data;
  };
  const taskOf = (summary, task) => summary.tasks.find((item) => item.task === task);
  const itemOf = (summary, itemId) => summary.items.find((item) => item.id === itemId);

  // =====================================================================
  section('1. 未登录 401 / 非管理员 403 / 未知接口 404');
  // =====================================================================
  eq((await api('/api/rewards/summary')).status, 401, '未登录看 summary → 401');
  eq((await api('/api/rewards/tasks')).status, 401, '未登录看 tasks → 401');
  eq((await api('/api/rewards/ledger')).status, 401, '未登录看 ledger → 401');
  eq((await api('/api/rewards/claim', { method: 'POST', body: { task: 'checkin' } })).status, 401, '未登录签到 → 401');
  eq((await api('/api/rewards/buy', { method: 'POST', body: { itemId: 'badge_star' } })).status, 401, '未登录兑换 → 401');
  eq((await api('/api/rewards/equip', { method: 'POST', body: { slot: 'badge', itemId: 'badge_star' } })).status, 401, '未登录佩戴 → 401');
  eq((await api('/api/rewards/admin/overview')).status, 403, '未登录看管理总览 → 403');
  eq((await api('/api/rewards/admin/overview', { cookie: ALICE })).status, 403, '普通同学看管理总览 → 403');
  eq(
    (await api('/api/rewards/admin/grant', { method: 'POST', cookie: ALICE, body: { name: 'Alice', amount: 10 } })).status,
    403,
    '普通同学给自己发币 → 403',
  );
  eq((await api('/api/rewards/nope', { cookie: ALICE })).status, 404, '未知奖励接口 → 404');

  // =====================================================================
  section('2. 初始 summary / tasks 规则公开');
  // =====================================================================
  let alice = await summaryOf(ALICE);
  eq(alice.coins, 100, '初始余额 100');
  eq(alice.tier, 'white', '返回 VIP 等级 tier');
  eq(alice.tierName, '白钻', '返回 VIP 等级中文名');
  eq(alice.day, '2026-12-31', 'day 是北京时间日期');
  eq(alice.dailyEarned, 0, '今日已赚 0');
  eq(alice.dailyCap, 55, '每日上限 55（10+15+10+10+10）');
  eq(alice.tasks.length, 5, '共 5 个任务');
  eq(alice.ledger, [], '初始没有流水');
  eq(alice.owned, [], '初始没有物品');
  eq(alice.equipped, { badge: '', theme: '', cosmetic: '' }, '初始没有佩戴');
  eq(alice.coupons, [], '初始没有兑换券');
  ok(Array.isArray(alice.rules) && alice.rules.length >= 3, 'summary 带公开规则 rules');
  for (const task of alice.tasks) {
    const keys = ['task', 'title', 'desc', 'reward', 'progress', 'target', 'claimed', 'claimable', 'available'];
    ok(keys.every((key) => key in task), `任务 ${task.task} 字段齐全`);
  }
  eq(taskOf(alice, 'checkin').claimable, true, '签到一开始就能领');
  eq(taskOf(alice, 'checkin').progress, 1, '签到进度 1/1');
  eq(taskOf(alice, 'todo3').progress, 0, 'todo3 初始进度 0');
  eq(taskOf(alice, 'todo3').claimable, false, 'todo3 初始不能领');
  eq(taskOf(alice, 'todo3').href, '/todo', 'todo3 的「去完成」链接 /todo');
  eq(taskOf(alice, 'chat5').progress, 0, 'chat5 初始进度 0');
  eq(taskOf(alice, 'ai1').progress, 0, 'ai1 初始进度 0');
  eq(taskOf(alice, 'vote1').progress, 0, 'vote1 初始进度 0');
  eq(taskOf(alice, 'vote1').available, true, '主库有投票表时 vote1 可用');
  eq(alice.items.length, REWARD_ITEMS.length, '商店物品数量与代码一致');
  eq(alice.items.length, 7, '商店共 7 件物品');
  eq(itemOf(alice, 'badge_star').price, 150, '小星星 150 币');
  eq(itemOf(alice, 'badge_star').badge, '永久', '小星星标记「永久」');
  eq(itemOf(alice, 'badge_rocket').price, 300, '火箭 300 币');
  eq(itemOf(alice, 'badge_crown').price, 600, '小皇冠 600 币');
  eq(itemOf(alice, 'theme_paper').price, 200, '暖纸主题 200 币');
  eq(itemOf(alice, 'theme_forest').price, 200, '森林主题 200 币');
  eq(itemOf(alice, 'rename_color').price, 120, '昵称彩色 120 币');
  eq(itemOf(alice, 'pin_card').price, 80, '全班置顶卡 80 币');
  eq(itemOf(alice, 'pin_card').kind, 'consumable', '置顶卡是消耗品');
  eq(itemOf(alice, 'pin_card').badge, '7 天券', '置顶卡标记「7 天券」');
  eq(itemOf(alice, 'badge_star').canAfford, false, '100 币买不起 150 的小星星');
  eq(itemOf(alice, 'badge_star').shortfall, 50, '小星星还差 50 币');

  const tasksRes = await api('/api/rewards/tasks', { cookie: ALICE });
  eq(tasksRes.status, 200, 'GET /api/rewards/tasks 200');
  eq(tasksRes.data.taskTotal, 55, 'tasks 响应写明任务总额 55');
  ok(Array.isArray(tasksRes.data.rules) && tasksRes.data.rules.some((line) => line.includes('55')), 'tasks 规则里写清总额');
  eq(tasksRes.data.tasks.length, 5, 'tasks 响应含 5 个任务');
  ok(tasksRes.data.tasks.every((task) => 'available' in task), 'tasks 每个任务带 available');

  // =====================================================================
  section('3. 每日签到：+10 币、重复 409、按账号隔离');
  // =====================================================================
  let res = await api('/api/rewards/claim', { method: 'POST', cookie: ALICE, body: { task: 'checkin' } });
  eq(res.status, 200, '签到领取 200');
  eq(res.data.gain, 10, '签到 gain = 10');
  eq(res.data.summary.coins, 110, '签到后余额 110');
  eq(res.data.summary.dailyEarned, 10, '今日已赚 10');
  eq(taskOf(res.data.summary, 'checkin').claimed, true, '签到变为已领取');
  eq(taskOf(res.data.summary, 'checkin').claimable, false, '签到领取后不能再领');
  eq(res.data.summary.ledger[0].delta, 10, '流水首条 +10');
  eq(res.data.summary.ledger[0].reason, '每日任务：每日签到', '流水原因写明每日任务');
  ok(stats.persisted >= 1, '领取后调用了 ctx.persistWallet');
  ok(stats.notified >= 1, '领取后调用了 ctx.notifyVipChanged');
  ok(
    stats.events.some((event) => event.name === 'Alice' && event.event === 'rewards:changed' && event.data.coins === 110),
    '领取后调用了 ctx.sendEventToUser 广播余额',
  );

  res = await api('/api/rewards/claim', { method: 'POST', cookie: ALICE, body: { task: 'checkin' } });
  eq(res.status, 409, '重复签到 → 409');
  eq(res.data.error, '今天已经领过啦', '重复签到提示「今天已经领过啦」');
  eq(db.prepare('SELECT COUNT(*) AS c FROM reward_claims WHERE owner_key = ?').get('alice').c, 1, 'reward_claims 只有 1 条');
  eq(db.prepare('SELECT COUNT(*) AS c FROM reward_ledger WHERE owner_key = ?').get('alice').c, 1, '流水只有 1 条（没有双花）');
  eq((await summaryOf(ALICE)).coins, 110, '重复领取后余额仍是 110');

  eq((await api('/api/rewards/claim', { method: 'POST', cookie: ALICE, body: { task: 'nope' } })).status, 400, '未知任务 → 400');
  eq((await api('/api/rewards/claim', { method: 'POST', cookie: ALICE, body: {} })).status, 400, '没传 task → 400');
  res = await api('/api/rewards/claim', { method: 'POST', cookie: ALICE, body: { task: 'todo3' } });
  eq(res.status, 400, '待办没做完领 todo3 → 400');
  eq(res.data.progress, 0, 'todo3 拒绝时返回当前进度 0');
  eq(res.data.target, 3, 'todo3 拒绝时返回目标 3');
  eq((await summaryOf(BOB)).coins, 100, 'Bob 余额不受 Alice 领取影响');
  eq((await summaryOf(BOB)).dailyEarned, 0, 'Bob 今日已赚仍是 0');
  eq(taskOf(await summaryOf(BOB), 'checkin').claimed, false, 'Bob 的签到还没领');

  // =====================================================================
  section('4. 完成 3 件待办 → todo3 可领 +15');
  // =====================================================================
  const insertTodo = db.prepare(
    'INSERT INTO todo_tasks (id, name_key, title, completed, completed_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  insertTodo.run('t1', 'alice', '语文作业', 1, DAY_START, DAY_START, DAY_START);
  insertTodo.run('t2', 'alice', '数学卷子', 1, DAY_START + 3600_000, DAY_START, DAY_START);
  insertTodo.run('t3', 'alice', '背单词', 1, START - 1000, DAY_START, DAY_START);
  insertTodo.run('t4', 'alice', '昨天的作业', 1, DAY_START - 1, DAY_START - DAY_MS, DAY_START - DAY_MS);
  insertTodo.run('t5', 'alice', '没做完的', 0, START - 500, DAY_START, DAY_START);
  insertTodo.run('t6', 'bob', 'Bob 的作业', 1, START - 500, DAY_START, DAY_START);

  alice = await summaryOf(ALICE);
  eq(taskOf(alice, 'todo3').progress, 3, 'todo3 进度 3/3（昨天的、没勾选的不算）');
  eq(taskOf(alice, 'todo3').claimable, true, 'todo3 可以领了');
  eq(taskOf(await summaryOf(BOB), 'todo3').progress, 1, 'Bob 只看自己的待办（1/3）');
  res = await api('/api/rewards/claim', { method: 'POST', cookie: ALICE, body: { task: 'todo3' } });
  eq(res.status, 200, '领取 todo3 → 200');
  eq(res.data.gain, 15, 'todo3 gain = 15');
  eq(res.data.summary.coins, 125, '领取 todo3 后余额 125');
  eq(res.data.summary.dailyEarned, 25, '今日已赚 25');
  eq((await api('/api/rewards/claim', { method: 'POST', cookie: ALICE, body: { task: 'todo3' } })).status, 409, '重复领 todo3 → 409');

  // =====================================================================
  section('5. 今天发 5 条公开消息 → chat5 可领 +10');
  // =====================================================================
  const insertMessage = db.prepare('INSERT INTO messages (name, text, time) VALUES (?, ?, ?)');
  insertMessage.run('Alice', '早', DAY_START);
  insertMessage.run('Alice', '有人吗', DAY_START + 1000);
  insertMessage.run('Alice', '作业是什么', DAY_START + 2000);
  insertMessage.run('Alice', '谢谢', START - 3000);
  insertMessage.run('Alice', '再见', START - 2000);
  insertMessage.run('Alice', '昨天的消息', DAY_START - 5);
  insertMessage.run('Alice', '更早的消息', DAY_START - 10);
  for (let i = 0; i < 6; i += 1) insertMessage.run('Bob', `Bob 的第 ${i + 1} 条`, DAY_START + 100 + i);

  alice = await summaryOf(ALICE);
  eq(taskOf(alice, 'chat5').progress, 5, 'chat5 进度 5/5（只数今天的公开消息）');
  eq(taskOf(alice, 'chat5').claimable, true, 'chat5 可以领了');
  eq(taskOf(await summaryOf(BOB), 'chat5').progress, 5, 'Bob 的消息数只算自己的（6 条封顶显示 5）');
  res = await api('/api/rewards/claim', { method: 'POST', cookie: ALICE, body: { task: 'chat5' } });
  eq(res.status, 200, '领取 chat5 → 200');
  eq(res.data.gain, 10, 'chat5 gain = 10');
  eq(res.data.summary.coins, 135, '领取 chat5 后余额 135');
  eq(res.data.summary.dailyEarned, 35, '今日已赚 35');

  // =====================================================================
  section('6. 今天用过小 AI → ai1 可领 +10');
  // =====================================================================
  const insertAi = db.prepare('INSERT INTO ai_conversations (id, owner_key, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)');
  insertAi.run('c1', 'user:alice', '今天的对话', START - 5000, START - 1000);
  insertAi.run('c2', 'user:alice', '昨天的对话', DAY_START - 7000, DAY_START - 1000);
  insertAi.run('c3', 'user:bob', 'Bob 的对话', START - 5000, START - 1000);

  alice = await summaryOf(ALICE);
  eq(taskOf(alice, 'ai1').progress, 1, 'ai1 进度 1/1（只数今天的会话）');
  eq(taskOf(alice, 'ai1').claimable, true, 'ai1 可以领了');
  eq(taskOf(await summaryOf(BOB), 'ai1').progress, 1, 'Bob 只看到自己的小 AI 记录');
  res = await api('/api/rewards/claim', { method: 'POST', cookie: ALICE, body: { task: 'ai1' } });
  eq(res.status, 200, '领取 ai1 → 200');
  eq(res.data.gain, 10, 'ai1 gain = 10');
  eq(res.data.summary.coins, 145, '领取 ai1 后余额 145');
  eq(res.data.summary.dailyEarned, 45, '今日已赚 45');

  // =====================================================================
  section('7. 今天参与过投票 → vote1 可领 +10，全部任务满额 55');
  // =====================================================================
  db.prepare('INSERT INTO polls (id, question, options, created_by, created_by_key, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    'p1',
    '明天穿校服吗？',
    '["穿","不穿"]',
    'Benjamin',
    'benjamin',
    DAY_START + 10,
  );
  db.prepare('INSERT INTO poll_votes (poll_id, name_key, name, option_index, created_at) VALUES (?, ?, ?, ?, ?)').run(
    'p1',
    'alice',
    'Alice',
    0,
    DAY_START + 100,
  );
  alice = await summaryOf(ALICE);
  eq(taskOf(alice, 'vote1').progress, 1, 'vote1 进度 1/1');
  eq(taskOf(alice, 'vote1').claimable, true, 'vote1 可以领了');
  eq(taskOf(await summaryOf(BOB), 'vote1').progress, 0, 'Bob 没投票，进度 0');
  res = await api('/api/rewards/claim', { method: 'POST', cookie: ALICE, body: { task: 'vote1' } });
  eq(res.status, 200, '领取 vote1 → 200');
  eq(res.data.gain, 10, 'vote1 gain = 10');

  alice = await summaryOf(ALICE);
  eq(alice.coins, 155, '全部任务领完余额 155（100 + 55）');
  eq(alice.dailyEarned, 55, '今日已赚 55');
  eq(alice.dailyCap, 55, '每日上限 55');
  ok(alice.tasks.every((task) => task.claimed), '5 个任务全部已领取');
  ok(alice.tasks.every((task) => !task.claimable), '全部领取后没有可领任务');
  eq(alice.ledger.length, 5, 'summary 流水 5 条');
  eq(
    db.prepare("SELECT COUNT(*) AS c FROM reward_claims WHERE owner_key = 'alice' AND day = '2026-12-31'").get().c,
    5,
    'reward_claims 里 alice 今天 5 条',
  );
  eq(
    db.prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM reward_claims WHERE owner_key = 'alice' AND day = '2026-12-31'").get().s,
    55,
    '今日领取合计 55',
  );

  // =====================================================================
  section('8. 余额不足不能兑换（400），也不产生流水');
  // =====================================================================
  res = await api('/api/rewards/buy', { method: 'POST', cookie: BOB, body: { itemId: 'badge_star' } });
  eq(res.status, 400, 'Bob 100 币买 150 的小星星 → 400');
  eq(res.data.error, '五三币不够，还差 50 枚', '余额不足提示「五三币不够，还差 50 枚」');
  eq(res.data.shortfall, 50, '返回 shortfall 50');
  eq((await summaryOf(BOB)).coins, 100, '兑换失败不扣币');
  eq((await summaryOf(BOB)).ledger.length, 0, '兑换失败不写流水');
  eq(db.prepare("SELECT COUNT(*) AS c FROM reward_purchases WHERE owner_key = 'bob'").get().c, 0, '兑换失败不写 purchases');
  eq(db.prepare("SELECT COUNT(*) AS c FROM reward_inventory WHERE owner_key = 'bob'").get().c, 0, '兑换失败不写 inventory');
  eq((await api('/api/rewards/buy', { method: 'POST', cookie: BOB, body: { itemId: 'ghost' } })).status, 400, '不存在的物品 → 400');
  eq((await api('/api/rewards/buy', { method: 'POST', cookie: BOB, body: {} })).status, 400, '不传 itemId → 400');

  // =====================================================================
  section('9. 成功兑换永久徽章：扣币、流水为负、重复购买 409');
  // =====================================================================
  res = await api('/api/rewards/buy', { method: 'POST', cookie: ALICE, body: { itemId: 'badge_star' } });
  eq(res.status, 200, 'Alice 155 币买 150 的小星星 → 200');
  eq(res.data.ok, true, 'buy 返回 ok:true');
  eq(res.data.summary.coins, 5, '兑换后余额 5');
  eq(res.data.summary.owned, ['badge_star'], 'owned 里有 badge_star');
  eq(itemOf(res.data.summary, 'badge_star').owned, true, '物品标记为已拥有');
  eq(res.data.summary.ledger[0].delta, -150, '流水首条是 -150');
  eq(res.data.summary.ledger[0].reason, '兑换：小星星', '流水原因写明兑换');
  eq(res.data.summary.dailyEarned, 55, '花钱不影响今日已赚');
  const purchaseRow = db.prepare("SELECT * FROM reward_purchases WHERE owner_key = 'alice' AND item_id = 'badge_star'").get();
  ok(Boolean(purchaseRow), 'reward_purchases 写入 1 条');
  eq(purchaseRow.price, 150, 'purchases.price = 150');
  eq(purchaseRow.status, 'owned', '永久物品 purchases.status = owned');
  eq(db.prepare("SELECT COUNT(*) AS c FROM reward_inventory WHERE owner_key = 'alice' AND item_id = 'badge_star'").get().c, 1, 'reward_inventory 写入 1 条');
  eq(itemOf(res.data.summary, 'badge_star').equipped, false, '刚买到手还没佩戴');
  eq(itemOf(res.data.summary, 'badge_rocket').owned, false, '没买的物品 owned 仍是 false');

  res = await api('/api/rewards/buy', { method: 'POST', cookie: ALICE, body: { itemId: 'badge_star' } });
  eq(res.status, 409, '重复购买同一永久徽章 → 409（即使余额不足也优先报已拥有）');
  eq(res.data.error, '你已经拥有它啦', '重复购买提示「你已经拥有它啦」');
  eq((await summaryOf(ALICE)).coins, 5, '重复购买不扣币');
  eq(db.prepare("SELECT COUNT(*) AS c FROM reward_purchases WHERE owner_key = 'alice' AND item_id = 'badge_star'").get().c, 1, 'purchases 仍只有 1 条');
  eq(db.prepare("SELECT COUNT(*) AS c FROM reward_ledger WHERE owner_key = 'alice' AND delta < 0").get().c, 1, '扣币流水仍只有 1 条');

  // =====================================================================
  section('10. 佩戴 / 取消佩戴');
  // =====================================================================
  res = await api('/api/rewards/equip', { method: 'POST', cookie: ALICE, body: { slot: 'badge', itemId: 'badge_star' } });
  eq(res.status, 200, '佩戴 badge_star → 200');
  eq(res.data.summary.equipped.badge, 'badge_star', 'equipped.badge = badge_star');
  eq(itemOf(res.data.summary, 'badge_star').equipped, true, '物品标记为已佩戴');
  eq((await api('/api/rewards/equip', { method: 'POST', cookie: ALICE, body: { slot: 'theme', itemId: 'badge_star' } })).status, 400, '徽章不能戴到主题位置 → 400');
  eq((await api('/api/rewards/equip', { method: 'POST', cookie: ALICE, body: { slot: 'hat', itemId: 'badge_star' } })).status, 400, '未知位置 → 400');
  eq((await api('/api/rewards/equip', { method: 'POST', cookie: BOB, body: { slot: 'badge', itemId: 'badge_star' } })).status, 400, '没拥有的物品不能佩戴 → 400');
  eq((await api('/api/rewards/equip', { method: 'POST', cookie: ALICE, body: { slot: 'badge', itemId: 'ghost' } })).status, 400, '不存在的物品 → 400');
  res = await api('/api/rewards/equip', { method: 'POST', cookie: ALICE, body: { slot: 'badge', itemId: '' } });
  eq(res.status, 200, '取消佩戴 → 200');
  eq(res.data.summary.equipped.badge, '', '取消后 equipped.badge 为空');
  eq(db.prepare("SELECT COUNT(*) AS c FROM reward_equipped WHERE owner_key = 'alice' AND slot = 'badge'").get().c, 0, '取消后 reward_equipped 无记录');
  res = await api('/api/rewards/equip', { method: 'POST', cookie: ALICE, body: { slot: 'badge', itemId: 'badge_star' } });
  eq(res.data.summary.equipped.badge, 'badge_star', '重新佩戴成功');

  // =====================================================================
  section('11. service.award：活动送币 / 扣币、扣成负数被拒');
  // =====================================================================
  let award = service.award('bob', -1000, '测试扣款', 'test:overdraw');
  eq(award.ok, false, 'award 扣成负数被拒');
  ok(String(award.error).includes('五三币不够'), 'award 负数拒绝原因写明五三币不够');
  eq(award.coins, 100, 'award 拒绝后返回原余额 100');
  eq((await summaryOf(BOB)).coins, 100, 'award 拒绝后 Bob 余额不变');
  eq((await summaryOf(BOB)).ledger.length, 0, 'award 拒绝不写流水');

  award = service.award('bob', 25, '活动奖励', 'event:test');
  eq(award.ok, true, 'award +25 成功');
  eq(award.coins, 125, 'award 返回最新余额 125');
  eq((await summaryOf(BOB)).coins, 125, 'Bob 余额变为 125');
  eq((await summaryOf(BOB)).ledger[0].delta, 25, 'Bob 流水首条 +25');
  eq((await summaryOf(BOB)).ledger[0].reason, '活动奖励', 'award 写入自定义原因');
  eq((await summaryOf(BOB)).ledger[0].ref, 'event:test', 'award 写入 ref');

  eq(service.award('nobody', 10, 'x').ok, false, '给不存在的账号发币被拒');
  eq(service.award('bob', 0, 'x').ok, false, 'award 0 被拒');
  eq(service.award('bob', 1.5, 'x').ok, false, 'award 非整数被拒');
  eq(service.award('bob', -125, '清零').ok, true, 'award 扣到 0 允许');
  award = service.award('bob', -1, '再扣');
  eq(award.ok, false, '余额 0 时再扣 1 被拒');
  eq(award.coins, 0, '被拒后余额仍为 0');
  eq(service.award('bob', 200, '活动奖励二').coins, 200, 'award +200 后余额 200');

  // =====================================================================
  section('12. 管理员 grant（按名字发/扣币，校验 amount 与 reason）');
  // =====================================================================
  res = await api('/api/rewards/admin/grant', { method: 'POST', cookie: ADMIN, body: { name: 'Alice', amount: 50, reason: '表现好' } });
  eq(res.status, 200, '管理员给 Alice +50 → 200');
  eq(res.data.ok, true, 'grant 返回 ok:true');
  eq(res.data.name, 'Alice', 'grant 返回同学名字');
  eq(res.data.amount, 50, 'grant 返回 amount');
  eq(res.data.coins, 55, 'Alice 余额 5 → 55');
  eq(res.data.reason, '管理员发放：表现好', '流水原因带「管理员发放：」前缀');
  alice = await summaryOf(ALICE);
  eq(alice.coins, 55, 'Alice summary 余额 55');
  eq(alice.ledger[0].delta, 50, 'Alice 流水首条 +50');
  eq(alice.ledger.length, 7, 'Alice 流水共 7 条（5 领取 + 1 兑换 + 1 发放）');

  res = await api('/api/rewards/admin/grant', { method: 'POST', cookie: ADMIN, body: { name: 'ALICE', amount: 5, reason: '大小写不敏感' } });
  eq(res.status, 200, '名字大小写不敏感也能找到（ALICE）');
  eq(res.data.coins, 60, 'Alice 余额 60');

  res = await api('/api/rewards/admin/grant', { method: 'POST', cookie: ADMIN, body: { name: 'alice', amount: -10, reason: '扣回' } });
  eq(res.status, 200, '管理员扣 10 → 200');
  eq(res.data.coins, 50, 'Alice 余额 50');
  eq(res.data.reason, '管理员扣减：扣回', '扣币原因带「管理员扣减：」前缀');

  res = await api('/api/rewards/admin/grant', { method: 'POST', cookie: ADMIN, body: { name: 'alice', amount: -1000, reason: '扣太多' } });
  eq(res.status, 400, '扣成负数 → 400');
  ok(String(res.data.error).includes('五三币不够'), '扣成负数提示五三币不够');
  eq((await summaryOf(ALICE)).coins, 50, '扣币被拒后余额不变');
  eq((await api('/api/rewards/admin/grant', { method: 'POST', cookie: ADMIN, body: { name: 'alice', amount: 0 } })).status, 400, 'amount 0 → 400');
  eq((await api('/api/rewards/admin/grant', { method: 'POST', cookie: ADMIN, body: { name: 'alice', amount: 100001 } })).status, 400, 'amount 超过 100000 → 400');
  eq((await api('/api/rewards/admin/grant', { method: 'POST', cookie: ADMIN, body: { name: 'alice', amount: 12.5 } })).status, 400, 'amount 非整数 → 400');
  eq((await api('/api/rewards/admin/grant', { method: 'POST', cookie: ADMIN, body: { name: 'alice', amount: 'abc' } })).status, 400, 'amount 非数字 → 400');
  eq((await api('/api/rewards/admin/grant', { method: 'POST', cookie: ADMIN, body: { name: '不存在的人', amount: 10 } })).status, 404, '找不到同学 → 404');
  eq(
    (await api('/api/rewards/admin/grant', { method: 'POST', cookie: ADMIN, body: { name: 'alice', amount: 1, reason: 'a'.repeat(61) } })).status,
    400,
    'reason 61 字 → 400',
  );
  res = await api('/api/rewards/admin/grant', { method: 'POST', cookie: ADMIN, body: { name: 'alice', amount: 1, reason: 'a'.repeat(60) } });
  eq(res.status, 200, 'reason 正好 60 字 → 200');
  eq((await summaryOf(ALICE)).coins, 51, 'Alice 余额 51');

  // =====================================================================
  section('13. 管理员 overview 统计');
  // =====================================================================
  eq((await api('/api/rewards/admin/overview')).status, 403, 'overview 未登录 → 403');
  res = await api('/api/rewards/admin/overview', { cookie: ADMIN });
  eq(res.status, 200, '管理员 overview → 200');
  eq(res.data.stats.claimedToday, 5, 'claimedToday = 5（Alice 今天领了 5 个任务）');
  eq(res.data.stats.purchasesToday, 1, 'purchasesToday = 1（Alice 换了一个徽章）');
  eq(res.data.stats.coinsInCirculation, 1451, 'coinsInCirculation = 51+200+100+100+1000 = 1451');
  eq(res.data.stats.topItems[0].itemId, 'badge_star', 'topItems 第一是 badge_star');
  eq(res.data.stats.topItems[0].count, 1, 'badge_star 被兑换 1 次');
  eq(res.data.stats.topItems[0].name, '小星星', 'topItems 带物品中文名');
  eq(res.data.stats.coinsEarnedToday, 336, 'coinsEarnedToday = 336（任务 55 + 管理员 56 + 活动 225）');
  eq(res.data.stats.coinsSpentToday, 285, 'coinsSpentToday = 285（150 + 125 + 10）');
  eq(res.data.recentClaims.length, 5, 'recentClaims 5 条');
  eq(res.data.recentClaims[0].name, 'Alice', 'recentClaims 带同学名字');
  ok(typeof res.data.recentClaims[0].title === 'string' && res.data.recentClaims[0].title.length > 0, 'recentClaims 带任务标题');
  eq(res.data.recentPurchases.length, 1, 'recentPurchases 1 条');
  eq(res.data.recentPurchases[0].name, 'Alice', 'recentPurchases 带同学名字');
  eq(res.data.recentPurchases[0].itemName, '小星星', 'recentPurchases 带物品中文名');
  eq(res.data.recentPurchases[0].price, 150, 'recentPurchases 带价格');
  ok(!('ledger' in res.data.recentClaims[0]) && !('coins' in res.data.recentClaims[0]), 'recentClaims 不泄露多余字段');

  // =====================================================================
  section('14. 流水接口：只返回自己的、倒序、limit/offset');
  // =====================================================================
  res = await api('/api/rewards/ledger?limit=2', { cookie: ALICE });
  eq(res.status, 200, 'Alice ledger → 200');
  eq(res.data.entries.length, 2, 'limit=2 只返回 2 条');
  eq(res.data.total, 10, 'Alice 流水总数 10');
  eq(res.data.hasMore, true, 'hasMore = true');
  eq(res.data.entries[0].delta, 1, '流水按时间倒序：最新一条是 +1');
  eq(res.data.entries[1].delta, -10, '第二条是 -10（管理员扣减）');
  ok(res.data.entries.every((entry) => 'createdAt' in entry && 'reason' in entry && 'ref' in entry), '流水字段齐全');
  res = await api('/api/rewards/ledger?limit=999', { cookie: ALICE });
  eq(res.data.limit, 200, 'limit 上限 200');
  eq(res.data.entries.length, 10, '全部 10 条都能取到');
  eq(res.data.hasMore, false, '取完后 hasMore = false');
  res = await api('/api/rewards/ledger?limit=5&offset=8', { cookie: ALICE });
  eq(res.data.entries.length, 2, 'offset=8 limit=5 取到最后 2 条');
  res = await api('/api/rewards/ledger', { cookie: BOB });
  eq(res.data.total, 3, 'Bob 流水 3 条（+25、-125、+200）');
  eq(res.data.entries.length, 3, 'Bob 只看到自己的 3 条');
  eq(res.data.entries[0].delta, 200, 'Bob 最新流水是 +200');
  ok(res.data.entries.every((entry) => !String(entry.reason).includes('每日任务')), 'Bob 流水里没有 Alice 的每日任务记录');

  // =====================================================================
  section('15. 消耗券「全班置顶卡」：可重复买、带 code 与 7 天有效期');
  // =====================================================================
  res = await api('/api/rewards/buy', { method: 'POST', cookie: BOB, body: { itemId: 'pin_card' } });
  eq(res.status, 200, 'Bob 200 币买置顶卡 → 200');
  ok(res.data.coupon && /^PIN-[0-9A-F]{6}$/.test(res.data.coupon.code), '返回形如 PIN-XXXXXX 的兑换码');
  eq(res.data.coupon.expiresAt, START + 7 * DAY_MS, '兑换码有效期 = 购买时间 + 7 天');
  eq(res.data.summary.coins, 120, 'Bob 余额 200 → 120');
  eq(res.data.summary.coupons.length, 1, '背包里有 1 张券');
  eq(res.data.summary.coupons[0].code, res.data.coupon.code, '券的 code 与购买返回一致');
  eq(res.data.summary.coupons[0].expired, false, '新券未过期');
  eq(res.data.summary.coupons[0].used, false, '新券未使用');
  eq(res.data.summary.coupons[0].itemName, '全班置顶卡', '券带物品名');
  eq(res.data.summary.owned, [], '消耗券不进永久 owned');
  eq(res.data.summary.ledger[0].delta, -80, '流水首条 -80');
  eq(res.data.summary.ledger[0].reason, '兑换：全班置顶卡', '流水原因写明兑换置顶卡');
  const cardRow = db.prepare("SELECT * FROM reward_purchases WHERE owner_key = 'bob' AND item_id = 'pin_card' ORDER BY created_at DESC, rowid DESC LIMIT 1").get();
  eq(cardRow.status, 'active', '券的 purchases.status = active');
  ok(JSON.parse(cardRow.meta).code === res.data.coupon.code, 'purchases.meta 里存了 code');

  const firstCode = res.data.coupon.code;
  res = await api('/api/rewards/buy', { method: 'POST', cookie: BOB, body: { itemId: 'pin_card' } });
  eq(res.status, 200, '消耗券可以再买一张 → 200');
  eq(res.data.summary.coins, 40, 'Bob 余额 120 → 40');
  eq(res.data.summary.coupons.length, 2, '背包里 2 张券');
  ok(res.data.coupon.code !== firstCode, '第二张券的 code 与第一张不同');
  res = await api('/api/rewards/buy', { method: 'POST', cookie: BOB, body: { itemId: 'pin_card' } });
  eq(res.status, 400, 'Bob 40 币再买 80 的置顶卡 → 400');
  eq(res.data.error, '五三币不够，还差 40 枚', '提示还差 40 枚');
  eq((await summaryOf(BOB)).coupons.length, 2, '失败后仍是 2 张券');

  // =====================================================================
  section('16. 主题 / 装扮购买与佩戴切换');
  // =====================================================================
  eq(service.award('bob', 200, '活动奖励三').coins, 240, 'award 给 Bob +200 → 240');
  res = await api('/api/rewards/buy', { method: 'POST', cookie: BOB, body: { itemId: 'theme_paper' } });
  eq(res.status, 200, 'Bob 240 币买「暖纸」主题 → 200');
  eq(itemOf(res.data.summary, 'theme_paper').owned, true, '暖纸主题已拥有');
  eq(res.data.summary.coins, 40, 'Bob 余额 240 → 40');
  res = await api('/api/rewards/equip', { method: 'POST', cookie: BOB, body: { slot: 'theme', itemId: 'theme_paper' } });
  eq(res.status, 200, '佩戴暖纸主题 → 200');
  eq(res.data.summary.equipped.theme, 'theme_paper', 'equipped.theme = theme_paper');
  res = await api('/api/rewards/equip', { method: 'POST', cookie: BOB, body: { slot: 'theme', itemId: '' } });
  eq(res.data.summary.equipped.theme, '', '取消佩戴主题');
  eq(service.award('bob', 120, '活动奖励四').coins, 160, 'award 给 Bob +120 → 160');
  res = await api('/api/rewards/buy', { method: 'POST', cookie: BOB, body: { itemId: 'rename_color' } });
  eq(res.status, 200, 'Bob 买「昵称彩色」→ 200');
  res = await api('/api/rewards/equip', { method: 'POST', cookie: BOB, body: { slot: 'cosmetic', itemId: 'rename_color' } });
  eq(res.status, 200, '佩戴昵称彩色 → 200');
  eq(res.data.summary.equipped.cosmetic, 'rename_color', 'equipped.cosmetic = rename_color');
  eq(res.data.summary.owned.sort(), ['rename_color', 'theme_paper'], 'Bob 的永久物品是暖纸 + 昵称彩色');
  res = await api('/api/rewards/equip', { method: 'POST', cookie: BOB, body: { slot: 'cosmetic', itemId: 'theme_paper' } });
  eq(res.status, 400, '主题不能戴到装扮位置 → 400');
  alice = await summaryOf(ALICE);
  eq(alice.equipped, { badge: 'badge_star', theme: '', cosmetic: '' }, 'Alice 的佩戴不受 Bob 影响');
  eq(alice.owned, ['badge_star'], 'Alice 的已拥有物品不变');

  // =====================================================================
  section('17. 跨天（北京时间 0 点）重置：任务可再领，余额/流水保留');
  // =====================================================================
  clock.value = START + DAY_MS;
  alice = await summaryOf(ALICE);
  eq(alice.day, '2027-01-01', '跨天后 day 变成 2027-01-01');
  eq(alice.coins, 51, '跨天后余额保留 51');
  eq(alice.dailyEarned, 0, '跨天后今日已赚清零');
  eq(alice.dailyCap, 55, '跨天后每日上限仍 55');
  eq(alice.ledger.length, 10, '跨天后历史流水还在（10 条）');
  ok(alice.tasks.every((task) => !task.claimed), '跨天后 5 个任务都变回未领取');
  eq(taskOf(alice, 'todo3').progress, 0, '跨天后昨天的待办不计入 todo3');
  eq(taskOf(alice, 'chat5').progress, 0, '跨天后昨天的消息不计入 chat5');
  eq(taskOf(alice, 'ai1').progress, 0, '跨天后昨天的小 AI 记录不计入 ai1');
  eq(taskOf(alice, 'vote1').progress, 0, '跨天后昨天的投票不计入 vote1');
  eq(taskOf(alice, 'checkin').claimable, true, '跨天后签到可以再领');
  res = await api('/api/rewards/claim', { method: 'POST', cookie: ALICE, body: { task: 'checkin' } });
  eq(res.status, 200, '第二天再签到 → 200');
  eq(res.data.gain, 10, '第二天签到再 +10');
  eq(res.data.summary.coins, 61, '第二天签到后余额 61');
  eq((await api('/api/rewards/claim', { method: 'POST', cookie: ALICE, body: { task: 'checkin' } })).status, 409, '第二天重复签到 → 409');
  eq((await api('/api/rewards/claim', { method: 'POST', cookie: ALICE, body: { task: 'todo3' } })).status, 400, '第二天 todo3 要从头再来');
  eq(db.prepare("SELECT COUNT(*) AS c FROM reward_claims WHERE owner_key = 'alice'").get().c, 6, 'Alice 累计领取记录 6 条（昨天 5 + 今天 1）');
  eq(alice.equipped.badge, 'badge_star', '跨天后佩戴的徽章还在');

  // =====================================================================
  section('18. 老库缺表降级：不报错、不可用的任务标记 available:false');
  // =====================================================================
  bareDb = new DatabaseSync(path.join(tmpDir, 'bare.db')); // 故意不建 todo_tasks / messages / ai / poll 表
  const bareUsers = { dave: { name: 'Dave' } };
  const bareWallets = new Map([['dave', { coins: 100, tier: '' }]]);
  const bareClock = { value: START };
  const bare = makeContext(bareDb, { users: bareUsers, wallets: bareWallets, clock: bareClock });
  const bareService = createRewardsService(bare.ctx);
  const bareStarted = await startServer(bareService);
  bareServer = bareStarted.server;
  const bareApi = (pathname, options) => request(bareStarted.baseUrl, pathname, options);
  const DAVE = 'sid=dave';

  res = await bareApi('/api/rewards/summary', { cookie: DAVE });
  eq(res.status, 200, '缺表的老库 summary 仍返回 200');
  let dave = res.data;
  eq(dave.coins, 100, '老库用户余额 100');
  eq(dave.tasks.length, 5, '缺表时仍返回 5 个任务描述（用 available 标记）');
  eq(taskOf(dave, 'checkin').available, true, '签到始终可用');
  eq(taskOf(dave, 'todo3').available, false, '缺 todo_tasks 表 → todo3 available:false');
  eq(taskOf(dave, 'todo3').progress, 0, '不可用任务进度 0');
  eq(taskOf(dave, 'chat5').available, false, '缺 messages 表 → chat5 available:false');
  eq(taskOf(dave, 'ai1').available, true, '缺 ai_conversations 表 → ai1 仍可用、按未完成处理');
  eq(taskOf(dave, 'ai1').progress, 0, 'ai1 缺表时进度 0');
  eq(taskOf(dave, 'vote1').available, false, '缺 poll_votes 表 → vote1 available:false');
  eq(dave.dailyCap, 20, '不可用任务不计入每日上限（签到 10 + ai1 10）');
  eq(dave.items.length, 7, '缺表不影响商店');
  eq(dave.ledger, [], '缺表时流水为空数组');
  ok(dave.rules.length >= 3, '缺表时规则仍返回');

  res = await bareApi('/api/rewards/claim', { method: 'POST', cookie: DAVE, body: { task: 'checkin' } });
  eq(res.status, 200, '老库签到仍可领');
  eq(res.data.summary.coins, 110, '老库签到后余额 110');
  eq((await bareApi('/api/rewards/claim', { method: 'POST', cookie: DAVE, body: { task: 'vote1' } })).status, 400, '领取不可用的 vote1 → 400');
  eq((await bareApi('/api/rewards/claim', { method: 'POST', cookie: DAVE, body: { task: 'ai1' } })).status, 400, 'ai1 缺表时进度 0，领不了');
  res = await bareApi('/api/rewards/buy', { method: 'POST', cookie: DAVE, body: { itemId: 'badge_star' } });
  eq(res.status, 400, '老库 110 币买 150 的小星星 → 400');
  eq(res.data.error, '五三币不够，还差 40 枚', '老库提示还差 40 枚');
  res = await bareApi('/api/rewards/admin/overview', { cookie: ADMIN });
  eq(res.status, 200, '老库管理员 overview → 200');
  eq(res.data.stats.claimedToday, 1, '老库 overview claimedToday = 1');
  eq(res.data.stats.coinsInCirculation, 110, '老库 overview coinsInCirculation = 110');
  eq(res.data.stats.purchasesToday, 0, '老库 overview purchasesToday = 0');
  eq(res.data.recentPurchases, [], '老库 recentPurchases 是空数组');

  // =====================================================================
  section('19. 并发双花保护：10 个并发的签到/兑换只成功 1 次');
  // =====================================================================
  const eveClaims = await Promise.all(
    Array.from({ length: 10 }, () => api('/api/rewards/claim', { method: 'POST', cookie: 'sid=eve', body: { task: 'checkin' } })),
  );
  eq(eveClaims.filter((item) => item.status === 200).length, 1, '并发 10 次签到只有 1 次 200');
  eq(eveClaims.filter((item) => item.status === 409).length, 9, '其余 9 次都是 409');
  eq((await summaryOf('sid=eve')).coins, 110, 'Eve 余额只加了 10 币（110）');
  eq(db.prepare("SELECT COUNT(*) AS c FROM reward_claims WHERE owner_key = 'eve'").get().c, 1, 'Eve 只有 1 条领取记录');
  eq(db.prepare("SELECT COUNT(*) AS c FROM reward_ledger WHERE owner_key = 'eve'").get().c, 1, 'Eve 只有 1 条流水');

  const frankBuys = await Promise.all(
    Array.from({ length: 10 }, () => api('/api/rewards/buy', { method: 'POST', cookie: 'sid=frank', body: { itemId: 'badge_star' } })),
  );
  eq(frankBuys.filter((item) => item.status === 200).length, 1, '并发 10 次买同一永久徽章只有 1 次 200');
  eq(frankBuys.filter((item) => item.status === 409).length, 9, '其余 9 次都是 409「已经拥有」');
  eq((await summaryOf('sid=frank')).coins, 850, 'Frank 只被扣了 150（1000 → 850）');
  eq((await summaryOf('sid=frank')).owned, ['badge_star'], 'Frank 只拥有 1 次 badge_star');
  eq(db.prepare("SELECT COUNT(*) AS c FROM reward_purchases WHERE owner_key = 'frank'").get().c, 1, 'Frank 只有 1 条兑换记录');
  eq(db.prepare("SELECT COUNT(*) AS c FROM reward_inventory WHERE owner_key = 'frank'").get().c, 1, 'Frank 只有 1 条背包记录');

  console.log(`\n全部通过：${passed} 项断言 ✅`);
} catch (error) {
  failures.push(error);
  console.error(`\n✗ 测试失败（已通过 ${passed} 项）：`);
  console.error(error);
  process.exitCode = 1;
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (bareServer) await new Promise((resolve) => bareServer.close(resolve));
  try {
    db.close();
  } catch {
    // ignore
  }
  try {
    if (bareDb) bareDb.close();
  } catch {
    // ignore
  }
  await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
}

if (failures.length > 0) process.exitCode = 1;
