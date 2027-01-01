// ============================================================
// VIP 会员中心 · 每日任务栏测试
//
// 运行：node tools/test-vip-taskbar.mjs
//
// 覆盖：
//   A. 页面与前端接线：任务栏在 VIP 弹窗的登录用户区里；前端只调用奖励中心现有接口。
//   B. 启动临时服务器 + 临时数据库（不碰真实 data/）：
//        - 新注册账号在 VIP 弹窗任务栏会看到 5 个任务（GET /api/rewards/tasks）
//        - 点击签到领取（POST /api/rewards/claim）：+10 五三币；奖励 tasks / summary / VIP 余额
//          三处数据一致；这个余额就是弹窗、起始页和聊天顶部显示的同一个服务器余额
//        - 重复领取 → 409，余额不再增加（服务器只发一次）
//        - 未完成的任务领取 → 400，余额不变
//        - 未登录 → 401
// ============================================================
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tempDataDir = await mkdtemp(path.join(os.tmpdir(), 'g53-vip-tasks-test-'));
let appProcess = null;
let passed = 0;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function pass(label) {
  passed += 1;
  console.log(`  ✓ ${label}`);
}
function eq(actual, expected, label) {
  assert.deepEqual(actual, expected, label);
  pass(label);
}
function ok(value, label) {
  assert.ok(value, label);
  pass(label);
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
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {
      // 继续等待
    }
    await sleep(150);
  }
  throw new Error('临时服务器没有在限定时间内启动');
}
function cookieFrom(response) {
  const raw = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [response.headers.get('set-cookie')].filter(Boolean);
  return raw.map((entry) => String(entry).split(';')[0]).filter((p) => p.includes('=')).join('; ');
}
async function request(baseUrl, pathname, { method = 'GET', body, cookie = '' } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data, cookie: cookieFrom(response) };
}

async function main() {
  console.log('\n[A] 页面与前端接线');
  const html = await readFile(path.join(root, 'public/index.html'), 'utf8');
  const appJs = await readFile(path.join(root, 'public/app.js'), 'utf8');
  const paperCss = await readFile(path.join(root, 'public/paper.css'), 'utf8');
  const i18n = await readFile(path.join(root, 'public/i18n.js'), 'utf8');
  const memberAt = html.indexOf('id="vipMember"');
  const tasksAt = html.indexOf('id="vipTasks"');
  const tiersAt = html.indexOf('id="vipTierOptions"');
  ok(memberAt > 0 && tasksAt > memberAt && tiersAt > tasksAt, '任务栏在 VIP 弹窗的登录用户区（vipMember）内，位于 VIP 等级选择上方');
  for (const id of ['vipTasks', 'vipTasksTitle', 'vipTasksEarned', 'vipTaskState', 'vipTaskStateText', 'vipTaskRetryBtn', 'vipTaskList']) {
    ok(html.includes(`id="${id}"`), `VIP 弹窗包含任务栏元素 #${id}`);
  }
  ok(html.includes('href="/rewards"') && html.includes('去奖励中心看更多'), '任务栏提供去奖励中心的链接');
  ok(appJs.includes("fetch('/api/rewards/tasks'"), '前端从奖励中心读取真实任务进度（/api/rewards/tasks）');
  ok(appJs.includes("fetch('/api/rewards/claim'"), '前端通过奖励中心接口领取（/api/rewards/claim），没有另写发币逻辑');
  ok(appJs.includes("data-vip-task-claim") && appJs.includes('claimVipTask'), '领取按钮绑定 claimVipTask');
  ok(appJs.includes('function loadVipTasks') && appJs.includes('function renderVipTasks'), '任务栏有加载与渲染函数');
  ok(appJs.includes("setMyVip({ ...myVip, coins:") && appJs.includes('summary.coins'), '领取成功后用服务器返回的余额同步弹窗/起始页/顶部余额');
  ok(appJs.includes("await loadVipTasks();") && appJs.includes('vipTaskRetryBtn'), '领取失败或加载失败时有重试/刷新机制');
  ok(paperCss.includes('.vip-tasks') && paperCss.includes('.vip-task-btn.is-claim') && paperCss.includes('@media (max-width: 520px)'), '任务栏有桌面与手机样式');
  ok(i18n.includes("'做任务赚五三币': 'Complete tasks, earn 53 Coins'"), '任务栏文案有英文翻译');

  console.log('\n[B] 临时服务器：VIP 任务栏真实领取与余额同步');
  const appPort = await getFreePort();
  const baseUrl = `http://127.0.0.1:${appPort}`;
  const env = {
    ...process.env,
    PORT: String(appPort),
    HOST: '127.0.0.1',
    DATA_DIR: tempDataDir,
    ADMIN_PASSWORD: 'vip-tasks-test-admin',
    AI_API_KEY: '', DEEPSEEK_API_KEY: '', GEMINI_API_KEY: '', GOOGLE_API_KEY: '',
    OPENROUTER_API_KEY: '', GROQ_API_KEY: '', MISTRAL_API_KEY: '',
    AI_PROVIDER: '', AI_API_URL: '', AI_MODEL: '',
    GITHUB_TOKEN: '', GH_TOKEN: '', GITHUB_REPO: '', GITHUB_BRANCH: '',
    RAILWAY_TOKEN: '', RAILWAY_API_TOKEN: '',
  };
  appProcess = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env,
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true,
  });
  let stderr = '';
  appProcess.stderr.on('data', (chunk) => { stderr += String(chunk); });
  await waitForHealth(baseUrl);

  const guest = { cookie: '' };
  const guestTasks = await request(baseUrl, '/api/rewards/tasks');
  eq(guestTasks.status, 401, '未登录看任务 → 401');
  const guestClaim = await request(baseUrl, '/api/rewards/claim', { method: 'POST', body: { task: 'checkin' } });
  eq(guestClaim.status, 401, '未登录领任务 → 401');

  const signup = await request(baseUrl, '/api/auth/signup', {
    method: 'POST',
    body: { name: 'Karl', password: 'vip-tasks-123', confirmPassword: 'vip-tasks-123', role: 'user' },
  });
  eq(signup.status, 201, '注册测试账号成功');
  const user = { cookie: signup.cookie };
  ok(user.cookie.includes('g53_session='), '拿到学生登录会话');

  const vipBefore = await request(baseUrl, '/api/vip/me', { cookie: user.cookie });
  eq(vipBefore.status, 200, '读取 VIP 资料 200');
  const coinsBefore = vipBefore.data.vip.coins;
  ok(coinsBefore >= 100, `注册后余额充足（${coinsBefore} 币）`);

  const tasksBefore = await request(baseUrl, '/api/rewards/tasks', { cookie: user.cookie });
  eq(tasksBefore.status, 200, 'GET /api/rewards/tasks 200');
  eq(tasksBefore.data.tasks.length, 5, '任务栏数据含 5 个任务');
  eq(tasksBefore.data.taskTotal, 55, '全部任务一天最多 55 五三币');
  const beforeCheckin = tasksBefore.data.tasks.find((task) => task.task === 'checkin');
  eq(beforeCheckin.claimable, true, '签到一开始就能领取');
  eq(beforeCheckin.reward, 10, '签到奖励 10 五三币');
  ok(tasksBefore.data.tasks.filter((t) => !t.claimable).every((t) => t.href), '未完成的后续任务都带有「去完成」页面链接');

  const claim = await request(baseUrl, '/api/rewards/claim', { method: 'POST', cookie: user.cookie, body: { task: 'checkin' } });
  eq(claim.status, 200, '在 VIP 任务栏点签到领取 → 200');
  eq(claim.data.gain, 10, '领取返回 gain = 10');
  eq(claim.data.summary.coins, coinsBefore + 10, '领取响应里的余额 = 原余额 + 10');
  const afterCheckin = claim.data.summary.tasks.find((task) => task.task === 'checkin');
  eq(afterCheckin.claimed, true, '领取响应里签到已变为已领取');
  eq(afterCheckin.claimable, false, '领取后不再显示为可领取');

  const vipAfter = await request(baseUrl, '/api/vip/me', { cookie: user.cookie });
  eq(vipAfter.data.vip.coins, coinsBefore + 10, 'VIP 弹窗 / 起始页 / 聊天顶部读取的余额同步 +10');
  const summaryAfter = await request(baseUrl, '/api/rewards/summary', { cookie: user.cookie });
  eq(summaryAfter.status, 200, '奖励中心 summary 200');
  eq(summaryAfter.data.coins, coinsBefore + 10, '奖励中心余额与 VIP 余额一致');
  eq(summaryAfter.data.dailyEarned, 10, '奖励中心今日已赚 10');
  const tasksAfter = await request(baseUrl, '/api/rewards/tasks', { cookie: user.cookie });
  eq(tasksAfter.data.tasks.find((task) => task.task === 'checkin').claimed, true, '重新打开任务栏时签到显示已领取');
  eq(tasksAfter.data.tasks.find((task) => task.task === 'checkin').claimable, false, '重新打开任务栏时签到不可重复领取');

  const duplicate = await request(baseUrl, '/api/rewards/claim', { method: 'POST', cookie: user.cookie, body: { task: 'checkin' } });
  eq(duplicate.status, 409, '同一天重复领取签到 → 409');
  eq(duplicate.data.error, '今天已经领过啦', '重复领取的提示预计为“今天已经领过啦”');
  const vipAfterDuplicate = await request(baseUrl, '/api/vip/me', { cookie: user.cookie });
  eq(vipAfterDuplicate.data.vip.coins, coinsBefore + 10, '重复领取不会多给币，余额仍是 +10 后的值');

  const unfinished = await request(baseUrl, '/api/rewards/claim', { method: 'POST', cookie: user.cookie, body: { task: 'todo3' } });
  eq(unfinished.status, 400, '未完成任务直接领取 → 400');
  ok(String(unfinished.data.error || '').includes('还没完成'), '未完成领取会说明还没完成');
  const vipAfterUnfinished = await request(baseUrl, '/api/vip/me', { cookie: user.cookie });
  eq(vipAfterUnfinished.data.vip.coins, coinsBefore + 10, '未完成任务领取不会加币');

  console.log(`\n────────────────────────────────────────`);
  console.log(`VIP 任务栏测试全部通过 ✅ 共 ${passed} 项检查`);
}

try {
  await main();
} catch (error) {
  console.error('\nVIP 任务栏测试失败：', error && error.stack ? error.stack : error);
  process.exitCode = 1;
} finally {
  if (appProcess) {
    try { appProcess.kill(); } catch { /* ignore */ }
    await sleep(250);
  }
  await rm(tempDataDir, { recursive: true, force: true }).catch(() => {});
}
