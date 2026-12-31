// 注册保护（开放注册 / 注册口令 / 管理员审批）的本地集成测试。
// 启动一个临时服务器 + 临时数据目录，不会读写真实 data/chatroom.db。
// 运行：node tools/test-signup-guard.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tempDataDir = await mkdtemp(path.join(os.tmpdir(), 'g53-signup-test-'));
const appLogs = [];
let appProcess = null;
let passed = 0;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
    await sleep(150);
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

  hasCookie(name) {
    return this.cookies.has(name);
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
    const data = contentType.includes('json') ? await response.json().catch(() => ({})) : null;
    return { response, data };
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
  const admin = new TestClient(baseUrl);

  console.log('\n[1] 默认开放注册与公共配置接口');
  {
    const info = await guest.getJson('/api/signup-info');
    assert.equal(info.mode, 'open');
    assert.equal(info.requiresCode, false);
    assert.equal(info.requiresApproval, false);
    const page = await guest.request('/');
    assert.equal(page.response.status, 200);
    const text = await (await fetch(baseUrl + '/')).text();
    for (const id of ['signupCodeField', 'signupCode', 'signupPolicyNote', 'signupSuccess']) {
      assert.match(text, new RegExp(`id="${id}"`), `首页应有 #${id}`);
    }
    const openSignup = new TestClient(baseUrl);
    const openRes = await openSignup.request('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Karl', password: 'karl-pass-123', confirmPassword: 'karl-pass-123', role: 'user' },
    });
    assert.equal(openRes.response.status, 201, JSON.stringify(openRes.data));
    assert.equal(openRes.data.ok, true);
    assert.equal(openSignup.hasCookie('g53_session'), true);
    const adminLogin = await admin.request('/api/admin/login', { method: 'POST', body: { password: adminPassword } });
    assert.equal(adminLogin.response.status, 200);
    assert.equal(admin.hasCookie('g53_admin'), true);
    pass('默认仍是原来的开放注册；首页有注册口令和提示元素；管理员能正常登录后台');
  }

  console.log('\n[2] 需要注册口令');
  {
    let res = await admin.request('/api/admin/action', { method: 'POST', body: { action: 'setSignupPolicy', mode: 'code', code: 'wushan-2026' } });
    assert.equal(res.response.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.state.signupPolicy.mode, 'code');
    assert.equal(res.data.state.signupPolicy.code, 'wushan-2026');
    assert.equal((await guest.getJson('/api/signup-info')).requiresCode, true);
    assert.equal((await admin.request('/api/admin/action', { method: 'POST', body: { action: 'setSignupPolicy', mode: 'weird' } })).response.status, 400);
    assert.equal((await admin.request('/api/admin/action', { method: 'POST', body: { action: 'setSignupPolicy', mode: 'code', code: '' } })).response.status, 400);
    assert.equal((await admin.request('/api/admin/action', { method: 'POST', body: { action: 'setSignupPolicy', mode: 'code', code: 'ab' } })).response.status, 400);

    const noCode = new TestClient(baseUrl);
    res = await noCode.request('/api/auth/signup', { method: 'POST', body: { name: 'Sophie', password: 'sophie-pass-123', confirmPassword: 'sophie-pass-123' } });
    assert.equal(res.response.status, 400);
    assert.match(res.data.error, /注册口令/);
    assert.equal(noCode.hasCookie('g53_session'), false);

    const wrongCode = new TestClient(baseUrl);
    res = await wrongCode.request('/api/auth/signup', { method: 'POST', body: { name: 'Sophie', password: 'sophie-pass-123', confirmPassword: 'sophie-pass-123', signupCode: 'wrong-code' } });
    assert.equal(res.response.status, 400);
    assert.equal(wrongCode.hasCookie('g53_session'), false);

    const good = new TestClient(baseUrl);
    res = await good.request('/api/auth/signup', { method: 'POST', body: { name: 'Sophie', password: 'sophie-pass-123', confirmPassword: 'sophie-pass-123', signupCode: 'wushan-2026' } });
    assert.equal(res.response.status, 201, JSON.stringify(res.data));
    assert.equal(res.data.name, 'Sophie');
    assert.equal(good.hasCookie('g53_session'), true);
    pass('注册口令开启后：没口令 / 错口令都不能注册，正确口令可以注册；管理员可以改口令');
  }

  console.log('\n[3] 需要管理员审批');
  {
    let res = await admin.request('/api/admin/action', { method: 'POST', body: { action: 'setSignupPolicy', mode: 'approval' } });
    assert.equal(res.response.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.state.signupPolicy.mode, 'approval');
    const info = await guest.getJson('/api/signup-info');
    assert.equal(info.requiresApproval, true);
    assert.equal(info.requiresCode, false);

    const emma = new TestClient(baseUrl);
    res = await emma.request('/api/auth/signup', { method: 'POST', body: { name: 'Emma', password: 'emma-pass-123', confirmPassword: 'emma-pass-123' } });
    assert.equal(res.response.status, 202, JSON.stringify(res.data));
    assert.equal(res.data.pending, true);
    assert.match(res.data.message, /管理员/);
    assert.equal(emma.hasCookie('g53_session'), false, '未通过审批前不能自动登录');

    const again = await emma.request('/api/auth/signup', { method: 'POST', body: { name: 'emma', password: 'emma-pass-123', confirmPassword: 'emma-pass-123' } });
    assert.equal(again.response.status, 409, '同一个英文名不能重复提交待审核申请');

    res = await emma.request('/api/auth/login', { method: 'POST', body: { name: 'Emma', password: 'emma-pass-123' } });
    assert.equal(res.response.status, 403);
    assert.match(res.data.error, /等待管理员批准/);
    assert.equal(emma.hasCookie('g53_session'), false);

    const state = await admin.getJson('/api/admin/state');
    assert.equal(state.signupApplications.length, 1);
    assert.equal(state.signupApplications[0].name, 'Emma');
    const appId = state.signupApplications[0].id;
    assert.ok(appId);
    const db = new DatabaseSync(path.join(tempDataDir, 'chatroom.db'), { readOnly: true });
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users WHERE name_key = ?').get('emma').n, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM signup_applications').get().n, 1);
    db.close();

    // 普通登录同学不能审批
    const karl = new TestClient(baseUrl);
    // 口令已经切换成审批模式，Karl 之前的账号仍可以登录
    res = await karl.request('/api/auth/login', { method: 'POST', body: { name: 'Karl', password: 'karl-pass-123' } });
    assert.equal(res.response.status, 200, JSON.stringify(res.data));
    res = await karl.request('/api/admin/action', { method: 'POST', body: { action: 'approveSignup', id: appId } });
    assert.equal(res.response.status, 401, '普通同学不能审核注册申请');
    assert.equal((await admin.getJson('/api/admin/state')).signupApplications.length, 1);

    res = await admin.request('/api/admin/action', { method: 'POST', body: { action: 'approveSignup', id: appId } });
    assert.equal(res.response.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.state.signupApplications.length, 0);
    assert.ok(res.data.state.users.some((user) => user.name === 'Emma'));

    res = await emma.request('/api/auth/login', { method: 'POST', body: { name: 'Emma', password: 'emma-pass-123' } });
    assert.equal(res.response.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.name, 'Emma');
    assert.equal(emma.hasCookie('g53_session'), true);

    // 拒绝
    const leo = new TestClient(baseUrl);
    res = await leo.request('/api/auth/signup', { method: 'POST', body: { name: 'Leo', password: 'leo-pass-123', confirmPassword: 'leo-pass-123' } });
    assert.equal(res.response.status, 202);
    const apps = await admin.getJson('/api/admin/state');
    const leoApp = apps.signupApplications.find((app) => app.name === 'Leo');
    assert.ok(leoApp);
    res = await admin.request('/api/admin/action', { method: 'POST', body: { action: 'rejectSignup', id: leoApp.id } });
    assert.equal(res.response.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.state.signupApplications.length, 0);
    assert.equal((await leo.request('/api/auth/login', { method: 'POST', body: { name: 'Leo', password: 'leo-pass-123' } })).response.status, 401);
    const leoRetry = await leo.request('/api/auth/signup', { method: 'POST', body: { name: 'Leo', password: 'leo-pass-123', confirmPassword: 'leo-pass-123' } });
    assert.equal(leoRetry.response.status, 202, '被拒绝后可以重新提交申请');
    pass('审批模式下注册变成待审核申请；重复申请 / 提前登录被拦截；普通同学不能审批；通过后能登录，拒绝后需重新申请');
  }

  console.log('\n[4] 切回开放注册');
  {
    let res = await admin.request('/api/admin/action', { method: 'POST', body: { action: 'setSignupPolicy', mode: 'open' } });
    assert.equal(res.response.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.state.signupPolicy.mode, 'open');
    const info = await guest.getJson('/api/signup-info');
    assert.equal(info.mode, 'open');
    const mia = new TestClient(baseUrl);
    res = await mia.request('/api/auth/signup', { method: 'POST', body: { name: 'Mia', password: 'mia-pass-123', confirmPassword: 'mia-pass-123' } });
    assert.equal(res.response.status, 201, JSON.stringify(res.data));
    assert.equal(mia.hasCookie('g53_session'), true);
    pass('改回开放注册后立即生效，新同学可以直接注册并登录');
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
    await sleep(300);
  }
  try { await rm(tempDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
}
