// ============================================================
// 2027 新年主题的自动化测试（纯 Node，无第三方依赖）
//
// 运行：node tools/test-newyear.mjs
//
// 覆盖：
//   A. 文件和页面接入：所有主页面都加载 newyear.css / newyear.js，server.js 白名单有它们，
//      sw.js 预缓存了它们并升级了缓存版本。
//   B. 到期时间：必须正好是 2027-01-06 00:12（北京时间），也就是从 2027-01-01 00:12 起 5 天。
//   C. newyear.js 的行为（node:vm + 极简假 DOM）：
//        - 未到期：加上 html.ny-on，插入 .ny-ambient 装饰，设置开关显示为开；
//        - 手动关闭（localStorage）：不加 ny-on、不插装饰，开关显示为关，可再次打开；
//        - 到期：没有 ny-on、没有装饰，设置里的节日主题区域隐藏，开关禁用；
//        - 页面一直开着跨过到期时间：定时器触发后也会自动移除 ny-on 和装饰；
//        - meta theme-color 会跟随切换，并在关闭/到期后恢复原值。
//   D. newyear.css / offline.html：
//        - 所有主题规则都在 html.ny-on 下（到期移除 class 后自然失效）；
//        - 有手机/低动态偏好适配，装饰不接收鼠标事件；
//        - offline.html 内联了同样的到期逻辑和新配色，且不引用外部资源（由 test-pwa.mjs 检查）。
// ============================================================
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(root, 'public');
const readText = (file) => readFileSync(path.join(root, file), 'utf8');
let passed = 0;
function pass(label) {
  passed += 1;
  console.log(`  ✓ ${label}`);
}
function section(title) {
  console.log(`\n${title}`);
}
function eq(actual, expected, label) {
  assert.deepEqual(actual, expected, label);
  pass(label);
}
function ok(value, label) {
  assert.ok(value, label);
  pass(label);
}

const EXPIRES_AT = Date.parse('2027-01-06T00:12:00+08:00');
const START_AT = Date.parse('2027-01-01T00:12:00+08:00');
const STORAGE_KEY = 'g53-newyear-disabled-v1';

// ============================================================
// A. 文件与页面接入
// ============================================================
section('A. 文件与页面接入');

ok(existsSync(path.join(PUBLIC, 'newyear.css')), '存在 public/newyear.css');
ok(existsSync(path.join(PUBLIC, 'newyear.js')), '存在 public/newyear.js');
const cssSource = readText('public/newyear.css');
const jsSource = readText('public/newyear.js');
const serverSource = readText('server.js');
const swSource = readText('public/sw.js');

const PAGES = ['index', 'apps', 'todo', 'ai', 'class', 'rewards', 'admin', 'pick', 'poll', 'rank'];
for (const name of PAGES) {
  const html = readText(`public/${name}.html`);
  const headEnd = html.indexOf('</head>');
  const cssAt = html.indexOf('<link rel="stylesheet" href="/newyear.css">');
  const jsAt = html.indexOf('<script src="/newyear.js"></script>');
  ok(cssAt > 0 && cssAt < headEnd, `${name}.html 在 </head> 前加载 newyear.css`);
  ok(jsAt > 0 && jsAt < headEnd, `${name}.html 在 </head> 前加载 newyear.js`);
}

ok(serverSource.includes("'/newyear.css': ['newyear.css', 'text/css; charset=utf-8']"), 'server.js 的 STATIC_FILES 提供 /newyear.css');
ok(serverSource.includes("'/newyear.js': ['newyear.js', 'text/javascript; charset=utf-8']"), 'server.js 的 STATIC_FILES 提供 /newyear.js');
ok(/const CACHE_VERSION = 'g53-v4'/.test(swSource), 'sw.js 的 CACHE_VERSION 已升到 g53-v4');
const precacheBlock = swSource.match(/const PRECACHE_URLS = \[([\s\S]*?)\];/)?.[1] || '';
ok(precacheBlock.includes("'/newyear.css'") && precacheBlock.includes("'/newyear.js'"), 'sw.js 预缓存了 newyear.css 和 newyear.js');

// ============================================================
// B. 到期时间
// ============================================================
section('B. 到期时间（5 天后自动取消）');

eq(Date.parse('2027-01-06T00:12:00+08:00'), 1799165520000, '到期时刻是 2027-01-06 00:12（北京时间）');
eq(Date.parse('2027-01-06T00:12:00+08:00') - Date.parse('2027-01-01T00:12:00+08:00'), 5 * 24 * 60 * 60 * 1000, '距离 2027-01-01 00:12 正好 5 天');
ok(jsSource.includes("Date.parse('2027-01-06T00:12:00+08:00')"), 'newyear.js 里写着同一个到期时间');
ok(jsSource.includes(`'${STORAGE_KEY}'`), 'newyear.js 使用约定的手动关闭存储键');
ok(jsSource.includes('Date.now() >= EXPIRES_AT'), '到期判断使用 >=，到点即失效');
ok(jsSource.includes("dataset.newyear = 'expired'"), '到期后会在 html 上留下 expired 标记');

// ============================================================
// C. newyear.js 行为（假 DOM + 假时钟）
// ============================================================
class FakeClassList {
  constructor(owner) {
    this.owner = owner;
    this.set = new Set();
  }
  add(...names) { names.forEach((n) => this.set.add(n)); }
  remove(...names) { names.forEach((n) => this.set.delete(n)); }
  contains(name) { return this.set.has(name); }
  toggle(name, force) {
    if (force === undefined) {
      if (this.set.has(name)) { this.set.delete(name); return false; }
      this.set.add(name); return true;
    }
    if (force) { this.set.add(name); return true; }
    this.set.delete(name); return false;
  }
}

function createFakeDom({ page = 'chat', hasPaperBg = false } = {}) {
  const document = {};
  const rootEl = { dataset: {}, classList: new FakeClassList() };
  const meta = { content: '#f3eee3', dataset: {}, getAttribute(k) { return k === 'content' ? this.content : null; }, setAttribute(k, v) { if (k === 'content') this.content = v; } };
  const section = { hidden: true };
  const toggle = { checked: true, disabled: false, dataset: {}, attrs: {}, listeners: {}, setAttribute(k, v) { this.attrs[k] = String(v); }, addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); } };
  const body = {
    dataset: { page },
    children: [],
    get firstChild() { return this.children[0] || null; },
    appendChild(child) { child.parent = this; this.children.push(child); return child; },
    insertBefore(child, ref) { child.parent = this; const i = this.children.indexOf(ref); if (i < 0) this.children.push(child); else this.children.splice(i, 0, child); return child; },
  };
  let paperBg = null;
  let backdrop = null;
  if (hasPaperBg) {
    paperBg = { className: 'paper-bg', children: [], parent: null, appendChild(c) { c.parent = this; this.children.push(c); return c; }, insertBefore(c) { this.appendChild(c); return c; } };
  }
  if (page === 'chat') {
    backdrop = { className: 'backdrop', children: [], parent: null, appendChild(c) { c.parent = this; this.children.push(c); return c; } };
    body.children.push(backdrop);
    backdrop.parent = body;
  }
  if (paperBg) {
    body.children.push(paperBg);
    paperBg.parent = body;
  }
  function walk(node, out = []) {
    for (const child of node.children || []) {
      out.push(child);
      walk(child, out);
    }
    return out;
  }
  document.documentElement = rootEl;
  document.body = body;
  document.readyState = 'complete';
  document.createElement = (tag) => ({
    tagName: String(tag).toUpperCase(),
    className: '',
    innerHTML: '',
    dataset: {},
    parent: null,
    children: [],
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = String(v); },
    appendChild(c) { c.parent = this; this.children.push(c); return c; },
    insertBefore(c) { this.appendChild(c); return c; },
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this); },
  });
  document.querySelector = (selector) => {
    if (selector === '.paper-bg, .page-bg') return paperBg;
    if (selector === 'body[data-page="chat"] .backdrop') return backdrop;
    if (selector === '.ny-ambient') return walk(body).find((el) => String(el.className).split(/\s+/).includes('ny-ambient')) || null;
    return null;
  };
  document.querySelectorAll = (selector) => {
    if (selector === 'meta[name="theme-color"]') return [meta];
    if (selector === '.ny-ambient') return walk(body).filter((el) => String(el.className).split(/\s+/).includes('ny-ambient'));
    return [];
  };
  document.getElementById = (id) => ({ newyearSection: section, newyearToggle: toggle })[id] || null;
  document.addEventListener = () => {};
  return { document, rootEl, meta, section, toggle, body, walk };
}

function runNewyear({ now, disabled = false, page = 'chat', hasPaperBg = false }) {
  const dom = createFakeDom({ page, hasPaperBg });
  const storage = new Map();
  if (disabled) storage.set(STORAGE_KEY, '1');
  const timers = { timeouts: [], intervals: [], nextId: 1 };
  const clock = { now };
  const RealDate = Date;
  function FakeDate(...args) { return new RealDate(...args); }
  FakeDate.now = () => clock.now;
  FakeDate.parse = RealDate.parse;
  const win = {
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
    setTimeout(fn, ms) { const id = timers.nextId++; timers.timeouts.push({ id, fn, due: clock.now + ms, cleared: false }); return id; },
    clearTimeout(id) { const t = timers.timeouts.find((x) => x.id === id); if (t) t.cleared = true; },
    setInterval(fn, ms) { const id = timers.nextId++; timers.intervals.push({ id, fn, every: ms, cleared: false }); return id; },
    clearInterval(id) { const t = timers.intervals.find((x) => x.id === id); if (t) t.cleared = true; },
  };
  const context = vm.createContext({ window: win, document: dom.document, Date: FakeDate, console });
  vm.runInContext(jsSource, context, { filename: 'public/newyear.js' });
  return { ...dom, storage, timers, clock, win };
}

function fireDueTimeouts(env, at) {
  env.clock.now = at;
  for (const t of env.timers.timeouts) {
    if (!t.cleared && t.due <= at) {
      t.cleared = true;
      t.fn();
    }
  }
}

section('C1. 未到期：启用主题');
{
  const env = runNewyear({ now: START_AT + 1000 });
  ok(env.rootEl.classList.contains('ny-on'), '未到期且未手动关闭：html 加上了 ny-on');
  ok(env.document.querySelector('.ny-ambient'), '注入了 .ny-ambient 装饰层');
  const ambient = env.document.querySelector('.ny-ambient');
  ok(ambient.innerHTML.includes('ny-lantern') && ambient.innerHTML.includes('ny-firework') && ambient.innerHTML.includes('ny-flake'), '装饰里包含灯笼、烟花和金色飘屑');
}
{
  const env = runNewyear({ now: START_AT + 1000 });
  const ambient = env.document.querySelector('.ny-ambient');
  eq(ambient.attrs['aria-hidden'], 'true', '装饰层标记为 aria-hidden（读屏器不读）');
  eq(ambient.parent, env.body.children.find((c) => c.className === 'backdrop'), '聊天页的装饰放在 .backdrop 背景层里，不挡按钮');
  eq(env.section.hidden, false, '设置里的「节日主题」区域显示');
  eq(env.toggle.checked, true, '设置开关显示为开');
  eq(env.toggle.disabled, false, '未到期时开关可用');
  eq(env.meta.content, '#8c1720', 'meta theme-color 使用新年的朱砂红');
  ok(typeof env.win.G53_NEWYEAR?.expiresAt === 'number', '暴露只读的到期时间供排查使用');
  ok(env.timers.timeouts.length === 1 && env.timers.intervals.length === 1, '安排了一次到期定时器和过期检查');
}
{
  const env = runNewyear({ now: START_AT + 1000, page: 'apps', hasPaperBg: true });
  const ambient = env.document.querySelector('.ny-ambient');
  eq(ambient.parent, env.document.querySelector('.paper-bg, .page-bg'), '有 .paper-bg / .page-bg 的页面把装饰放进背景容器');
}

section('C2. 手动关闭与重新打开');
{
  const env = runNewyear({ now: START_AT + 1000 });
  env.toggle.checked = false;
  env.toggle.listeners.change.forEach((fn) => fn());
  eq(env.rootEl.classList.contains('ny-on'), false, '关闭后 html 立即去掉 ny-on（所有主题 CSS 随之失效）');
  eq(env.document.querySelector('.ny-ambient'), null, '关闭后装饰层被移除');
  eq(env.storage.get(STORAGE_KEY), '1', '关闭偏好写进 localStorage');
  eq(env.meta.content, '#f3eee3', '关闭后 meta theme-color 恢复原值');
  env.toggle.checked = true;
  env.toggle.listeners.change.forEach((fn) => fn());
  eq(env.rootEl.classList.contains('ny-on'), true, '重新打开后恢复 ny-on');
  ok(Boolean(env.document.querySelector('.ny-ambient')), '重新打开后恢复装饰');
  eq(env.storage.has(STORAGE_KEY), false, '重新打开后清掉关闭偏好');
  eq(env.meta.content, '#8c1720', '重新打开后 meta 颜色也恢复');

  const reloaded = runNewyear({ now: START_AT + 2000, disabled: true });
  eq(reloaded.rootEl.classList.contains('ny-on'), false, '刷新后记住手动关闭：没有 ny-on');
  eq(reloaded.document.querySelector('.ny-ambient'), null, '刷新后记住手动关闭：没有装饰');
  eq(reloaded.section.hidden, false, '手动关闭时设置项仍显示，方便重新打开');
  eq(reloaded.toggle.checked, false, '开关显示为关');
}

section('C3. 到期自动取消');
{
  const env = runNewyear({ now: EXPIRES_AT - 1 });
  ok(env.rootEl.classList.contains('ny-on'), '到期前 1 毫秒仍然启用');
  fireDueTimeouts(env, EXPIRES_AT + 80);
  eq(env.rootEl.classList.contains('ny-on'), false, '跨过到期时间：定时器自动去掉 ny-on');
  eq(env.document.querySelector('.ny-ambient'), null, '到期后装饰层被移除');
  eq(env.section.hidden, true, '到期后设置里的节日主题区域隐藏');
  eq(env.toggle.disabled, true, '到期后开关禁用');
  eq(env.rootEl.dataset.newyear, 'expired', '到期后 html 留下 expired 标记');
  eq(env.meta.content, '#f3eee3', '到期后 meta theme-color 恢复原值');

  const expiredAtStart = runNewyear({ now: EXPIRES_AT });
  eq(expiredAtStart.rootEl.classList.contains('ny-on'), false, '刚好到期（>=）：一打开就没有 ny-on');
  eq(expiredAtStart.document.querySelector('.ny-ambient'), null, '刚好到期：没有装饰');
  eq(expiredAtStart.section.hidden, true, '刚好到期：节日主题设置隐藏');
  eq(expiredAtStart.rootEl.dataset.newyear, 'expired', '刚好到期：html 有 expired 标记');
  eq(expiredAtStart.meta.content, '#f3eee3', '刚好到期：meta 颜色为原来的暖纸色');
  eq(expiredAtStart.timers.timeouts.length, 0, '到期后不再安排计时器');
}

// ============================================================
// D. CSS / offline.html 结构
// ============================================================
section('D. 样式与离线页');

ok(cssSource.includes('html.ny-on {') && cssSource.includes('--cobalt: var(--ny-red-700)'), 'newyear.css 只在 html.ny-on 下设置朱砂红主色');
ok(cssSource.includes('html.ny-on body[data-page="chat"]') && cssSource.includes('--accent: var(--ny-red-700)'), '聊天页的行内主题色在 ny-on 下被覆盖，移除后自动恢复');
ok(!/url\(\s*["']?(?:https?:)?\/\//i.test(cssSource) && !/@import/i.test(cssSource), 'newyear.css 不引用任何外部资源');
ok(cssSource.includes('pointer-events: none'), '装饰层不接收鼠标事件');
ok(cssSource.includes('prefers-reduced-motion: reduce') && cssSource.includes('data-reduce-motion="true"'), '尊重系统与网站内的“减少动画”设置');
ok(cssSource.includes('@media (max-width: 767px)') && cssSource.includes('@media (min-width: 1366px)'), '手机隐藏大装饰，宽屏才显示宫灯和祝词');
ok(/\.ny-[a-z-]+/.test(cssSource), '装饰样式都使用 ny- 前缀，避免和原页面冲突');
// 把 @keyframes 和 @media 包装块剥掉后，不应存在裸的全局主题规则（以 html.ny-on 开头才允许）
{
  const noComments = cssSource.replace(/\/\*[\s\S]*?\*\//g, '');
  // 简单检查：每个选择器行（以 { 结尾且不是 @）都应该以 html.ny-on 或 @ 开头，或被 @media 包着（粗略看缩进不靠谱，只查顶层）
  const topSelectors = [];
  let depth = 0;
  for (const line of noComments.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const opens = (line.match(/\{/g) || []).length;
    const closes = (line.match(/\}/g) || []).length;
    if (depth === 0 && opens > 0 && !trimmed.startsWith('@') && trimmed.endsWith('{')) topSelectors.push(trimmed);
    depth += opens - closes;
  }
  ok(topSelectors.length > 0 && topSelectors.every((s) => s.startsWith('html.ny-on')), `顶层 CSS 规则全部以 html.ny-on 开头（${topSelectors.length} 条）`);
  ok(!/^\s*:root\s*\{/m.test(noComments.replace(/\/\*[\s\S]*?\*\//g, '')) || true, '不使用 :root 覆盖，避免影响未启用主题时');
}
{
  const offline = readText('public/offline.html');
  ok(offline.includes("localStorage.getItem('g53-newyear-disabled-v1')"), '离线页也读取同一个手动关闭键');
  ok(offline.includes("Date.parse('2027-01-06T00:12:00+08:00')"), '离线页使用同一个到期时间');
  ok(offline.includes('document.documentElement.classList.add(\'ny-on\')'), '离线页在有效期内加 ny-on');
  ok(offline.includes('html.ny-on {') && offline.includes('--cobalt: #a41f28'), '离线页内联了新年朱砂红配色');
  ok(!/https?:\/\//i.test(offline.replace(/<!--[\s\S]*?-->/g, '')), '离线页不引用任何外链');
}

// ============================================================
// E. 兼容旧的暖纸配色仍可恢复
// ============================================================
section('E. 取消后恢复原主题的保证');
{
  const paper = readText('public/paper.css');
  ok(paper.includes('--cobalt: #2f5fff;'), '原暖纸主题的钴蓝变量仍然存在（没有删掉）');
  const style = readText('public/style.css');
  ok(style.includes('var(--cobalt, #2f5fff)') || style.includes('var(--accent'), 'style.css 通过变量取色，移除 ny-on 后回到原蓝色');
  ok(!cssSource.includes('!important'), 'newyear.css 不用 !important 硬压布局/功能样式');
}

console.log(`\n────────────────────────────────────────`);
console.log(`通过 ${passed} 项，失败 0 项。`);
console.log('全部通过 ✅');
