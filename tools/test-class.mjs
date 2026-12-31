// ============================================================
// 班级互动中心（class-service.js）的自动化测试
//
// 不依赖任何第三方库：
//   - 临时目录 + new DatabaseSync(...) 建一个测试库，绝不读写真实的 data/chatroom.db
//   - 用 http.createServer 把 runtime.handleRequest 挂上去，然后用 fetch 打接口
//   - getSession / isAdmin 用两个测试请求头（x-test-session / x-test-admin）模拟
//
// 运行：node tools/test-class.mjs
// ============================================================
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createClassService } from '../class-service.js';

const tempDir = await mkdtemp(path.join(os.tmpdir(), 'g53-class-test-'));
const dbFile = path.join(tempDir, 'class-test.db');
const db = new DatabaseSync(dbFile);
db.exec('PRAGMA journal_mode = WAL;');

// ---------- 测试用的学生账号：x-test-session 头的值 -> 名字 ----------
const SESSIONS = new Map([
  ['t-zhang', '张三'],
  ['t-li', '李四'],
  ['t-wang', '王五'],
  ['t-zhao', '赵六'],
  ['t-qian', '钱七'],
  ['t-sun', '孙八'],
  ['t-zhou', '周九'],
]);

function normalizeNameKey(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .normalize('NFKC')
    .toLowerCase();
}

const users = {};
for (const name of SESSIONS.values()) users[normalizeNameKey(name)] = { name };

const broadcasts = [];

// 和 server.js 里一样的 sendJson / readJsonBody（主智能体接线时就是传这两个）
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

// 主 runtime：完全按主智能体的接线方式传 ctx
const runtime = createClassService({
  db,
  getSession: (req) => {
    const name = SESSIONS.get(String(req.headers['x-test-session'] || ''));
    return name ? { name } : null;
  },
  isAdmin: (req) => req.headers['x-test-admin'] === '1',
  adminCan: (req, permission) => req.headers['x-test-admin'] === '1' && permission === 'content',
  getUsers: () => users,
  normalizeNameKey,
  broadcast: (event, data) => broadcasts.push({ event, data }),
  sendJson,
  readJsonBody,
});

// 最小 runtime：只给 db / getSession / isAdmin / normalizeNameKey，
// 用来验证模块自带的 sendJson / readJsonBody / broadcast 兜底也能跑
const minimalRuntime = createClassService({
  db,
  getSession: (req) => {
    const name = SESSIONS.get(String(req.headers['x-test-session'] || ''));
    return name ? { name } : null;
  },
  isAdmin: (req) => req.headers['x-test-admin'] === '1',
  normalizeNameKey,
});

function listen(instance) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (!url.pathname.startsWith('/api/class/')) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('not found');
        return;
      }
      instance.handleRequest(req, res, url).catch((err) => {
        console.error('handleRequest 抛错了：', err);
        if (!res.writableEnded) {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('boom');
        }
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const main = await listen(runtime);
const minimal = await listen(minimalRuntime);
const base = `http://127.0.0.1:${main.port}`;
const baseMinimal = `http://127.0.0.1:${minimal.port}`;

async function call(root, method, pathname, { session, admin, body } = {}) {
  const headers = {};
  if (session) headers['x-test-session'] = session;
  if (admin) headers['x-test-admin'] = '1';
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${root}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { status: res.status, ok: res.ok, data };
}

// ---------- 迷你测试运行器 ----------
let passed = 0;
const failures = [];

async function test(label, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${label}`);
  } catch (err) {
    failures.push({ label, err });
    console.log(`  ✗ ${label}`);
    console.log(
      String((err && err.stack) || err)
        .split('\n')
        .slice(0, 8)
        .map((line) => `      ${line}`)
        .join('\n'),
    );
  }
}

function section(title) {
  console.log(`\n${title}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function beijingDay(ms = Date.now()) {
  const shifted = new Date(ms + 8 * 60 * 60 * 1000);
  const jsDay = shifted.getUTCDay();
  return jsDay === 0 ? 7 : jsDay;
}

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

// 跨测试共享的数据
let chainA = null; // 张三发起的接龙（名额 3）
let suggestionId = null; // 张三提交的第一条建议

// ============================================================
section('一、未登录一律 401');
// ============================================================

await test('POST /api/class/chains 未登录 → 401 {error:"请先登录"}', async () => {
  const r = await call(base, 'POST', '/api/class/chains', { body: { title: '未登录也想发起' } });
  assert.equal(r.status, 401);
  assert.deepEqual(r.data, { error: '请先登录' });
});

await test('POST /api/class/chains/:id/join 未登录 → 401', async () => {
  const r = await call(base, 'POST', '/api/class/chains/whatever/join', { body: {} });
  assert.equal(r.status, 401);
  assert.equal(r.data.error, '请先登录');
});

await test('POST /api/class/suggestions 未登录 → 401', async () => {
  const r = await call(base, 'POST', '/api/class/suggestions', { body: { content: '没登录也想提建议。' } });
  assert.equal(r.status, 401);
  assert.equal(r.data.error, '请先登录');
});

await test('GET /api/class/suggestions 未登录 → 401', async () => {
  const r = await call(base, 'GET', '/api/class/suggestions');
  assert.equal(r.status, 401);
  assert.equal(r.data.error, '请先登录');
});

await test('PUT /api/class/timetable 未登录 → 401', async () => {
  const r = await call(base, 'PUT', '/api/class/timetable', { body: { days: [] } });
  assert.equal(r.status, 401);
  assert.equal(r.data.error, '请先登录');
});

await test('POST /api/class/suggestions/:id/reply 未登录 → 401', async () => {
  const r = await call(base, 'POST', '/api/class/suggestions/1/reply', { body: { status: 'done', reply: 'x' } });
  assert.equal(r.status, 401);
  assert.equal(r.data.error, '请先登录');
});

await test('DELETE /api/class/suggestions/:id 未登录 → 401', async () => {
  const r = await call(base, 'DELETE', '/api/class/suggestions/1');
  assert.equal(r.status, 401);
});

await test('不存在的接口 → 404（中文提示）', async () => {
  const r = await call(base, 'GET', '/api/class/nope');
  assert.equal(r.status, 404);
  assert.equal(r.data.error, '接口不存在');
});

// ============================================================
section('二、接龙报名：创建与校验');
// ============================================================

await test('登录学生发起接龙成功，返回 {ok:true, chain}', async () => {
  const r = await call(base, 'POST', '/api/class/chains', {
    session: 't-zhang',
    body: { title: '周五秋游报名', note: '周五下午 1 点校门口集合，记得带水。', capacity: 3 },
  });
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
  chainA = r.data.chain;
  assert.ok(chainA && typeof chainA.id === 'string' && chainA.id.length > 0);
  assert.equal(chainA.title, '周五秋游报名');
  assert.equal(chainA.note, '周五下午 1 点校门口集合，记得带水。');
  assert.equal(chainA.capacity, 3);
  assert.equal(chainA.count, 0);
  assert.equal(chainA.joined, false);
  assert.equal(chainA.closed, false);
  assert.equal(chainA.closeAt, null);
  assert.equal(chainA.createdBy, '张三');
  assert.ok(chainA.createdAt);
  assert.deepEqual(chainA.signups, []);
  assert.deepEqual(chainA.preview, []);
  assert.ok(Array.isArray(r.data.chain.signups));
});

await test('创建校验：标题 / 说明 / 名额 / 截止时间的非法输入都是 400', async () => {
  const cases = [
    { body: { title: '' }, why: '空标题' },
    { body: { title: '   ' }, why: '只有空格的标题' },
    { body: { title: '字'.repeat(61) }, why: '标题 61 字' },
    { body: { title: '说明太长', note: '字'.repeat(501) }, why: '说明 501 字' },
    { body: { title: '名额为零', capacity: 0 }, why: 'capacity=0' },
    { body: { title: '名额超限', capacity: 201 }, why: 'capacity=201' },
    { body: { title: '名额小数', capacity: 1.5 }, why: 'capacity=1.5' },
    { body: { title: '名额乱写', capacity: 'abc' }, why: 'capacity="abc"' },
    { body: { title: '时间乱写', closeAt: '明天下午' }, why: 'closeAt 不是时间' },
    { body: {}, why: '完全没有 title' },
  ];
  for (const item of cases) {
    const r = await call(base, 'POST', '/api/class/chains', { session: 't-zhao', body: item.body });
    assert.equal(r.status, 400, `${item.why} 应该 400，实际 ${r.status}：${JSON.stringify(r.data)}`);
    assert.ok(r.data && typeof r.data.error === 'string' && r.data.error.length > 0, `${item.why} 要有中文错误信息`);
    assert.ok(!r.data.ok);
  }
  // 上面这些校验失败都不应该占用「10 分钟 5 个」的额度：赵六此时应该还能正常发起
  const ok = await call(base, 'POST', '/api/class/chains', { session: 't-zhao', body: { title: '赵六的合规接龙' } });
  assert.equal(ok.status, 200);
});

await test('GET /api/class/chains 返回列表（含加入状态、人数、前几名、位置列表）', async () => {
  const r = await call(base, 'GET', '/api/class/chains', { session: 't-li' });
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
  assert.ok(Array.isArray(r.data.chains));
  const found = r.data.chains.find((c) => c.id === chainA.id);
  assert.ok(found, '列表里应该能找到刚发起的接龙');
  assert.equal(found.title, '周五秋游报名');
  assert.equal(found.joined, false, '李四还没报名');
  assert.equal(found.count, 0);
  assert.equal(found.capacity, 3);
  assert.equal(found.closed, false);
  assert.equal(found.createdBy, '张三');
  assert.ok(Array.isArray(found.signups));
  assert.ok(Array.isArray(found.preview));
  assert.equal(found.isOwner, false);
  assert.equal(found.canManage, false);
});

await test('未登录也能看接龙列表（joined 恒为 false）', async () => {
  const r = await call(base, 'GET', '/api/class/chains');
  assert.equal(r.status, 200);
  const found = r.data.chains.find((c) => c.id === chainA.id);
  assert.ok(found);
  assert.equal(found.joined, false);
});

// ============================================================
section('三、接龙报名：报名 / 重复报名 / 满员 / 取消 / 关闭 / 删除');
// ============================================================

await test('李四报名成功：position 从 1 开始，joined=true', async () => {
  const r = await call(base, 'POST', `/api/class/chains/${chainA.id}/join`, { session: 't-li', body: {} });
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
  const chain = r.data.chain;
  assert.equal(chain.count, 1);
  assert.equal(chain.joined, true);
  assert.equal(chain.signups.length, 1);
  assert.equal(chain.signups[0].position, 1);
  assert.equal(chain.signups[0].name, '李四');
  assert.equal(chain.signups[0].mine, true);
  assert.deepEqual(chain.preview, ['李四']);
});

await test('张三（发起人本人）也能报名，排在第 2 位', async () => {
  const r = await call(base, 'POST', `/api/class/chains/${chainA.id}/join`, { session: 't-zhang', body: {} });
  assert.equal(r.status, 200);
  const chain = r.data.chain;
  assert.equal(chain.count, 2);
  assert.deepEqual(chain.signups.map((s) => [s.position, s.name]), [[1, '李四'], [2, '张三']]);
  assert.equal(chain.joined, true);
  assert.equal(chain.isOwner, true);
  assert.equal(chain.canManage, true);
});

await test('同一个人重复报名 → 409', async () => {
  const r = await call(base, 'POST', `/api/class/chains/${chainA.id}/join`, { session: 't-li', body: {} });
  assert.equal(r.status, 409);
  assert.ok(r.data.error.includes('已经报过名'));
  // 人数没有变多
  const list = await call(base, 'GET', '/api/class/chains', { session: 't-li' });
  assert.equal(list.data.chains.find((c) => c.id === chainA.id).count, 2);
});

await test('取消报名：人数减一，joined 变 false；再取消 → 404', async () => {
  const r = await call(base, 'POST', `/api/class/chains/${chainA.id}/leave`, { session: 't-li', body: {} });
  assert.equal(r.status, 200);
  assert.equal(r.data.chain.count, 1);
  assert.equal(r.data.chain.joined, false);
  assert.deepEqual(r.data.chain.signups.map((s) => s.name), ['张三']);

  const again = await call(base, 'POST', `/api/class/chains/${chainA.id}/leave`, { session: 't-li', body: {} });
  assert.equal(again.status, 404);
  assert.ok(again.data.error.includes('还没有报名'));
});

await test('取消后序号重排：王五报名后变成第 2 位', async () => {
  const r = await call(base, 'POST', `/api/class/chains/${chainA.id}/join`, { session: 't-wang', body: {} });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.chain.signups.map((s) => [s.position, s.name]), [[1, '张三'], [2, '王五']]);
  assert.equal(r.data.chain.full, false);
});

await test('满员后（3/3）其他人报名 → 409，发起人关闭 → 409，重新打开后仍满员', async () => {
  const third = await call(base, 'POST', `/api/class/chains/${chainA.id}/join`, { session: 't-zhao', body: {} });
  assert.equal(third.status, 200);
  assert.equal(third.data.chain.count, 3);
  assert.equal(third.data.chain.full, true);
  assert.equal(third.data.chain.remaining, 0);

  const overflow = await call(base, 'POST', `/api/class/chains/${chainA.id}/join`, { session: 't-li', body: {} });
  assert.equal(overflow.status, 409);
  assert.ok(overflow.data.error.includes('满了'), `实际：${overflow.data.error}`);
  const after = await call(base, 'GET', `/api/class/chains`, { session: 't-li' });
  assert.equal(after.data.chains.find((c) => c.id === chainA.id).count, 3, '不能超员');

  // 发起人关闭接龙
  const closed = await call(base, 'POST', `/api/class/chains/${chainA.id}/close`, { session: 't-zhang', body: { closed: true } });
  assert.equal(closed.status, 200);
  assert.equal(closed.data.chain.closed, true);
  assert.equal(closed.data.chain.manuallyClosed, true);

  // 关闭后不能报名（错误信息先说「关闭」）
  const blocked = await call(base, 'POST', `/api/class/chains/${chainA.id}/join`, { session: 't-li', body: {} });
  assert.equal(blocked.status, 409);
  assert.ok(blocked.data.error.includes('关闭'), `实际：${blocked.data.error}`);

  // 非发起人不能关闭
  const forbidden = await call(base, 'POST', `/api/class/chains/${chainA.id}/close`, { session: 't-wang', body: { closed: false } });
  assert.equal(forbidden.status, 403);

  // 管理员（只有管理员身份、没有学生 session）可以重新打开
  const reopened = await call(base, 'POST', `/api/class/chains/${chainA.id}/close`, { admin: true, body: { closed: false } });
  assert.equal(reopened.status, 200);
  assert.equal(reopened.data.chain.closed, false);
});

await test('关闭状态下的空位也不能报名；重新打开后可以', async () => {
  // 赵六退出，腾出一个名额；再关闭；李四报名应该 409（因为关闭）
  const left = await call(base, 'POST', `/api/class/chains/${chainA.id}/leave`, { session: 't-zhao', body: {} });
  assert.equal(left.status, 200);
  assert.equal(left.data.chain.count, 2);
  assert.equal(left.data.chain.full, false);

  await call(base, 'POST', `/api/class/chains/${chainA.id}/close`, { session: 't-zhang', body: { closed: true } });
  const blocked = await call(base, 'POST', `/api/class/chains/${chainA.id}/join`, { session: 't-li', body: {} });
  assert.equal(blocked.status, 409);
  assert.ok(blocked.data.error.includes('关闭'));

  await call(base, 'POST', `/api/class/chains/${chainA.id}/close`, { session: 't-zhang', body: { closed: false } });
  const back = await call(base, 'POST', `/api/class/chains/${chainA.id}/join`, { session: 't-li', body: {} });
  assert.equal(back.status, 200);
  assert.equal(back.data.chain.count, 3);
});

await test('截止时间已过的接龙不能再报名（closeAt 生效）', async () => {
  const created = await call(base, 'POST', '/api/class/chains', {
    session: 't-li',
    body: { title: '已经截止的接龙', closeAt: new Date(Date.now() - 60_000).toISOString() },
  });
  assert.equal(created.status, 200);
  assert.equal(created.data.chain.closed, true);
  assert.equal(created.data.chain.expired, true);
  const r = await call(base, 'POST', `/api/class/chains/${created.data.chain.id}/join`, { session: 't-wang', body: {} });
  assert.equal(r.status, 409);
  assert.ok(r.data.error.includes('关闭'));
  await call(base, 'DELETE', `/api/class/chains/${created.data.chain.id}`, { session: 't-li' });
});

await test('只有发起人或管理员可以删除：李四 403，张三 200，连带报名一起删掉', async () => {
  const forbidden = await call(base, 'DELETE', `/api/class/chains/${chainA.id}`, { session: 't-li' });
  assert.equal(forbidden.status, 403);

  const signupsBefore = db.prepare('SELECT COUNT(*) AS c FROM class_chain_signups WHERE chain_id = ?').get(chainA.id).c;
  assert.equal(Number(signupsBefore), 3);

  const ok = await call(base, 'DELETE', `/api/class/chains/${chainA.id}`, { session: 't-zhang' });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.ok, true);

  const list = await call(base, 'GET', '/api/class/chains', { session: 't-zhang' });
  assert.equal(list.data.chains.some((c) => c.id === chainA.id), false, '删除后列表里不该再有它');

  const signupsAfter = db.prepare('SELECT COUNT(*) AS c FROM class_chain_signups WHERE chain_id = ?').get(chainA.id).c;
  assert.equal(Number(signupsAfter), 0, '报名记录要一起删掉');

  const again = await call(base, 'DELETE', `/api/class/chains/${chainA.id}`, { session: 't-zhang' });
  assert.equal(again.status, 404);
});

await test('管理员可以删除任何人的接龙', async () => {
  const created = await call(base, 'POST', '/api/class/chains', { session: 't-wang', body: { title: '管理员要删的接龙' } });
  assert.equal(created.status, 200);
  const r = await call(base, 'DELETE', `/api/class/chains/${created.data.chain.id}`, { admin: true });
  assert.equal(r.status, 200);
});

await test('排序：未关闭的排在前面，其余按创建时间倒序', async () => {
  const first = await call(base, 'POST', '/api/class/chains', { session: 't-sun', body: { title: '排序测试 A：先发、稍后关闭' } });
  assert.equal(first.status, 200);
  await sleep(4);
  const second = await call(base, 'POST', '/api/class/chains', { session: 't-sun', body: { title: '排序测试 B：中间发、保持开放' } });
  assert.equal(second.status, 200);
  await sleep(4);
  const third = await call(base, 'POST', '/api/class/chains', { session: 't-sun', body: { title: '排序测试 C：最后发、保持开放' } });
  assert.equal(third.status, 200);
  const closed = await call(base, 'POST', `/api/class/chains/${first.data.chain.id}/close`, { session: 't-sun', body: { closed: true } });
  assert.equal(closed.status, 200);

  const r = await call(base, 'GET', '/api/class/chains', { session: 't-li' });
  const chains = r.data.chains;
  assert.ok(chains.length >= 3);
  let seenClosed = false;
  let prevCreated = Infinity;
  for (const chain of chains) {
    if (chain.closed) {
      seenClosed = true;
    } else {
      assert.equal(seenClosed, false, '未关闭的接龙应该排在已关闭的前面');
      const created = Date.parse(chain.createdAt);
      assert.ok(created <= prevCreated, '未关闭的接龙要按创建时间倒序');
      prevCreated = created;
    }
  }
  assert.ok(chains.length <= 50, '最多返回 50 个');

  const indexOf = (id) => chains.findIndex((c) => c.id === id);
  assert.ok(indexOf(third.data.chain.id) >= 0 && indexOf(second.data.chain.id) >= 0 && indexOf(first.data.chain.id) >= 0);
  assert.ok(indexOf(third.data.chain.id) < indexOf(second.data.chain.id), '后发的未关闭接龙应排在前面');
  assert.ok(indexOf(second.data.chain.id) < indexOf(first.data.chain.id), '已关闭的接龙应排在未关闭的后面');
});

// ============================================================
section('四、接龙报名：限流与同名标题');
// ============================================================

await test('每个账号 10 分钟最多发起 5 个接龙，第 6 个 → 429', async () => {
  for (let i = 1; i <= 5; i += 1) {
    const r = await call(base, 'POST', '/api/class/chains', { session: 't-qian', body: { title: `限流测试接龙 ${i}` } });
    assert.equal(r.status, 200, `第 ${i} 个应该成功：${JSON.stringify(r.data)}`);
  }
  const sixth = await call(base, 'POST', '/api/class/chains', { session: 't-qian', body: { title: '限流测试接龙 6' } });
  assert.equal(sixth.status, 429);
  assert.ok(sixth.data.error.includes('频繁'));
  // 别的账号不受影响
  const other = await call(base, 'POST', '/api/class/chains', { session: 't-zhou', body: { title: '另一个账号不受限流影响' } });
  assert.equal(other.status, 200);
});

await test('同一标题 1 小时内不能重复 → 409', async () => {
  const dup = await call(base, 'POST', '/api/class/chains', { session: 't-zhou', body: { title: '限流测试接龙 1' } });
  assert.equal(dup.status, 409);
  assert.ok(dup.data.error.includes('同名'));
  // 换个标题就行
  const fresh = await call(base, 'POST', '/api/class/chains', { session: 't-zhou', body: { title: '换个标题就能发了' } });
  assert.equal(fresh.status, 200);
});

await test('发起 / 报名 / 关闭 会触发 broadcast（主智能体传了 broadcast 的情况下）', async () => {
  assert.ok(broadcasts.some((item) => item.event === 'class:chains' && item.data.action === 'created'));
  assert.ok(broadcasts.some((item) => item.event === 'class:chains' && item.data.action === 'joined'));
  assert.ok(broadcasts.some((item) => item.event === 'class:chains' && item.data.action === 'closed'));
  // 广播里不应该带任何匿名建议的提交者信息
  assert.ok(broadcasts.every((item) => !JSON.stringify(item.data).includes('张三')));
});

// ============================================================
section('五、班级课表');
// ============================================================

await test('没有保存过时返回默认结构：7 天，周一到周五各 8 节空课，周末为空', async () => {
  const r = await call(base, 'GET', '/api/class/timetable');
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
  assert.equal(r.data.days.length, 7);
  assert.deepEqual(r.data.days.map((d) => d.day), [1, 2, 3, 4, 5, 6, 7]);
  for (const day of r.data.days.slice(0, 5)) {
    assert.equal(day.periods.length, 8, `星期 ${day.day} 默认 8 节`);
    assert.deepEqual(day.periods.map((p) => p.index), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.ok(day.periods.every((p) => p.subject === '' && p.note === ''));
  }
  assert.deepEqual(r.data.days[5].periods, [], '周六默认空');
  assert.deepEqual(r.data.days[6].periods, [], '周日默认空');
  assert.equal(r.data.updatedAt, null);
  assert.equal(r.data.updatedBy, '');
});

await test('普通登录学生保存课表 → 403', async () => {
  const r = await call(base, 'PUT', '/api/class/timetable', { session: 't-li', body: { days: [] } });
  assert.equal(r.status, 403);
  assert.ok(r.data.error.includes('管理员'));
});

await test('管理员保存课表：非法数据都是 400', async () => {
  const bad = [
    { days: 'not-an-array' },
    { days: Array.from({ length: 8 }, (_, i) => ({ day: i + 1, periods: [] })) },
    { days: [{ day: 0, periods: [] }] },
    { days: [{ day: 8, periods: [] }] },
    { days: [{ day: 1, periods: Array.from({ length: 13 }, (_, i) => ({ index: i + 1, subject: '' })) }] },
    { days: [{ day: 1, periods: [{ index: 1, subject: '字'.repeat(31) }] }] },
    { days: [{ day: 1, periods: [{ index: 1, subject: '语文', note: '字'.repeat(31) }] }] },
    { days: [{ day: 1, periods: [{ index: 99, subject: '语文' }] }] },
    { days: [{ day: 1, periods: [] }, { day: 1, periods: [] }] },
  ];
  for (const body of bad) {
    const r = await call(base, 'PUT', '/api/class/timetable', { admin: true, body });
    assert.equal(r.status, 400, `应该 400：${JSON.stringify(body).slice(0, 80)} → ${r.status}`);
    assert.ok(typeof r.data.error === 'string' && r.data.error.length > 0);
  }
  // 校验失败不应该把课表写坏
  const still = await call(base, 'GET', '/api/class/timetable');
  assert.equal(still.data.updatedAt, null);
});

let savedDays = null;

await test('管理员保存课表成功：写入 updatedAt / updatedBy，GET 读得到', async () => {
  const todayDay = beijingDay();
  const days = [];
  for (let day = 1; day <= 7; day += 1) {
    const periods = [];
    for (let i = 1; i <= 8; i += 1) periods.push({ index: i, subject: '', note: '' });
    days.push({ day, periods });
  }
  days[0].periods[0] = { index: 1, subject: '语文', note: '早读' };
  days[0].periods[1] = { index: 2, subject: '数学', note: '' };
  days[todayDay - 1].periods[2] = { index: 3, subject: '今日测试课', note: '自习' };
  savedDays = days;

  const r = await call(base, 'PUT', '/api/class/timetable', { admin: true, body: { days } });
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
  assert.ok(r.data.updatedAt && Number.isFinite(Date.parse(r.data.updatedAt)));
  assert.equal(r.data.updatedBy, '管理员');
  assert.equal(r.data.days.length, 7);

  const got = await call(base, 'GET', '/api/class/timetable');
  assert.equal(got.status, 200);
  assert.equal(got.data.updatedAt, r.data.updatedAt);
  assert.equal(got.data.updatedBy, '管理员');
  const monday = got.data.days.find((d) => d.day === 1);
  assert.equal(monday.periods.length, 8);
  assert.equal(monday.periods[0].subject, '语文');
  assert.equal(monday.periods[0].note, '早读');
  assert.equal(monday.periods[1].subject, '数学');
  assert.equal(monday.periods[2].subject, '');
});

await test('POST /api/class/timetable 与 PUT 等价', async () => {
  const r = await call(base, 'POST', '/api/class/timetable', { admin: true, body: { days: savedDays } });
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
});

await test('GET /api/class/timetable/today：按北京时间返回星期几和当天课程', async () => {
  const r = await call(base, 'GET', '/api/class/timetable/today');
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
  const day = beijingDay();
  assert.equal(r.data.day, day);
  assert.equal(r.data.weekday, WEEKDAY_LABELS[day - 1]);
  assert.match(r.data.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(r.data.periods.some((p) => p.subject === '今日测试课'), '今天的课表里应有刚保存的「今日测试课」');
  assert.ok(r.data.periods.every((p) => String(p.subject).trim().length > 0), '只返回有课的节次');
});

await test('管理员登录（带学生 session）保存时，updatedBy 记的是学生名字', async () => {
  const r = await call(base, 'PUT', '/api/class/timetable', { admin: true, session: 't-zhang', body: { days: savedDays } });
  assert.equal(r.status, 200);
  assert.equal(r.data.updatedBy, '张三');
  const got = await call(base, 'GET', '/api/class/timetable');
  assert.equal(got.data.updatedBy, '张三');
});

// ============================================================
section('六、匿名建议箱');
// ============================================================

await test('登录学生提交建议：只返回编号，不含任何提交者信息', async () => {
  const r = await call(base, 'POST', '/api/class/suggestions', {
    session: 't-zhang',
    body: { content: '希望周五多一节自习课，可以留给我们写作业。', category: 'study' },
  });
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
  suggestionId = r.data.id;
  assert.ok(Number.isInteger(suggestionId) && suggestionId > 0);
  assert.equal(r.data.status, 'new');
  assert.ok(r.data.createdAt);
  const text = JSON.stringify(r.data);
  assert.ok(!text.includes('张三'));
  assert.ok(!('name' in r.data) && !('nameKey' in r.data) && !('author' in r.data) && !('joined' in r.data));
  assert.deepEqual(Object.keys(r.data).sort(), ['createdAt', 'id', 'ok', 'status']);
});

await test('匿名：class_suggestions 没有身份列，所有列值里也找不到提交者姓名', async () => {
  const columns = db.prepare('PRAGMA table_info(class_suggestions)').all().map((c) => c.name);
  for (const column of columns) {
    assert.ok(
      !/name_key|namekey|submitter|author|sender|user|account|uid|openid/i.test(column),
      `class_suggestions 不应该有身份列：${column}`,
    );
  }
  const rows = db.prepare('SELECT * FROM class_suggestions').all();
  assert.ok(rows.length >= 1);
  const blob = JSON.stringify(rows);
  assert.ok(!blob.includes('张三'), '数据库里不能出现提交者姓名');
  assert.ok(!blob.includes(normalizeNameKey('张三')), '数据库里不能出现提交者的 nameKey');
  assert.ok(!blob.includes('t-zhang'), '数据库里不能出现会话标识');
  for (const row of rows) {
    for (const [key, value] of Object.entries(row)) {
      if (typeof value === 'string') {
        assert.ok(!value.includes('张三'), `${key} 列的值里出现了提交者姓名`);
      }
    }
  }
});

await test('匿名：anon_key 每次提交都重新随机，和账号无关，也永远不会返回给前端', async () => {
  const first = db.prepare('SELECT id, anon_key FROM class_suggestions WHERE id = ?').get(suggestionId);
  const r = await call(base, 'POST', '/api/class/suggestions', {
    session: 't-zhang',
    body: { content: '再来一条，用同一个账号提交，看看那个随机值会不会一样。' },
  });
  assert.equal(r.status, 200);
  const second = db.prepare('SELECT id, anon_key FROM class_suggestions WHERE id = ?').get(r.data.id);
  assert.ok(first.anon_key && second.anon_key);
  assert.notEqual(first.anon_key, second.anon_key, 'anon_key 应该每次随机');
  assert.ok(!first.anon_key.includes(normalizeNameKey('张三')));
  assert.ok(!second.anon_key.includes(normalizeNameKey('张三')));
  assert.ok(first.anon_key.length >= 16);

  const adminList = await call(base, 'GET', '/api/class/suggestions', { admin: true });
  const text = JSON.stringify(adminList.data);
  assert.ok(!text.includes(first.anon_key), '接口不能把 anon_key 吐出来');
  for (const item of adminList.data.suggestions) {
    assert.ok(!('anon_key' in item) && !('anonKey' in item), '建议对象里不应该有 anon_key 字段');
  }

  // 清理这一条，避免影响后面的限流/公开墙断言
  const del = await call(base, 'DELETE', `/api/class/suggestions/${r.data.id}`, { admin: true });
  assert.equal(del.status, 200);
});

await test('建议内容校验：太短 / 太长 / 类别不对 → 400', async () => {
  const cases = [
    { content: '太短' },
    { content: '     ' },
    { content: '字'.repeat(501) },
    { content: '内容没问题但类别不对', category: 'nonsense' },
    { category: 'study' },
  ];
  for (const body of cases) {
    const r = await call(base, 'POST', '/api/class/suggestions', { session: 't-li', body });
    assert.equal(r.status, 400, `应该 400：${JSON.stringify(body).slice(0, 40)} → ${r.status}`);
    assert.ok(typeof r.data.error === 'string' && r.data.error.length > 0);
  }
  // 5 个字刚好可以
  const ok = await call(base, 'POST', '/api/class/suggestions', { session: 't-li', body: { content: '五个字建议。' } });
  assert.equal(ok.status, 200);
  await call(base, 'DELETE', `/api/class/suggestions/${ok.data.id}`, { admin: true });
});

await test('普通学生只能看到公开墙：看不到 new 的建议（?status=new 也看不到）', async () => {
  const r = await call(base, 'GET', '/api/class/suggestions', { session: 't-li' });
  assert.equal(r.status, 200);
  assert.equal(r.data.admin, false);
  assert.equal(r.data.suggestions.some((s) => s.id === suggestionId), false, 'new 的建议不能给学生看到');

  for (const status of ['new', 'hidden']) {
    const filtered = await call(base, 'GET', `/api/class/suggestions?status=${status}`, { session: 't-li' });
    assert.equal(filtered.status, 200);
    assert.equal(filtered.data.suggestions.length, 0, `学生用 ?status=${status} 也不能偷看`);
  }
  const bad = await call(base, 'GET', '/api/class/suggestions?status=whatever', { session: 't-li' });
  assert.equal(bad.status, 400);
});

await test('管理员能看到所有建议（含 new），带状态、回复、时间', async () => {
  const r = await call(base, 'GET', '/api/class/suggestions', { admin: true });
  assert.equal(r.status, 200);
  assert.equal(r.data.admin, true);
  const item = r.data.suggestions.find((s) => s.id === suggestionId);
  assert.ok(item, '管理员应该能看到 new 的建议');
  assert.equal(item.status, 'new');
  assert.equal(item.reply, '');
  assert.equal(item.repliedAt, null);
  assert.equal(item.category, 'study');
  assert.equal(item.content, '希望周五多一节自习课，可以留给我们写作业。');
  assert.ok(item.createdAt);
  assert.ok(!('name' in item) && !('nameKey' in item) && !('anonKey' in item) && !('anon_key' in item));
  assert.equal(r.data.counts.new >= 1, true);
  assert.equal(r.data.counts.total, r.data.suggestions.length);

  const filtered = await call(base, 'GET', '/api/class/suggestions?status=new', { admin: true });
  assert.equal(filtered.status, 200);
  assert.ok(filtered.data.suggestions.length >= 1);
  assert.ok(filtered.data.suggestions.every((s) => s.status === 'new'));
});

await test('普通学生不能回复（403），管理员回复接口的参数校验（400 / 404）', async () => {
  const student = await call(base, 'POST', `/api/class/suggestions/${suggestionId}/reply`, {
    session: 't-li',
    body: { status: 'planned', reply: '我是学生' },
  });
  assert.equal(student.status, 403);
  assert.ok(student.data.error.includes('管理员'));

  const badStatus = await call(base, 'POST', `/api/class/suggestions/${suggestionId}/reply`, {
    admin: true,
    body: { status: 'nonsense', reply: 'x' },
  });
  assert.equal(badStatus.status, 400);

  const tooLong = await call(base, 'POST', `/api/class/suggestions/${suggestionId}/reply`, {
    admin: true,
    body: { status: 'planned', reply: '字'.repeat(501) },
  });
  assert.equal(tooLong.status, 400);

  const missing = await call(base, 'POST', '/api/class/suggestions/999999/reply', {
    admin: true,
    body: { status: 'planned', reply: 'x' },
  });
  assert.equal(missing.status, 404);

  const notNumber = await call(base, 'POST', '/api/class/suggestions/abc/reply', {
    admin: true,
    body: { status: 'planned', reply: 'x' },
  });
  assert.equal(notNumber.status, 404);
});

await test('管理员回复并设为 planned 后，普通学生在公开墙看得见回复', async () => {
  const r = await call(base, 'POST', `/api/class/suggestions/${suggestionId}/reply`, {
    admin: true,
    body: { status: 'planned', reply: '好，下周五起加一节自习课。' },
  });
  assert.equal(r.status, 200);
  assert.equal(r.data.suggestion.status, 'planned');
  assert.equal(r.data.suggestion.reply, '好，下周五起加一节自习课。');
  assert.ok(r.data.suggestion.repliedAt);

  const pub = await call(base, 'GET', '/api/class/suggestions', { session: 't-li' });
  const item = pub.data.suggestions.find((s) => s.id === suggestionId);
  assert.ok(item, 'planned 的建议要出现在公开墙');
  assert.equal(item.status, 'planned');
  assert.equal(item.reply, '好，下周五起加一节自习课。');
  assert.equal(pub.data.admin, false);
  assert.ok(!JSON.stringify(pub.data).includes('张三'), '公开墙不能泄露提交者');
  assert.ok(!JSON.stringify(pub.data).includes('t-zhang'));
});

await test('设为 hidden 后公开墙看不到，管理员还能看到；设为 done 又回到公开墙', async () => {
  const hidden = await call(base, 'POST', `/api/class/suggestions/${suggestionId}/reply`, {
    admin: true,
    body: { status: 'hidden', reply: '' },
  });
  assert.equal(hidden.status, 200);
  assert.equal(hidden.data.suggestion.status, 'hidden');

  const pub = await call(base, 'GET', '/api/class/suggestions', { session: 't-li' });
  assert.equal(pub.data.suggestions.some((s) => s.id === suggestionId), false, 'hidden 的建议不能出现在公开墙');

  const adminView = await call(base, 'GET', '/api/class/suggestions?status=hidden', { admin: true });
  assert.ok(adminView.data.suggestions.some((s) => s.id === suggestionId));

  const done = await call(base, 'POST', `/api/class/suggestions/${suggestionId}/reply`, {
    admin: true,
    body: { status: 'done', reply: '已经加上了，周五第八节。' },
  });
  assert.equal(done.status, 200);
  const pub2 = await call(base, 'GET', '/api/class/suggestions', { session: 't-li' });
  const item = pub2.data.suggestions.find((s) => s.id === suggestionId);
  assert.ok(item);
  assert.equal(item.status, 'done');
  assert.equal(item.reply, '已经加上了，周五第八节。');
});

await test('删除建议：学生 403，管理员 200，再删一次 404', async () => {
  const forbidden = await call(base, 'DELETE', `/api/class/suggestions/${suggestionId}`, { session: 't-li' });
  assert.equal(forbidden.status, 403);

  const ok = await call(base, 'DELETE', `/api/class/suggestions/${suggestionId}`, { admin: true });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.ok, true);

  const again = await call(base, 'DELETE', `/api/class/suggestions/${suggestionId}`, { admin: true });
  assert.equal(again.status, 404);

  const adminList = await call(base, 'GET', '/api/class/suggestions', { admin: true });
  assert.equal(adminList.data.suggestions.some((s) => s.id === suggestionId), false);
});

await test('匿名限流：同一个账号 1 小时最多 5 条，第 6 条 → 429；别的账号不受影响', async () => {
  for (let i = 1; i <= 5; i += 1) {
    const r = await call(base, 'POST', '/api/class/suggestions', {
      session: 't-wang',
      body: { content: `限流测试建议第 ${i} 条，凑够五个字。`, category: 'other' },
    });
    assert.equal(r.status, 200, `第 ${i} 条应该成功：${JSON.stringify(r.data)}`);
  }
  const sixth = await call(base, 'POST', '/api/class/suggestions', {
    session: 't-wang',
    body: { content: '第六条应该被限流拦住，不让提交。' },
  });
  assert.equal(sixth.status, 429);
  assert.ok(sixth.data.error.includes('频繁'));

  const other = await call(base, 'POST', '/api/class/suggestions', {
    session: 't-zhao',
    body: { content: '再发一条建议，应该不受前一个账号的限流影响。' },
  });
  assert.equal(other.status, 200);

  // 限流计数只在内存里：数据库里王五的那 5 条建议没有任何身份痕迹
  const rows = db.prepare('SELECT * FROM class_suggestions').all();
  assert.ok(!JSON.stringify(rows).includes('王五'));
  assert.ok(!JSON.stringify(rows).includes(normalizeNameKey('王五')));
});

// ============================================================
section('七、/api/class/admin-hint（给前端判断管理员编辑态）');
// ============================================================

await test('未登录：admin=false、me=null；学生：me 有名字、admin=false', async () => {
  const anon = await call(base, 'GET', '/api/class/admin-hint');
  assert.equal(anon.status, 200);
  assert.equal(anon.data.ok, true);
  assert.equal(anon.data.admin, false);
  assert.equal(anon.data.canManage, false);
  assert.equal(anon.data.me, null);

  const stu = await call(base, 'GET', '/api/class/admin-hint', { session: 't-li' });
  assert.equal(stu.status, 200);
  assert.equal(stu.data.admin, false);
  assert.equal(stu.data.canManage, false);
  assert.deepEqual(stu.data.me, { name: '李四' });
});

await test('管理员（只有管理员密码、没有学生 session）：admin=true、canManage=true', async () => {
  const r = await call(base, 'GET', '/api/class/admin-hint', { admin: true });
  assert.equal(r.status, 200);
  assert.equal(r.data.admin, true);
  assert.equal(r.data.canManage, true);
  assert.equal(r.data.canContent, true);
  assert.equal(r.data.me, null);
});

await test('管理员 + 学生 session 同时存在：两边都认', async () => {
  const r = await call(base, 'GET', '/api/class/admin-hint', { admin: true, session: 't-zhang' });
  assert.equal(r.data.admin, true);
  assert.deepEqual(r.data.me, { name: '张三' });
});

// ============================================================
section('八、最小 ctx（模块自带的 sendJson / readJsonBody / broadcast 兜底）');
// ============================================================

await test('不传 sendJson / readJsonBody / broadcast / adminCan / getUsers 也能正常跑', async () => {
  const list = await call(baseMinimal, 'GET', '/api/class/chains');
  assert.equal(list.status, 200);
  assert.ok(Array.isArray(list.data.chains));

  const created = await call(baseMinimal, 'POST', '/api/class/chains', {
    session: 't-li',
    body: { title: '最小 ctx 发起的接龙', note: '兜底路径也要能读请求体' },
  });
  assert.equal(created.status, 200);
  assert.equal(created.data.chain.createdBy, '李四');

  const joined = await call(baseMinimal, 'POST', `/api/class/chains/${created.data.chain.id}/join`, { session: 't-zhao', body: {} });
  assert.equal(joined.status, 200);
  assert.equal(joined.data.chain.count, 1);

  // 没有 adminCan 时，管理员判断退回 isAdmin
  const stuPut = await call(baseMinimal, 'PUT', '/api/class/timetable', { session: 't-li', body: { days: [] } });
  assert.equal(stuPut.status, 403);
  const adminPut = await call(baseMinimal, 'PUT', '/api/class/timetable', {
    admin: true,
    body: { days: [{ day: 1, periods: [{ index: 1, subject: '最小 ctx 的语文课' }] }] },
  });
  assert.equal(adminPut.status, 200);

  const suggestion = await call(baseMinimal, 'POST', '/api/class/suggestions', {
    session: 't-li',
    body: { content: '最小 ctx 下的匿名建议测试，应该能成功。' },
  });
  assert.equal(suggestion.status, 200);
  assert.ok(Number.isInteger(suggestion.data.id));

  const badBody = await fetch(`${baseMinimal}/api/class/suggestions`, {
    method: 'POST',
    headers: { 'x-test-session': 't-li', 'Content-Type': 'application/json' },
    body: '{ not json',
  });
  assert.equal(badBody.status, 400);

  const hint = await call(baseMinimal, 'GET', '/api/class/admin-hint', { admin: true });
  assert.equal(hint.data.admin, true);
});

// ============================================================
// 收尾
// ============================================================

for (const item of [main, minimal]) {
  item.server.closeAllConnections?.();
  await new Promise((resolve) => item.server.close(resolve));
}
db.close();
await rm(tempDir, { recursive: true, force: true });

console.log('');
if (failures.length) {
  console.log(`✗ ${failures.length} 项失败，${passed} 项通过：`);
  for (const item of failures) console.log(`   - ${item.label}`);
  process.exitCode = 1;
} else {
  console.log(`✓ 全部通过：${passed} 项测试`);
}
