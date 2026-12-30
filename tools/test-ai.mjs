// 小 AI 的本地集成测试：启动一个临时服务器 + 模拟 OpenAI 兼容服务，
// 不会读写真实 data/chatroom.db。运行：node tools/test-ai.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tempDataDir = await mkdtemp(path.join(os.tmpdir(), 'g53-ai-test-'));
const appLogs = [];
let appProcess = null;
let mockServer = null;
let sseRequest = null;
let adminPassword = 'test-admin-pass-53';
let passed = 0;
const mockState = { lastToolNames: [] };

function pass(label) {
  passed += 1;
  console.log(`  ✓ ${label}`);
}

function lastUserMessage(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i]?.role === 'user') return messages[i];
  }
  return null;
}

function contentOf(message) {
  const content = message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((item) => (typeof item === 'string' ? item : item?.text || '')).join('');
  return '';
}

function mockCompletion(body, finish, toolCall = null, promptMode = false) {
  if (finish === 'tool') {
    return {
      id: 'chatcmpl-mock',
      object: 'chat.completion',
      model: body.model || 'mock-model',
      choices: [{
        index: 0,
        message: {
          role: 'assistant',
          content: promptMode
            ? `\`\`\`json\n${JSON.stringify({ tool_calls: [{ name: toolCall.name, arguments: toolCall.args }] })}\n\`\`\``
            : null,
          ...(promptMode ? {} : {
            tool_calls: [{
              id: `call_${Date.now()}`,
              type: 'function',
              function: { name: toolCall.name, arguments: JSON.stringify(toolCall.args || {}) },
            }],
          }),
        },
        finish_reason: promptMode ? 'stop' : 'tool_calls',
      }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    };
  }
  return {
    id: 'chatcmpl-mock',
    object: 'chat.completion',
    model: body.model || 'mock-model',
    choices: [{ index: 0, message: { role: 'assistant', content: toolCall }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
  };
}

function createMockProvider() {
  return http.createServer((req, res) => {
    if (req.method !== 'POST' || !req.url.includes('/chat/completions')) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'not found' } }));
      return;
    }
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}');
      const messages = Array.isArray(body.messages) ? body.messages : [];
      if (Array.isArray(body.tools)) mockState.lastToolNames = body.tools.map((tool) => tool?.function?.name || '');
      const system = contentOf(messages[0]);
      const last = messages[messages.length - 1] || {};
      const lastText = contentOf(last);
      const allUserText = messages.filter((item) => item.role === 'user').map(contentOf).join('\n');
      const markerMatches = [...allUserText.matchAll(/\[([A-Z_]+)(?::([^\]]+))?\]/g)];
      const markerMatch = markerMatches.length ? markerMatches[markerMatches.length - 1] : null;
      const marker = markerMatch?.[1] || '';
      const markerArg = markerMatch?.[2] || '';
      const hasToolResult = messages.some((item) => item.role === 'tool') || lastText.includes('TOOL_RESULTS_JSON:');
      const promptMode = system.includes('文本工具调用模式');
      const sendJson = (status, payload) => {
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(payload));
      };
      const respondTool = (name, args = {}) => sendJson(200, mockCompletion(body, 'tool', { name, args }, promptMode));
      const respondText = (text) => sendJson(200, mockCompletion(body, 'text', text, promptMode));

      if (allUserText.includes('连接成功')) return respondText('连接成功');
      if (marker === 'FALLBACK' && Array.isArray(body.tools) && body.tools.length && !promptMode) {
        return sendJson(400, { error: { message: 'tools are not supported by this model' } });
      }
      if (hasToolResult) {
        if (marker === 'TOOL_OVERVIEW') return respondText('网站概况已读取。');
        if (marker === 'TOOL_PROFILE') return respondText('账号信息已读取。');
        if (marker === 'TOOL_TODO') return respondText('待办已经添加好了。');
        if (marker === 'TOOL_FORBIDDEN') return respondText('当前身份没有这个权限。');
        if (marker === 'FALLBACK') return respondText('文本回退模式完成。');
        if (marker === 'ADMIN_ANNOUNCE') return respondText('公告内容已经准备好，需要你确认。');
        if (marker === 'ADMIN_CLEAR') return respondText('清空操作需要你确认。');
        if (marker === 'ADMIN_MUTE') return respondText('禁言操作需要你确认。');
        if (marker === 'ADMIN_UNMUTE') return respondText('解除禁言需要你确认。');
        if (marker === 'ADMIN_WALLET') return respondText('钱包修改需要你确认。');
        if (marker === 'ADMIN_DELETE') return respondText('删除消息需要你确认。');
        if (marker === 'DEPLOY_STATUS') return respondText('部署状态已读取。');
        if (marker === 'DEPLOY_LATEST') return respondText('部署操作需要你确认。');
        return respondText('工具结果已收到。');
      }
      if (marker === 'PLAIN') return respondText('普通聊天回复：你好，我是小 AI。');
      if (marker === 'TOOL_OVERVIEW') return respondTool('get_site_overview');
      if (marker === 'TOOL_PROFILE') return respondTool('get_my_profile');
      if (marker === 'TOOL_TODO') return respondTool('add_my_todo', { title: '完成数学作业', dueDate: '2026-12-31', priority: 'high' });
      if (marker === 'TOOL_FORBIDDEN') return respondTool('clear_all_messages_admin', {});
      if (marker === 'FALLBACK') return respondTool('get_site_overview');
      if (marker === 'ADMIN_ANNOUNCE') return respondTool('send_chat_announcement', { text: '小 AI 测试公告：今天放学后值日。' });
      if (marker === 'ADMIN_CLEAR') return respondTool('clear_all_messages_admin', {});
      if (marker === 'ADMIN_MUTE') return respondTool('moderate_student_admin', { name: 'Karl', action: 'mute' });
      if (marker === 'ADMIN_UNMUTE') return respondTool('moderate_student_admin', { name: 'Karl', action: 'unmute' });
      if (marker === 'ADMIN_WALLET') return respondTool('set_student_wallet_admin', { name: 'Karl', coins: 1234, tier: 'red' });
      if (marker === 'ADMIN_DELETE') return respondTool('delete_message_admin', { messageId: markerArg });
      if (marker === 'DEPLOY_STATUS') return respondTool('get_deployment_status');
      if (marker === 'DEPLOY_LATEST') return respondTool('deploy_latest_to_railway');
      if (marker === 'ADMIN_ONLY_PLAIN') return respondText('管理员模式也可以正常聊天。');
      return respondText('普通回复。');
    });
  });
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
    const isNdjson = contentType.includes('ndjson');
    const isJson = !isNdjson && contentType.includes('json');
    const data = isJson ? await response.json().catch(() => ({})) : null;
    const text = isJson || isNdjson ? '' : await response.text();
    return { response, data, text };
  }

  async getJson(pathname, expectedStatus = 200) {
    const result = await this.request(pathname);
    assert.equal(result.response.status, expectedStatus, `${pathname} 状态码`);
    return result.data;
  }

  async chat(marker, conversationId) {
    const result = await this.request('/api/ai/chat', {
      method: 'POST',
      body: { message: marker, conversationId: conversationId || undefined },
      headers: { Accept: 'application/x-ndjson' },
    });
    assert.equal(result.response.status, 200, `chat ${marker} 应返回 200`);
    const raw = await result.response.text();
    const events = raw.split('\n').filter((line) => line.trim()).map((line) => JSON.parse(line));
    const done = events.find((event) => event.type === 'done');
    const error = events.find((event) => event.type === 'error');
    return { events, done, error };
  }
}

function pendingConfirmFromMessages(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const events = Array.isArray(messages[i].events) ? messages[i].events : [];
    const event = events.find((item) => item.type === 'confirm' && item.status === 'pending');
    if (event) return event;
  }
  return null;
}

function findConfirmEvent(messages, id) {
  for (const message of messages) {
    const event = (message.events || []).find((item) => item.type === 'confirm' && item.id === id);
    if (event) return event;
  }
  return null;
}

async function main() {
  mockServer = createMockProvider();
  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const mockPort = mockServer.address().port;
  const mockBaseUrl = `http://127.0.0.1:${mockPort}/v1/chat/completions`;
  const appPort = await getFreePort();
  const baseUrl = `http://127.0.0.1:${appPort}`;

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
  const admin = new TestClient(baseUrl);
  const adminOnly = new TestClient(baseUrl);
  const conversationIds = {};

  console.log('\n[1] 页面、静态资源与未登录保护');
  {
    const page = await guest.request('/ai');
    assert.equal(page.response.status, 200);
    assert.match(page.text, /小 AI/);
    assert.equal((await guest.request('/ai/')).response.status, 302);
    assert.equal((await guest.request('/ai.js')).response.status, 200);
    const css = await guest.request('/ai.css');
    assert.equal(css.response.status, 200);
    const status = await guest.getJson('/api/ai/status');
    assert.equal(status.authenticated, false);
    assert.equal(status.provider.configured, false);
    assert.equal((await guest.request('/api/ai/conversations')).response.status, 401);
    const chat = await guest.request('/api/ai/chat', { method: 'POST', body: { message: '你好' } });
    assert.equal(chat.response.status, 401);
    const config = await guest.request('/api/ai/config');
    assert.equal(config.response.status, 401);
    pass('未登录时页面可打开，但聊天、会话和配置接口都被 401 拦截');
  }

  console.log('\n[2] 学生与管理员登录 / 角色识别');
  {
    let res = await karl.request('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Karl', password: 'karl-pass-123', confirmPassword: 'karl-pass-123', role: 'user' },
    });
    assert.equal(res.response.status, 201, JSON.stringify(res.data));
    res = await admin.request('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Benjamin', password: 'ben-pass-123', confirmPassword: 'ben-pass-123', role: 'admin' },
    });
    assert.equal(res.response.status, 201, JSON.stringify(res.data));
    let status = await karl.getJson('/api/ai/status');
    assert.equal(status.authenticated, true);
    assert.equal(status.admin, false);
    assert.equal(status.principal.mode, 'student');
    status = await admin.getJson('/api/ai/status');
    assert.equal(status.admin, true);
    assert.equal(status.principal.mode, 'admin');
    assert.equal((await karl.getJson('/api/ai/config', 401)).error !== undefined, true);
    pass('学生为 student 模式；Benjamin 同时拥有管理员权限');
  }

  console.log('\n[3] AI 服务商配置、密钥加密与连接测试');
  {
    const config = await admin.getJson('/api/ai/config');
    assert.equal(config.provider.configured, false);
    assert.ok(config.provider.presets.length >= 7);
    for (const id of ['gemini', 'openrouter', 'groq', 'pollinations', 'github', 'mistral', 'ollama', 'custom']) {
      assert.ok(config.provider.presets.some((preset) => preset.id === id), `应包含预设 ${id}`);
    }
    const pollinations = config.provider.presets.find((preset) => preset.id === 'pollinations');
    assert.equal(pollinations.requiresKey, false, 'Pollinations 免密钥预设不应要求 API Key');
    assert.equal(pollinations.model, 'openai-fast');
    const saved = await admin.request('/api/ai/config', {
      method: 'POST',
      body: {
        provider: {
          providerId: 'custom',
          baseUrl: mockBaseUrl,
          model: 'mock-model',
          apiKey: 'sk-test-secret-123456789',
          toolMode: 'auto',
        },
      },
    });
    assert.equal(saved.response.status, 200, JSON.stringify(saved.data));
    assert.equal(saved.data.provider.configured, true);
    assert.equal(saved.data.provider.keySource, 'saved');
    assert.equal(JSON.stringify(saved.data).includes('sk-test-secret-123456789'), false, '响应不能包含明文密钥');
    const tested = await admin.request('/api/ai/config/test', { method: 'POST' });
    assert.equal(tested.response.status, 200, JSON.stringify(tested.data));
    assert.match(tested.data.reply, /连接成功/);
    const status = await karl.getJson('/api/ai/status');
    assert.equal(status.provider.configured, true);
    const db = new DatabaseSync(path.join(tempDataDir, 'chatroom.db'), { readOnly: true });
    const rows = db.prepare("SELECT key, value FROM settings WHERE key LIKE 'ai_%'").all();
    db.close();
    const providerRow = rows.find((row) => row.key === 'ai_provider_config');
    assert.ok(providerRow);
    assert.equal(providerRow.value.includes('sk-test-secret-123456789'), false, '数据库里不能存明文密钥');
    assert.match(providerRow.value, /enc:v1:/);
    const keyFile = await readFile(path.join(tempDataDir, 'ai-secret.key'), 'utf8');
    assert.match(keyFile.trim(), /^[0-9a-f]{64}$/);
    pass('自定义兼容接口保存成功；密钥以 AES-256-GCM 加密存储，测试连接返回成功');
  }

  console.log('\n[4] 学生普通聊天、工具调用与自动回退');
  {
    let result = await karl.chat('[PLAIN]');
    assert.ok(result.done, JSON.stringify(result.events));
    assert.equal(result.error, undefined);
    conversationIds.karl = result.done.conversationId;
    assert.equal(result.done.messages.length, 2);
    assert.equal(result.done.messages[0].role, 'user');
    assert.match(result.done.messages[1].content, /普通聊天回复/);

    result = await karl.chat('[TOOL_OVERVIEW]', conversationIds.karl);
    assert.ok(result.done);
    const overviewEvent = result.done.messages.at(-1).events.find((event) => event.type === 'tool');
    assert.ok(overviewEvent);
    assert.equal(overviewEvent.name, 'get_site_overview');
    assert.equal(overviewEvent.ok, true);
    assert.match(result.done.messages.at(-1).content, /网站概况已读取/);

    result = await karl.chat('[TOOL_TODO]', conversationIds.karl);
    assert.ok(result.done);
    const addEvent = result.done.messages.at(-1).events.find((event) => event.type === 'tool');
    assert.equal(addEvent.name, 'add_my_todo');
    const todos = await karl.getJson('/api/todo/tasks');
    assert.ok(todos.tasks.some((task) => task.title === '完成数学作业' && task.priority === 'high' && task.dueDate === '2026-12-31'));

    result = await karl.chat('[TOOL_PROFILE]', conversationIds.karl);
    assert.ok(result.done);
    const profileEvent = result.done.messages.at(-1).events.find((event) => event.type === 'tool');
    assert.equal(profileEvent.name, 'get_my_profile');
    assert.equal(profileEvent.ok, true);
    assert.match(profileEvent.summary, /五三币/);
    assert.match(result.done.messages.at(-1).content, /账号信息已读取/);
    assert.ok(mockState.lastToolNames.includes('get_my_profile'), '学生应拿到 get_my_profile');
    for (const adminTool of ['send_chat_announcement', 'clear_all_messages_admin', 'moderate_student_admin', 'set_student_wallet_admin', 'publish_and_deploy']) {
      assert.equal(mockState.lastToolNames.includes(adminTool), false, `学生的工具列表不能包含 ${adminTool}`);
    }

    result = await karl.chat('[TOOL_FORBIDDEN]', conversationIds.karl);
    assert.ok(result.done);
    const forbiddenEvent = result.done.messages.at(-1).events.find((event) => event.type === 'tool');
    assert.equal(forbiddenEvent.name, 'clear_all_messages_admin');
    assert.equal(forbiddenEvent.ok, false);
    assert.equal(pendingConfirmFromMessages(result.done.messages), null, '学生不能生成管理员确认卡片');
    assert.match(result.done.messages.at(-1).content, /没有这个权限/);

    result = await karl.chat('[FALLBACK]', conversationIds.karl);
    assert.ok(result.done, JSON.stringify(result.events));
    assert.ok(result.events.some((event) => event.type === 'status' && /文本指令模式/.test(event.text || '')), '应提示已切换为文本指令模式');
    const fallbackEvent = result.done.messages.at(-1).events.find((event) => event.type === 'tool');
    assert.equal(fallbackEvent.name, 'get_site_overview');
    assert.equal(fallbackEvent.ok, true);
    assert.match(result.done.messages.at(-1).content, /文本回退模式完成/);

    const list = await karl.getJson('/api/ai/conversations');
    assert.equal(list.conversations.length, 1);
    assert.match(list.conversations[0].title, /PLAIN/);
    const conv = await karl.getJson(`/api/ai/conversations/${conversationIds.karl}`);
    assert.ok(conv.messages.length >= 10);
    pass('普通聊天、站点概况、添加自己的待办、越权工具被拒绝、原生工具调用失败后自动切换文本模式');
  }

  console.log('\n[5] 管理员站点操控：确认、取消、重放保护');
  {
    await admin.getJson('/api/ai/conversations');
    let result = await admin.chat('[ADMIN_ANNOUNCE]');
    assert.ok(result.done, JSON.stringify(result.events));
    assert.ok(mockState.lastToolNames.includes('send_chat_announcement'), '管理员应拿到管理员工具');
    assert.ok(mockState.lastToolNames.includes('publish_and_deploy'));
    conversationIds.admin = result.done.conversationId;
    let confirm = pendingConfirmFromMessages(result.done.messages);
    assert.ok(confirm, '应生成待确认操作');
    assert.match(confirm.summary, /小 AI 测试公告/);
    assert.equal(findConfirmEvent(result.done.messages, confirm.id).status, 'pending');

    let state = await admin.getJson('/api/admin/state');
    assert.equal(state.messages.length, 0, '确认前不能发送公告');
    const karlAttempt = await karl.request('/api/ai/confirm', { method: 'POST', body: { id: confirm.id, decision: 'approve' } });
    assert.equal(karlAttempt.response.status, 404, '别的账号不能确认管理员操作');

    let confirmed = await admin.request('/api/ai/confirm', { method: 'POST', body: { id: confirm.id, decision: 'reject' } });
    assert.equal(confirmed.response.status, 200, JSON.stringify(confirmed.data));
    assert.equal(confirmed.data.cancelled, true);
    assert.equal(findConfirmEvent(confirmed.data.messages, confirm.id).status, 'rejected');
    state = await admin.getJson('/api/admin/state');
    assert.equal(state.messages.length, 0, '取消后不能发送公告');

    result = await admin.chat('[ADMIN_ANNOUNCE]', conversationIds.admin);
    confirm = pendingConfirmFromMessages(result.done.messages);
    assert.ok(confirm);
    confirmed = await admin.request('/api/ai/confirm', { method: 'POST', body: { id: confirm.id, decision: 'approve' } });
    assert.equal(confirmed.response.status, 200, JSON.stringify(confirmed.data));
    assert.equal(confirmed.data.executed, true);
    assert.equal(findConfirmEvent(confirmed.data.messages, confirm.id).status, 'approved');
    assert.match(confirmed.data.messages.at(-1).content, /已确认并执行/);
    state = await admin.getJson('/api/admin/state');
    assert.equal(state.messages.length, 1);
    assert.equal(state.messages[0].name, '小 AI');
    assert.match(state.messages[0].text, /小 AI 测试公告/);
    const replay = await admin.request('/api/ai/confirm', { method: 'POST', body: { id: confirm.id, decision: 'approve' } });
    assert.equal(replay.response.status, 409, '同一个确认不能执行两次');
    pass('危险操作不会直接执行：可取消、可确认，跨账号不可确认，重复确认返回 409');

    const clearResult = await admin.chat('[ADMIN_CLEAR]', conversationIds.admin);
    const clearConfirm = pendingConfirmFromMessages(clearResult.done.messages);
    assert.ok(clearConfirm);
    assert.match(clearConfirm.summary, /清空全部公开聊天记录（共 1 条/);
    const cleared = await admin.request('/api/ai/confirm', { method: 'POST', body: { id: clearConfirm.id, decision: 'approve' } });
    assert.equal(cleared.response.status, 200, JSON.stringify(cleared.data));
    assert.equal(cleared.data.executed, true);
    state = await admin.getJson('/api/admin/state');
    assert.equal(state.messages.length, 0);
    pass('清空公开聊天记录需确认，确认后执行并同步清空');
  }

  console.log('\n[6] 在线学生：禁言、解除禁言、五三币与 VIP、删除消息');
  {
    sseRequest = http.get({
      host: '127.0.0.1',
      port: appPort,
      path: '/api/stream?cid=test-cid-123&uid=test-uid-123',
      headers: { Cookie: karl.cookieHeader() },
    });
    sseRequest.on('error', () => {});
    await new Promise((resolve, reject) => {
      let buffer = '';
      const timer = setTimeout(() => reject(new Error('SSE 没有及时收到 init')), 5000);
      sseRequest.on('response', (res) => {
        res.on('data', (chunk) => {
          buffer += chunk;
          if (buffer.includes('event: init')) {
            clearTimeout(timer);
            resolve();
          }
        });
      });
    });
    await new Promise((resolve) => setTimeout(resolve, 150));
    let state = await admin.getJson('/api/admin/state');
    assert.ok(state.online.some((entry) => entry.name === 'Karl'));

    let result = await admin.chat('[ADMIN_MUTE]', conversationIds.admin);
    let confirm = pendingConfirmFromMessages(result.done.messages);
    assert.ok(confirm);
    assert.match(confirm.summary, /禁言/);
    let confirmed = await admin.request('/api/ai/confirm', { method: 'POST', body: { id: confirm.id, decision: 'approve' } });
    assert.equal(confirmed.response.status, 200, JSON.stringify(confirmed.data));
    assert.equal(confirmed.data.executed, true);
    let send = await karl.request('/api/messages', { method: 'POST', body: { cid: 'test-cid-123', text: '禁言期间的消息' } });
    assert.equal(send.response.status, 403, '被禁言后不能发言');

    result = await admin.chat('[ADMIN_UNMUTE]', conversationIds.admin);
    confirm = pendingConfirmFromMessages(result.done.messages);
    confirmed = await admin.request('/api/ai/confirm', { method: 'POST', body: { id: confirm.id, decision: 'approve' } });
    assert.equal(confirmed.data.executed, true);
    send = await karl.request('/api/messages', { method: 'POST', body: { cid: 'test-cid-123', text: '解除禁言后的测试消息' } });
    assert.equal(send.response.status, 201, JSON.stringify(send.data));
    const messageId = send.data.message.id;
    pass('在线学生可被禁言和解除禁言，真实聊天接口的状态同步生效');

    result = await admin.chat('[ADMIN_WALLET]', conversationIds.admin);
    confirm = pendingConfirmFromMessages(result.done.messages);
    assert.match(confirm.summary, /1234/);
    confirmed = await admin.request('/api/ai/confirm', { method: 'POST', body: { id: confirm.id, decision: 'approve' } });
    assert.equal(confirmed.data.executed, true, JSON.stringify(confirmed.data));
    const vip = await karl.getJson('/api/vip/me');
    assert.equal(vip.vip.coins, 1234);
    assert.equal(vip.vip.tier, 'red');
    pass('五三币与 VIP 等级被准确修改，并同步到学生账号');

    state = await admin.getJson('/api/admin/state');
    assert.ok(state.messages.some((message) => message.id === messageId));
    result = await admin.chat(`[ADMIN_DELETE:${messageId}]`, conversationIds.admin);
    confirm = pendingConfirmFromMessages(result.done.messages);
    assert.match(confirm.summary, /解除禁言后的测试消息/);
    confirmed = await admin.request('/api/ai/confirm', { method: 'POST', body: { id: confirm.id, decision: 'approve' } });
    assert.equal(confirmed.data.executed, true, JSON.stringify(confirmed.data));
    state = await admin.getJson('/api/admin/state');
    assert.equal(state.messages.some((message) => message.id === messageId), false);
    pass('删除指定公开消息后，管理后台状态同步移除');
  }

  console.log('\n[7] 仅管理员登录、会话隔离与部署工具');
  {
    const login = await adminOnly.request('/api/admin/login', { method: 'POST', body: { password: adminPassword } });
    assert.equal(login.response.status, 200, JSON.stringify(login.data));
    const onlyStatus = await adminOnly.getJson('/api/ai/status');
    assert.equal(onlyStatus.authenticated, true);
    assert.equal(onlyStatus.admin, true);
    assert.equal(onlyStatus.principal.mode, 'admin-only');
    const plain = await adminOnly.chat('[ADMIN_ONLY_PLAIN]');
    assert.ok(plain.done, JSON.stringify(plain.events));
    assert.match(plain.done.messages.at(-1).content, /管理员模式也可以正常聊天/);
    conversationIds.adminOnly = plain.done.conversationId;
    const karlStatus = await karl.getJson('/api/ai/status');
    assert.equal(karlStatus.principal.mode, 'student');

    const crossRead = await karl.request(`/api/ai/conversations/${conversationIds.adminOnly}`);
    assert.equal(crossRead.response.status, 404, '不能读取别人的对话');
    const crossRead2 = await adminOnly.request(`/api/ai/conversations/${conversationIds.karl}`);
    assert.equal(crossRead2.response.status, 404, '管理员也不能在会话接口读取学生对话');

    let result = await admin.chat('[DEPLOY_STATUS]', conversationIds.admin);
    assert.ok(result.done, JSON.stringify(result.events));
    const deployEvent = result.done.messages.at(-1).events.find((event) => event.type === 'tool');
    assert.equal(deployEvent.name, 'get_deployment_status');
    assert.equal(deployEvent.ok, true);
    assert.match(result.done.messages.at(-1).content, /部署状态已读取/);

    const deploySetup = await admin.request('/api/ai/config', {
      method: 'POST',
      body: {
        deploy: {
          githubRepo: 'BEN71421/g53-chatroom',
          githubBranch: 'main',
          githubToken: 'ghp-test-secret-token-987654321',
          railwayToken: 'railway-test-token-123456',
          railwayTokenType: 'account',
          railwayProjectId: '00000000-0000-0000-0000-000000000001',
          railwayEnvironmentId: '00000000-0000-0000-0000-000000000002',
          railwayServiceId: '00000000-0000-0000-0000-000000000003',
        },
      },
    });
    assert.equal(deploySetup.response.status, 200, JSON.stringify(deploySetup.data));
    assert.equal(deploySetup.data.deploy.githubTokenConfigured, true);
    assert.equal(deploySetup.data.deploy.railwayReady, true);
    assert.equal(JSON.stringify(deploySetup.data).includes('ghp-test-secret-token-987654321'), false);
    assert.equal(JSON.stringify(deploySetup.data).includes('railway-test-token-123456'), false);

    const deployStatus = await admin.request('/api/ai/deploy/status');
    assert.equal(deployStatus.response.status, 200, JSON.stringify(deployStatus.data));
    assert.equal(deployStatus.data.status.github.repo, 'BEN71421/g53-chatroom');
    assert.ok(Array.isArray(deployStatus.data.status.errors));

    const db = new DatabaseSync(path.join(tempDataDir, 'chatroom.db'), { readOnly: true });
    const row = db.prepare("SELECT value FROM settings WHERE key = 'ai_deploy_config'").get();
    db.close();
    assert.equal(row.value.includes('ghp-test-secret-token-987654321'), false);
    assert.equal(row.value.includes('railway-test-token-123456'), false);
    assert.match(row.value, /enc:v1:/);

    // 测试用的假 GitHub Token 会被 GitHub 以 401 拒绝；清掉它，改用公开仓库匿名读取最新提交。
    const clearedGithub = await admin.request('/api/ai/config', {
      method: 'POST',
      body: { deploy: { clearGithubToken: true } },
    });
    assert.equal(clearedGithub.response.status, 200, JSON.stringify(clearedGithub.data));
    assert.equal(clearedGithub.data.deploy.githubTokenConfigured, false);
    assert.equal(clearedGithub.data.deploy.railwayReady, true);

    result = await admin.chat('[DEPLOY_LATEST]', conversationIds.admin);
    assert.ok(result.done, JSON.stringify(result.events));
    const deployConfirm = pendingConfirmFromMessages(result.done.messages);
    assert.ok(deployConfirm, '部署前应生成确认卡片');
    assert.match(deployConfirm.summary, /Railway/);
    pass('仅管理员登录也能聊天；不同账号的会话互相隔离；部署状态可读，部署动作要先确认');
  }

  console.log('\n[8] 删除对话与清理');
  {
    const deleted = await karl.request(`/api/ai/conversations/${conversationIds.karl}`, { method: 'DELETE' });
    assert.equal(deleted.response.status, 200, JSON.stringify(deleted.data));
    assert.equal(deleted.data.conversations.length, 0);
    assert.equal((await karl.request(`/api/ai/conversations/${conversationIds.karl}`)).response.status, 404);
    pass('对话删除后无法再读取，列表同步更新');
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
  try { sseRequest?.destroy(); } catch { /* ignore */ }
  try { if (mockServer) await new Promise((resolve) => mockServer.close(resolve)); } catch { /* ignore */ }
  if (appProcess) {
    try { appProcess.kill(); } catch { /* ignore */ }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  try { await rm(tempDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
}
