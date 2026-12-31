// 语音消息 / 语音通话信令 / 离线通知（Web Push）集成测试。
// 启动一个临时服务器 + 临时数据目录，不会读写真实 data/chatroom.db。
// 运行：node tools/test-voice-call.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { encryptWebPushPayload } from '../web-push.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tempDataDir = await mkdtemp(path.join(os.tmpdir(), 'g53-voice-call-test-'));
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
    const text = isJson ? '' : await response.text().catch(() => '');
    return { response, data, text };
  }

  async getJson(pathname, expectedStatus = 200) {
    const result = await this.request(pathname);
    assert.equal(result.response.status, expectedStatus, `${pathname} 状态码`);
    return result.data;
  }

  async raw(pathname, headers = {}) {
    const requestHeaders = { ...headers };
    const cookie = this.cookieHeader();
    if (cookie) requestHeaders.Cookie = cookie;
    return fetch(`${this.baseUrl}${pathname}`, { headers: requestHeaders });
  }

  async openStream(cid, uid) {
    const controller = new AbortController();
    const response = await fetch(`${this.baseUrl}/api/stream?cid=${encodeURIComponent(cid)}&uid=${encodeURIComponent(uid)}`, {
      headers: { Cookie: this.cookieHeader() },
      signal: controller.signal,
    });
    assert.equal(response.status, 200, 'SSE /api/stream 应返回 200');
    const events = [];
    (async () => {
      try {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let index;
          while ((index = buffer.indexOf('\n\n')) >= 0) {
            const chunk = buffer.slice(0, index);
            buffer = buffer.slice(index + 2);
            let event = 'message';
            let dataText = '';
            for (const line of chunk.split('\n')) {
              if (line.startsWith('event:')) event = line.slice(6).trim();
              else if (line.startsWith('data:')) dataText += line.slice(5).trim();
            }
            if (!dataText) continue;
            try {
              events.push({ event, data: JSON.parse(dataText) });
            } catch {
              events.push({ event, data: dataText });
            }
          }
        }
      } catch {
        // aborted
      }
    })();
    return {
      events,
      close() {
        controller.abort();
      },
      async waitFor(event, predicate = () => true, timeout = 5000) {
        const deadline = Date.now() + timeout;
        while (Date.now() < deadline) {
          const hit = events.find((item) => item.event === event && predicate(item.data));
          if (hit) return hit.data;
          await sleep(25);
        }
        throw new Error(`等待 SSE 事件 ${event} 超时。已收到：${[...new Set(events.map((item) => item.event))].join(', ')}`);
      },
    };
  }
}

function startApp(baseUrl) {
  const appPort = Number(new URL(baseUrl).port);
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
  const child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  child.stdout.on('data', (chunk) => appLogs.push(String(chunk)));
  child.stderr.on('data', (chunk) => appLogs.push(String(chunk)));
  return child;
}

async function main() {
  const appPort = await getFreePort();
  const baseUrl = `http://127.0.0.1:${appPort}`;
  appProcess = startApp(baseUrl);
  await waitForHealth(baseUrl);

  const guest = new TestClient(baseUrl);
  const karl = new TestClient(baseUrl);
  const sophie = new TestClient(baseUrl);
  const benjamin = new TestClient(baseUrl);
  const emma = new TestClient(baseUrl);

  console.log('\n[1] 新页面资源与未登录保护');
  {
    const home = await guest.request('/');
    assert.equal(home.response.status, 200);
    for (const id of ['voiceBtn', 'voiceRecorder', 'privateCallBtn', 'callOverlay', 'pushToggle', 'privateVoiceBtn']) {
      assert.match(home.text, new RegExp(`id="${id}"`), `首页应有 #${id}`);
    }
    const sw = await guest.request('/sw.js');
    assert.equal(sw.response.status, 200);
    assert.match(sw.text, /addEventListener\('push'/);
    const icon = await guest.raw('/branding/53-logo-icon.png');
    assert.equal(icon.status, 200);
    assert.match(icon.headers.get('content-type') || '', /image\/png/);
    assert.equal((await guest.request('/api/messages/voice', { method: 'POST', body: {} })).response.status, 401);
    assert.equal((await guest.request('/api/calls/offer', { method: 'POST', body: {} })).response.status, 401);
    assert.equal((await guest.request('/api/calls/answer', { method: 'POST', body: {} })).response.status, 401);
    assert.equal((await guest.request('/api/calls/ice', { method: 'POST', body: {} })).response.status, 401);
    assert.equal((await guest.request('/api/calls/hangup', { method: 'POST', body: {} })).response.status, 401);
    assert.equal((await guest.request('/api/push/status')).response.status, 401);
    assert.equal((await guest.request('/api/push/subscribe', { method: 'POST', body: {} })).response.status, 401);
    assert.equal((await guest.raw('/api/voice/not-a-real-id')).status, 401);
    pass('首页有录音、通话和离线通知入口；sw.js 与通知图标可访问；所有新接口都要求登录');
  }

  console.log('\n[2] 注册测试账号并保持在线（SSE）');
  let karlCid = '';
  let karlUid = '';
  let sophieCid = '';
  let sophieUid = '';
  {
    for (const [client, name, role] of [
      [karl, 'Karl', 'user'],
      [sophie, 'Sophie', 'user'],
      [benjamin, 'Benjamin', 'admin'],
      [emma, 'Emma', 'user'],
    ]) {
      const response = await client.request('/api/auth/signup', {
        method: 'POST',
        body: { name, password: `${name.toLowerCase()}-pass-123`, confirmPassword: `${name.toLowerCase()}-pass-123`, role },
      });
      assert.equal(response.response.status, 201, JSON.stringify(response.data));
    }
    karlCid = 'karl-cid-001';
    karlUid = 'karl-uid-001';
    sophieCid = 'sophie-cid-001';
    sophieUid = 'sophie-uid-001';
    const karlStream = await karl.openStream(karlCid, karlUid);
    await karlStream.waitFor('init');
    const sophieStream = await sophie.openStream(sophieCid, sophieUid);
    await sophieStream.waitFor('init');
    globalThis.__streams = { karlStream, sophieStream };
    pass('Karl 和 Sophie 登录并连上实时消息通道');
  }

  const { karlStream, sophieStream } = globalThis.__streams;

  console.log('\n[3] 语音消息：公开、私聊、权限、Range 与撤回清理');
  let publicVoiceId = '';
  let privateVoiceId = '';
  const audioBytes = Buffer.from('fake-webm-opus-audio-data-0123456789', 'utf8');
  const audioDataUrl = `data:audio/webm;codecs=opus;base64,${audioBytes.toString('base64')}`;
  {
    const created = await karl.request('/api/messages/voice', {
      method: 'POST',
      body: { cid: karlCid, data: audioDataUrl, durationMs: 1234, mime: 'audio/webm;codecs=opus' },
    });
    assert.equal(created.response.status, 201, JSON.stringify(created.data));
    const msg = created.data.message;
    publicVoiceId = msg.id;
    assert.equal(msg.kind, 'voice');
    assert.equal(msg.name, 'Karl');
    assert.equal(msg.text, '[语音消息]');
    assert.equal(msg.voice.mime, 'audio/webm;codecs=opus');
    assert.equal(msg.voice.durationMs, 1234);
    assert.equal(msg.voice.size, audioBytes.length);
    const seenBySophie = await sophieStream.waitFor('message', (item) => item.id === publicVoiceId);
    assert.equal(seenBySophie.kind, 'voice');
    assert.equal((await karlStream.waitFor('message', (item) => item.id === publicVoiceId)).id, publicVoiceId);

    const audio = await sophie.raw(`/api/voice/${publicVoiceId}`);
    assert.equal(audio.status, 200);
    assert.match(audio.headers.get('content-type') || '', /^audio\/webm;codecs=opus/i);
    assert.equal(audio.headers.get('accept-ranges'), 'bytes');
    const audioBuffer = Buffer.from(await audio.arrayBuffer());
    assert.deepEqual(audioBuffer, audioBytes);

    const partial = await sophie.raw(`/api/voice/${publicVoiceId}`, { Range: 'bytes=0-3' });
    assert.equal(partial.status, 206);
    assert.equal(partial.headers.get('content-range'), `bytes 0-3/${audioBytes.length}`);
    assert.equal(Buffer.from(await partial.arrayBuffer()).toString('utf8'), 'fake');
    assert.equal((await guest.raw(`/api/voice/${publicVoiceId}`)).status, 401);

    const badMime = await karl.request('/api/messages/voice', {
      method: 'POST',
      body: { cid: karlCid, data: 'data:text/html;base64,PHNjcmlwdD4=', durationMs: 1000 },
    });
    assert.equal(badMime.response.status, 400);
    const tooLong = await karl.request('/api/messages/voice', {
      method: 'POST',
      body: { cid: karlCid, data: audioDataUrl, durationMs: 60001 },
    });
    assert.equal(tooLong.response.status, 400);

    const privateCreated = await karl.request('/api/messages/voice', {
      method: 'POST',
      body: { cid: karlCid, data: audioDataUrl, durationMs: 2500, to: 'Sophie' },
    });
    assert.equal(privateCreated.response.status, 201, JSON.stringify(privateCreated.data));
    privateVoiceId = privateCreated.data.message.id;
    assert.equal(privateCreated.data.private, true);
    assert.equal(privateCreated.data.message.kind, 'voice');
    assert.equal(privateCreated.data.message.from, 'Karl');
    assert.equal(privateCreated.data.message.to, 'Sophie');
    assert.equal(privateCreated.data.message.voice.durationMs, 2500);
    const pmSeen = await sophieStream.waitFor('privateMessage', (item) => item.id === privateVoiceId);
    assert.equal(pmSeen.kind, 'voice');
    assert.equal((await benjamin.raw(`/api/voice/${privateVoiceId}`)).status, 403, '其他同学不能听私聊语音');
    assert.equal((await sophie.raw(`/api/voice/${privateVoiceId}`)).status, 200, '接收者能听私聊语音');
    assert.equal((await karl.raw(`/api/voice/${privateVoiceId}`)).status, 200, '发送者能听私聊语音');

    const db = new DatabaseSync(path.join(tempDataDir, 'chatroom.db'), { readOnly: true });
    const rows = db.prepare('SELECT id, scope, from_name, to_name, mime, duration_ms, size FROM voice_clips ORDER BY created_at ASC').all();
    db.close();
    assert.equal(rows.length, 2);
    assert.equal(rows[0].scope, 'public');
    assert.equal(rows[1].scope, 'private');
    assert.equal(rows[1].to_name, 'Sophie');

    // 发出去的公开语音 2 分钟内可以撤回，撤回后语音文件也一起清理
    const recalled = await karl.request(`/api/messages/${publicVoiceId}/recall`, { method: 'POST', body: { cid: karlCid } });
    assert.equal(recalled.response.status, 200, JSON.stringify(recalled.data));
    assert.equal((await sophie.raw(`/api/voice/${publicVoiceId}`)).status, 404, '撤回后语音文件应被清理');
    pass('公开/私聊语音可发送和播放，私聊有权限控制，支持 Range，撤回后语音文件被清理');
  }

  console.log('\n[4] 语音通话信令：呼叫、接听、ICE、挂断、拒绝、占线、离线');
  {
    const bad = await karl.request('/api/calls/offer', { method: 'POST', body: { to: 'Sophie', sdp: '' } });
    assert.equal(bad.response.status, 400);

    let result = await karl.request('/api/calls/offer', { method: 'POST', body: { to: 'Sophie', sdp: 'v=0 fake-offer-sdp' } });
    assert.equal(result.response.status, 200, JSON.stringify(result.data));
    const callId = result.data.callId;
    assert.ok(callId);
    const offer = await sophieStream.waitFor('callOffer', (item) => item.callId === callId);
    assert.equal(offer.from, 'Karl');
    assert.equal(offer.sdp, 'v=0 fake-offer-sdp');

    // caller 不能替 callee 接听
    assert.equal((await karl.request('/api/calls/answer', { method: 'POST', body: { callId, sdp: 'v=0 answer' } })).response.status, 403);

    const candidateKarl = { candidate: 'candidate:1 1 udp 2122260223 192.168.1.2 50000 typ host', sdpMid: '0', sdpMLineIndex: 0 };
    assert.equal((await karl.request('/api/calls/ice', { method: 'POST', body: { callId, candidate: candidateKarl } })).response.status, 200);
    const iceAtSophie = await sophieStream.waitFor('callIce', (item) => item.callId === callId);
    assert.equal(iceAtSophie.candidate.candidate, candidateKarl.candidate);

    result = await sophie.request('/api/calls/answer', { method: 'POST', body: { callId, sdp: 'v=0 fake-answer-sdp' } });
    assert.equal(result.response.status, 200, JSON.stringify(result.data));
    const answer = await karlStream.waitFor('callAnswer', (item) => item.callId === callId);
    assert.equal(answer.sdp, 'v=0 fake-answer-sdp');

    const candidateSophie = { candidate: 'candidate:2 1 udp 2122260223 192.168.1.3 50001 typ host', sdpMid: '0', sdpMLineIndex: 0 };
    assert.equal((await sophie.request('/api/calls/ice', { method: 'POST', body: { callId, candidate: candidateSophie } })).response.status, 200);
    const iceAtKarl = await karlStream.waitFor('callIce', (item) => item.callId === callId);
    assert.equal(iceAtKarl.candidate.candidate, candidateSophie.candidate);

    // 正在通话时不能再打 / 不能被打
    assert.equal((await karl.request('/api/calls/offer', { method: 'POST', body: { to: 'Sophie', sdp: 'v=0 again' } })).response.status, 409);
    assert.equal((await benjamin.request('/api/calls/offer', { method: 'POST', body: { to: 'Sophie', sdp: 'v=0 busy' } })).response.status, 409);

    // 非法候选人
    assert.equal((await karl.request('/api/calls/ice', { method: 'POST', body: { callId, candidate: { candidate: 123 } } })).response.status, 400);

    assert.equal((await karl.request('/api/calls/hangup', { method: 'POST', body: { callId, reason: 'ended' } })).response.status, 200);
    const ended = await sophieStream.waitFor('callEnded', (item) => item.callId === callId);
    assert.equal(ended.reason, 'ended');
    // 挂断后重打，这次对方拒绝
    result = await karl.request('/api/calls/offer', { method: 'POST', body: { to: 'Sophie', sdp: 'v=0 offer-2' } });
    assert.equal(result.response.status, 200);
    const callId2 = result.data.callId;
    await sophieStream.waitFor('callOffer', (item) => item.callId === callId2);
    assert.equal((await sophie.request('/api/calls/hangup', { method: 'POST', body: { callId: callId2, reason: 'declined' } })).response.status, 200);
    const declined = await karlStream.waitFor('callEnded', (item) => item.callId === callId2);
    assert.equal(declined.reason, 'declined');

    // 陌生人 / 不在线 / 未注册
    assert.equal((await karl.request('/api/calls/offer', { method: 'POST', body: { to: 'Emma', sdp: 'v=0 offline' } })).response.status, 409);
    assert.equal((await karl.request('/api/calls/offer', { method: 'POST', body: { to: 'Nobody', sdp: 'v=0 unknown' } })).response.status, 404);
    assert.equal((await karl.request('/api/calls/offer', { method: 'POST', body: { to: 'Karl', sdp: 'v=0 self' } })).response.status, 400);
    pass('offer/answer/ice/hangup 全流程正常；占线、离线、未注册、越权和非法参数都被拦截');
  }

  console.log('\n[5] 离线通知（Web Push）：VAPID、订阅保存、退订、加密测试向量');
  {
    const status = await karl.getJson('/api/push/status');
    assert.equal(typeof status.publicKey, 'string');
    assert.ok(status.publicKey.length >= 80, 'VAPID 公钥应为未压缩的 P-256 点');
    assert.equal(status.subscriptions, 0);
    const statusAgain = await karl.getJson('/api/push/status');
    assert.equal(statusAgain.publicKey, status.publicKey, 'VAPID 公钥应保持一致');

    const goodSub = {
      endpoint: 'https://example.com/g53-push-test-endpoint',
      expirationTime: null,
      keys: {
        p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
        auth: 'BTBZMqHH6r4Tts7J_aSIgg',
      },
    };
    assert.equal((await karl.request('/api/push/subscribe', { method: 'POST', body: { subscription: goodSub } })).response.status, 200);
    assert.equal((await karl.getJson('/api/push/status')).subscriptions, 1);
    assert.equal((await karl.request('/api/push/subscribe', { method: 'POST', body: { subscription: { ...goodSub, endpoint: 'http://insecure.example.com/x' } } })).response.status, 400);
    assert.equal((await karl.request('/api/push/subscribe', { method: 'POST', body: { subscription: { ...goodSub, keys: { p256dh: '', auth: '' } } } })).response.status, 400);

    // 其他账号不能退订 Karl 的订阅
    assert.equal((await benjamin.request('/api/push/unsubscribe', { method: 'POST', body: { endpoint: goodSub.endpoint } })).response.status, 200);
    assert.equal((await karl.getJson('/api/push/status')).subscriptions, 1);

    const db = new DatabaseSync(path.join(tempDataDir, 'chatroom.db'), { readOnly: true });
    const row = db.prepare('SELECT name_key, name, p256dh, auth, endpoint FROM push_subscriptions').get();
    const vapidRow = db.prepare("SELECT value FROM settings WHERE key = 'web_push_vapid'").get();
    db.close();
    assert.equal(row.name_key, 'karl');
    assert.equal(row.endpoint, goodSub.endpoint);
    assert.equal(row.p256dh, goodSub.keys.p256dh);
    assert.match(vapidRow.value, /privateKeyJwk/);

    assert.equal((await karl.request('/api/push/unsubscribe', { method: 'POST', body: { endpoint: goodSub.endpoint } })).response.status, 200);
    assert.equal((await karl.getJson('/api/push/status')).subscriptions, 0);

    // RFC 8291 §5 官方向量：加密结果必须逐字节一致
    const expected = 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN';
    const encrypted = encryptWebPushPayload(
      { p256dh: goodSub.keys.p256dh, auth: goodSub.keys.auth },
      Buffer.from('V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24', 'base64url'),
      { salt: 'DGv6ra1nlYgDCS1FRnbzlw', senderPrivateKey: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', recordSize: 4096 },
    );
    assert.equal(encrypted.toString('base64url'), expected);
    pass('VAPID 公钥可复用，订阅按账号隔离，退订只影响自己；Web Push 加密通过 RFC 8291 官方向量');
  }

  console.log('\n[6] 重启服务器后语音消息仍在（从数据库恢复）');
  {
    karlStream.close();
    sophieStream.close();
    await sleep(300);
    appProcess.kill();
    await sleep(500);
    appProcess = startApp(baseUrl);
    await waitForHealth(baseUrl);

    const sophieReloaded = new TestClient(baseUrl);
    sophieReloaded.cookies = sophie.cookies;
    const stream2 = await sophieReloaded.openStream('sophie-cid-002', 'sophie-uid-002');
    const init = await stream2.waitFor('init', () => true, 8000);
    const privateVoice = (init.privateMessages || []).find((item) => item.id === privateVoiceId);
    assert.ok(privateVoice, '重启后应该还能读到私聊语音消息');
    assert.equal(privateVoice.kind, 'voice');
    assert.equal(privateVoice.voice.durationMs, 2500);
    assert.equal(privateVoice.voice.mime, 'audio/webm;codecs=opus');
    assert.equal((init.messages || []).some((item) => item.id === publicVoiceId), false, '已撤回的公开语音不应再出现');
    stream2.close();
    pass('重启服务器后，私聊语音的 kind / 时长 / 格式都能从数据库恢复');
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
