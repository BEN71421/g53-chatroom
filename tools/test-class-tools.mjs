// 53 班级小工具（五三投票 / 随机点名 / 五三荣誉榜）的本地集成测试：
// 启动一个临时服务器 + 临时数据目录，不会读写真实 data/chatroom.db。
// 运行：node tools/test-class-tools.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tempDataDir = await mkdtemp(path.join(os.tmpdir(), 'g53-tools-test-'));
const appLogs = [];
let appProcess = null;
let passed = 0;

function pass(label) {
  passed += 1;
  console.log(`  ✓ ${label}`);
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitForHealth(baseUrl) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`服务器没有在限定时间内启动：\n${appLogs.join('')}`);
}

class TestClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookies = new Map();
  }

  cookieHeader() {
    return [...this.cookies.entries()].map(([key, value]) => `${key}=${value}`).join('; ');
  }

  async request(pathname, { method = 'GET', body, headers = {} } = {}) {
    const requestHeaders = { ...headers };
    const cookie = this.cookieHeader();
    if (cookie) requestHeaders.Cookie = cookie;
    if (body !== undefined) requestHeaders['Content-Type'] = 'application/json';
    const response = await fetch(`${this.baseUrl}${pathname}`, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
    });
    const setCookies = typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [response.headers.get('set-cookie')].filter(Boolean);
    for (const entry of setCookies) {
      const first = String(entry).split(';')[0];
      const index = first.indexOf('=');
      if (index > 0) {
        const key = first.slice(0, index).trim();
        const value = first.slice(index + 1).trim();
        if (!value || /Max-Age=0/i.test(entry)) this.cookies.delete(key);
        else this.cookies.set(key, value);
      }
    }
    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('json');
    const data = isJson ? await response.json().catch(() => ({})) : null;
    const text = isJson ? '' : await response.text();
    return { response, data, text };
  }

  async getJson(pathname, expectedStatus = 200) {
    const result = await this.request(pathname);
    assert.equal(result.response.status, expectedStatus, `${pathname} 状态码`);
    return result.data;
  }
}

async function main() {
  const appPort = await getFreePort();
  const baseUrl = `http://127.0.0.1:${appPort}`;
  const adminPassword = 'test-admin-pass-53';
  const env = {
    ...process.env,
    PORT: String(appPort),
    HOST: '127.0.0.1',
    DATA_DIR: tempDataDir,
    ADMIN_PASSWORD: adminPassword,
    AI_API_KEY: '',
    DEEPSEEK_API_KEY: '',
    GEMINI_API_KEY: '',
    GOOGLE_API_KEY: '',
    OPENROUTER_API_KEY: '',
    GROQ_API_KEY: '',
    MISTRAL_API_KEY: '',
    AI_PROVIDER: '',
    AI_API_URL: '',
    AI_MODEL: '',
    GITHUB_TOKEN: '',
    GH_TOKEN: '',
    GITHUB_REPO: '',
    GITHUB_BRANCH: '',
    RAILWAY_TOKEN: '',
    RAILWAY_API_TOKEN: '',
  };
  appProcess = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  appProcess.stdout.on('data', (chunk) => appLogs.push(String(chunk)));
  appProcess.stderr.on('data', (chunk) => appLogs.push(String(chunk)));
  await waitForHealth(baseUrl);

  const guest = new TestClient(baseUrl);
  const karl = new TestClient(baseUrl);
  const sophie = new TestClient(baseUrl);
  const benjamin = new TestClient(baseUrl);
  const admin = new TestClient(baseUrl);

  console.log('\n[1] 页面、静态资源与未登录保护');
  {
    for (const [route, pattern, js, css] of [
      ['/poll', /五三投票/, '/poll.js', '/tools.css'],
      ['/pick', /随机点名/, '/pick.js', '/tools.css'],
      ['/rank', /五三荣誉榜/, '/rank.js', '/tools.css'],
    ]) {
      const page = await guest.request(route);
      assert.equal(page.response.status, 200, `${route} 页面`);
      assert.match(page.text, pattern);
      assert.equal((await guest.request(`${route}/`)).response.status, 302, `${route}/ 应跳转`);
      assert.equal((await guest.request(js)).response.status, 200, `${js} 可访问`);
      assert.equal((await guest.request(css)).response.status, 200, `${css} 可访问`);
    }
    const home = await guest.request('/apps');
    assert.match(home.text, /href="\/poll"/);
    assert.match(home.text, /href="\/pick"/);
    assert.match(home.text, /href="\/rank"/);
    assert.equal((await guest.request('/api/polls')).response.status, 401);
    assert.equal((await guest.request('/api/leaderboard')).response.status, 401);
    assert.equal((await guest.request('/api/polls', { method: 'POST', body: { question: 'x', options: ['a', 'b'] } })).response.status, 401);
    pass('三个新页面、样式和脚本都能打开，应用中心有入口，未登录接口返回 401');
  }

  console.log('\n[2] 学生注册与五三投票');
  {
    let res = await karl.request('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Karl', password: 'karl-pass-123', confirmPassword: 'karl-pass-123', role: 'user' },
    });
    assert.equal(res.response.status, 201, JSON.stringify(res.data));
    res = await sophie.request('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Sophie', password: 'sophie-pass-123', confirmPassword: 'sophie-pass-123', role: 'user' },
    });
    assert.equal(res.response.status, 201, JSON.stringify(res.data));
    res = await benjamin.request('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Benjamin', password: 'ben-pass-123', confirmPassword: 'ben-pass-123', role: 'admin' },
    });
    assert.equal(res.response.status, 201, JSON.stringify(res.data));

    let list = await karl.getJson('/api/polls');
    assert.deepEqual(list.polls, []);

    assert.equal((await karl.request('/api/polls', { method: 'POST', body: { question: '', options: ['A', 'B'] } })).response.status, 400);
    assert.equal((await karl.request('/api/polls', { method: 'POST', body: { question: '只有一项', options: ['A'] } })).response.status, 400);
    assert.equal((await karl.request('/api/polls', { method: 'POST', body: { question: '重复选项', options: ['A', 'a'] } })).response.status, 400);
    assert.equal((await karl.request('/api/polls', { method: 'POST', body: { question: '太多选项', options: ['1', '2', '3', '4', '5', '6', '7', '8', '9'] } })).response.status, 400);
    assert.equal((await karl.request('/api/polls', { method: 'POST', body: { question: '问'.repeat(121), options: ['A', 'B'] } })).response.status, 400);

    const created = await karl.request('/api/polls', {
      method: 'POST',
      body: { question: '周五班级活动去哪里？', options: ['操场', '图书馆', '教室'] },
    });
    assert.equal(created.response.status, 201, JSON.stringify(created.data));
    const poll = created.data.poll;
    assert.equal(poll.question, '周五班级活动去哪里？');
    assert.equal(poll.options.length, 3);
    assert.equal(poll.totalVotes, 0);
    assert.equal(poll.myVote, -1);
    assert.equal(poll.closed, false);
    assert.equal(poll.canManage, true);
    assert.equal(poll.createdBy, 'Karl');

    list = await sophie.getJson('/api/polls');
    assert.equal(list.polls.length, 1);
    assert.equal(list.polls[0].canManage, false, '其他同学不能管理别人的投票');

    let voted = await sophie.request(`/api/polls/${poll.id}/vote`, { method: 'POST', body: { option: 1 } });
    assert.equal(voted.response.status, 200, JSON.stringify(voted.data));
    assert.equal(voted.data.poll.totalVotes, 1);
    assert.equal(voted.data.poll.options[1].votes, 1);
    assert.equal(voted.data.poll.myVote, 1);

    let asKarl = await karl.getJson('/api/polls');
    assert.equal(asKarl.polls[0].totalVotes, 1);
    assert.equal(asKarl.polls[0].myVote, -1, '别人投票不算我的票');

    voted = await karl.request(`/api/polls/${poll.id}/vote`, { method: 'POST', body: { option: 0 } });
    assert.equal(voted.data.poll.totalVotes, 2);
    assert.equal(voted.data.poll.myVote, 0);
    assert.equal(voted.data.poll.options[0].votes, 1);
    assert.equal(voted.data.poll.options[1].votes, 1);

    voted = await karl.request(`/api/polls/${poll.id}/vote`, { method: 'POST', body: { option: 2 } });
    assert.equal(voted.data.poll.totalVotes, 2, '改选不会增加总票数');
    assert.equal(voted.data.poll.myVote, 2);
    assert.equal(voted.data.poll.options[0].votes, 0, '改选后旧选项减一票');
    assert.equal(voted.data.poll.options[2].votes, 1);

    assert.equal((await karl.request(`/api/polls/${poll.id}/vote`, { method: 'POST', body: { option: 99 } })).response.status, 400);
    assert.equal((await sophie.request(`/api/polls/${poll.id}/close`, { method: 'POST', body: {} })).response.status, 403);

    let closed = await karl.request(`/api/polls/${poll.id}/close`, { method: 'POST', body: {} });
    assert.equal(closed.response.status, 200, JSON.stringify(closed.data));
    assert.equal(closed.data.poll.closed, true);
    assert.equal(closed.data.poll.closedBy, 'Karl');
    assert.equal((await sophie.request(`/api/polls/${poll.id}/vote`, { method: 'POST', body: { option: 0 } })).response.status, 400, '结束后不能投票');

    const reopened = await karl.request(`/api/polls/${poll.id}/reopen`, { method: 'POST', body: {} });
    assert.equal(reopened.response.status, 200);
    assert.equal(reopened.data.poll.closed, false);
    assert.equal((await karl.request(`/api/polls/${poll.id}/close`, { method: 'POST', body: {} })).response.status, 200);

    const adminClose = await benjamin.request(`/api/polls/${poll.id}/reopen`, { method: 'POST', body: {} });
    assert.equal(adminClose.response.status, 200, '管理员账号可以重新开放别人的投票');
    const removed = await benjamin.request(`/api/polls/${poll.id}`, { method: 'DELETE' });
    assert.equal(removed.response.status, 200);
    list = await karl.getJson('/api/polls');
    assert.deepEqual(list.polls, []);

    const db = new DatabaseSync(path.join(tempDataDir, 'chatroom.db'), { readOnly: true });
    const leftoverVotes = db.prepare('SELECT COUNT(*) AS n FROM poll_votes').get().n;
    db.close();
    assert.equal(Number(leftoverVotes), 0, '删除投票时应一起删掉它的票');
    pass('发起、列表、投票、改选、结束、重新开放、管理员管理与删除全部正常');
  }

  console.log('\n[3] 发起频率保护');
  {
    const ids = [];
    for (let i = 0; i < 5; i += 1) {
      const res = await sophie.request('/api/polls', {
        method: 'POST',
        body: { question: `测试投票 ${i + 1}`, options: ['是', '否'] },
      });
      assert.equal(res.response.status, 201, JSON.stringify(res.data));
      ids.push(res.data.poll.id);
    }
    const blocked = await sophie.request('/api/polls', { method: 'POST', body: { question: '第六个', options: ['是', '否'] } });
    assert.equal(blocked.response.status, 429);
    for (const id of ids) {
      assert.equal((await sophie.request(`/api/polls/${id}`, { method: 'DELETE' })).response.status, 200);
    }
    assert.equal((await sophie.getJson('/api/polls')).polls.length, 0);
    pass('同一同学 10 分钟内最多发起 5 个投票');
  }

  console.log('\n[4] 五三荣誉榜');
  {
    const login = await admin.request('/api/admin/login', { method: 'POST', body: { password: adminPassword } });
    assert.equal(login.response.status, 200, JSON.stringify(login.data));
    const wallet = await admin.request('/api/admin/action', {
      method: 'POST',
      body: { action: 'setUserWallet', name: 'Sophie', coins: 520, tier: 'gold' },
    });
    assert.equal(wallet.response.status, 200, JSON.stringify(wallet.data));

    const board = await karl.getJson('/api/leaderboard');
    assert.equal(board.ok, true);
    assert.equal(board.ranking.length, 3);
    assert.equal(board.ranking[0].name, 'Sophie');
    assert.equal(board.ranking[0].coins, 520);
    assert.equal(board.ranking[0].tier, 'gold');
    assert.equal(board.ranking[0].rank, 1);
    assert.equal(board.ranking[0].isMe, false);
    assert.ok(board.me, '应返回当前登录同学的排名');
    assert.equal(board.me.name, 'Karl');
    assert.equal(board.me.isMe, true);
    assert.ok(board.me.rank >= 2);
    assert.equal(board.stats.students, 3);
    assert.equal(board.stats.vipCount, 1);
    assert.equal(board.stats.totalCoins, board.ranking.reduce((sum, row) => sum + row.coins, 0));
    for (let i = 1; i < board.ranking.length; i += 1) {
      assert.ok(board.ranking[i - 1].coins >= board.ranking[i].coins, '排行榜按五三币从多到少排序');
    }

    const members = await karl.getJson('/api/members');
    assert.ok(Array.isArray(members.members) && members.members.length >= 3);
    const me = members.members.find((member) => member.name === 'Karl');
    assert.ok(me && me.registered === true, '随机点名使用的名单接口能识别已经注册的同学');
    pass('荣誉榜按五三币排序，返回我的排名、统计和 VIP 信息；名单接口正常');
  }

  console.log(`\n全部通过：${passed} 组集成检查 ✅`);
}

try {
  await main();
} catch (error) {
  console.error('\n测试失败：', error?.stack || error);
  if (appLogs.length) console.error('\n--- 服务器日志 ---\n' + appLogs.join(''));
  process.exitCode = 1;
} finally {
  if (appProcess) {
    try { appProcess.kill(); } catch { /* ignore */ }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  try { await rm(tempDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
}
