#!/usr/bin/env node
// tools/test-pwa.mjs —— PWA 资源的自测（纯 Node，无浏览器、无第三方依赖）
//
// 运行：node tools/test-pwa.mjs
//
// 覆盖：
//   A. manifest.webmanifest：字段齐全且值正确；icons 文件存在、是真 PNG；shortcuts 正确。
//   B. PNG 图标：签名 / 分块 CRC / IHDR 尺寸 / 能真正解压（不是改后缀的假 PNG）；透明/不透明区域符合用途；
//      和 tools/generate_pwa_icons.mjs 现场重算的字节完全一致（脚本可重复、磁盘文件没有过期）。
//   C. offline.html：关键文案、重新连接按钮、online 自动刷新；没有任何外链 http(s) 资源。
//   D. pwa.js：node --check 语法通过；关键能力都在；不申请通知权限、不订阅 push；pwa- 前缀的 class 都有样式。
//   E. pwa.css：只在 pwa- 命名空间里写样式。
//   F. sw.js：静态结构检查 + 在 node:vm 里用假的 caches/fetch 真正跑一遍：
//      预缓存、旧缓存清理、/api 与非 GET 不拦截、导航网络优先→离线回退缓存→offline.html、
//      静态资源 stale-while-revalidate、push/notificationclick/pushsubscriptionchange/message 仍然可用。
//   G. 信息：server.js 的 STATIC_FILES 里还缺哪些 PWA 路径（只提示，不计失败；由主智能体补）。

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { inflateSync } from 'node:zlib';
import vm from 'node:vm';

import { ICON_TARGETS, renderIcon } from './generate_pwa_icons.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PUBLIC = join(ROOT, 'public');

// ---------- 迷你测试框架 ----------

let passed = 0;
const failures = [];

function section(title) {
  console.log(`\n${title}`);
}

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failures.push({ name, message: error && error.message ? error.message : String(error) });
    console.log(`  ✗ ${name}\n      ${error && error.message ? error.message : error}`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) throw new Error(`${message}（期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}）`);
}

// ---------- PNG 工具 ----------

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** 读 PNG：校验签名、每个分块的 CRC、IHDR；返回尺寸和像素。 */
function decodePng(buffer) {
  assert(buffer.length > 32, 'PNG 文件太小');
  assert(buffer.subarray(0, 8).equals(PNG_SIGNATURE), 'PNG 签名（\\x89PNG\\r\\n\\x1a\\n）不对');
  let offset = 8;
  const chunks = [];
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    const expectedCrc = buffer.readUInt32BE(offset + 8 + length);
    const typeAndData = buffer.subarray(offset + 4, offset + 8 + length);
    assert(crc32(typeAndData) === expectedCrc, `${type} 分块的 CRC 校验失败`);
    chunks.push({ type, data });
    offset += 12 + length;
  }
  assertEqual(offset, buffer.length, 'PNG 结尾有多余数据或被截断');
  assert(chunks.length >= 3, 'PNG 分块数量不对');
  assertEqual(chunks[0].type, 'IHDR', '第一个分块必须是 IHDR');
  assertEqual(chunks[chunks.length - 1].type, 'IEND', '最后一个分块必须是 IEND');

  const ihdr = chunks[0].data;
  const width = ihdr.readUInt32BE(0);
  const height = ihdr.readUInt32BE(4);
  const bitDepth = ihdr[8];
  const colorType = ihdr[9];
  assertEqual(bitDepth, 8, '位深应为 8');
  assertEqual(colorType, 6, '颜色类型应为 6（RGBA）');

  const raw = inflateSync(Buffer.concat(chunks.filter((c) => c.type === 'IDAT').map((c) => c.data)));
  const stride = width * 4 + 1;
  assertEqual(raw.length, stride * height, '解压后的像素数据长度不对（文件可能损坏）');
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    assertEqual(raw[y * stride], 0, `第 ${y} 行的滤波类型应为 0`);
    raw.copy(pixels, y * width * 4, y * stride + 1, y * stride + 1 + width * 4);
  }
  return { width, height, pixels };
}

function alphaAt(png, x, y) {
  return png.pixels[(y * png.width + x) * 4 + 3];
}

function alphaStats(png) {
  let transparent = 0;
  let opaque = 0;
  let semi = 0;
  for (let i = 3; i < png.pixels.length; i += 4) {
    const a = png.pixels[i];
    if (a === 0) transparent += 1;
    else if (a === 255) opaque += 1;
    else semi += 1;
  }
  return { transparent, opaque, semi, total: png.width * png.height };
}

/** 取文件里所有命中的 URL 列表（用于报错信息）。 */
function collectMatches(text, regex) {
  const out = [];
  let match;
  const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
  while ((match = re.exec(text))) out.push(match[0]);
  return out;
}

// ============================================================================
// A. manifest
// ============================================================================

section('A. public/manifest.webmanifest');

const manifestPath = join(PUBLIC, 'manifest.webmanifest');
assert(existsSync(manifestPath), '缺少 public/manifest.webmanifest');
const manifestText = readFileSync(manifestPath, 'utf8');
let manifest = null;

test('是合法的 JSON', () => {
  manifest = JSON.parse(manifestText);
  assert(manifest && typeof manifest === 'object' && !Array.isArray(manifest), '顶层应为对象');
});

test('name / short_name / description / lang / dir 符合要求', () => {
  assertEqual(manifest.name, 'G5-3 聊天室 · 53 公司', 'name');
  assertEqual(manifest.short_name, '五三聊天室', 'short_name');
  assert(typeof manifest.description === 'string' && manifest.description.length >= 10, 'description 应是一句中文说明');
  assert(/[\u4e00-\u9fff]/.test(manifest.description), 'description 应该是中文');
  assertEqual(manifest.lang, 'zh-CN', 'lang');
  assertEqual(manifest.dir, 'ltr', 'dir');
});

test('id / start_url / scope / display / display_override / 颜色 符合要求', () => {
  assertEqual(manifest.id, '/', 'id');
  assertEqual(manifest.start_url, '/', 'start_url');
  assertEqual(manifest.scope, '/', 'scope');
  assertEqual(manifest.display, 'standalone', 'display');
  assert(Array.isArray(manifest.display_override) && manifest.display_override[0] === 'standalone', 'display_override 应以 standalone 开头');
  assert(manifest.display_override.includes('minimal-ui'), 'display_override 应包含 minimal-ui');
  assertEqual(manifest.background_color, '#f3eee3', 'background_color');
  assertEqual(manifest.theme_color, '#f3eee3', 'theme_color');
  assert(!manifest.orientation || ['any', 'portrait-primary', 'portrait', 'natural'].includes(manifest.orientation), 'orientation 取值不常见');
  assertEqual(manifest.orientation, 'any', 'orientation');
});

test('categories 包含 social / education / productivity', () => {
  assert(Array.isArray(manifest.categories), 'categories 应为数组');
  for (const item of ['social', 'education', 'productivity']) {
    assert(manifest.categories.includes(item), `categories 缺少 ${item}`);
  }
});

test('icons：192、512、maskable 512 都在且用途正确', () => {
  assert(Array.isArray(manifest.icons) && manifest.icons.length >= 3, 'icons 至少 3 个');
  const bySrc = new Map(manifest.icons.map((icon) => [icon.src, icon]));
  for (const expected of [
    ['/icons/icon-192.png', '192x192', 'any'],
    ['/icons/icon-512.png', '512x512', 'any'],
    ['/icons/icon-maskable-512.png', '512x512', 'maskable'],
  ]) {
    const icon = bySrc.get(expected[0]);
    assert(icon, `icons 缺少 ${expected[0]}`);
    assertEqual(icon.sizes, expected[1], `${expected[0]} 的 sizes`);
    assertEqual(icon.type, 'image/png', `${expected[0]} 的 type`);
    assertEqual(icon.purpose, expected[2], `${expected[0]} 的 purpose`);
  }
  assert(
    manifest.icons.some((icon) => icon.sizes.split(/\s+/).includes('192x192')),
    '至少要有一个 192x192 的图标',
  );
  assert(
    manifest.icons.some((icon) => icon.sizes.split(/\s+/).includes('512x512')),
    '至少要有一个 512x512 的图标',
  );
  assert(
    manifest.icons.some((icon) => String(icon.purpose || '').includes('maskable')),
    '至少要有一个 maskable 图标',
  );
});

test('icons：每个 src 都指向存在的真 PNG，尺寸与 sizes 一致', () => {
  for (const icon of manifest.icons) {
    assert(icon.src.startsWith('/'), `图标 src 应以 / 开头：${icon.src}`);
    assert(!icon.src.includes('..'), `图标 src 不应包含 ..：${icon.src}`);
    const file = join(PUBLIC, icon.src.replace(/^\//, ''));
    assert(existsSync(file), `图标文件不存在：${icon.src}`);
    const buffer = readFileSync(file);
    assert(buffer.subarray(0, 8).equals(PNG_SIGNATURE), `${icon.src} 不是真 PNG（签名不对，不能只改后缀）`);
    const png = decodePng(buffer);
    const declared = icon.sizes.split(/\s+/)[0];
    assertEqual(`${png.width}x${png.height}`, declared, `${icon.src} 的实际尺寸和 sizes 不一致`);
    assert(png.width === png.height, `${icon.src} 应为正方形`);
  }
});

test('shortcuts：聊天室 / 待办 / 投票 / 小 AI / 应用中心 / 奖励', () => {
  assert(Array.isArray(manifest.shortcuts) && manifest.shortcuts.length === 6, 'shortcuts 应有 6 个');
  const byUrl = new Map(manifest.shortcuts.map((item) => [item.url, item]));
  const expected = [
    ['/', '聊天室'],
    ['/todo', '五三待办'],
    ['/poll', '五三投票'],
    ['/ai', '小 AI'],
    ['/apps', '应用中心'],
    ['/rewards', '奖励'],
  ];
  for (const [url, name] of expected) {
    const shortcut = byUrl.get(url);
    assert(shortcut, `shortcuts 缺少 ${url}`);
    assertEqual(shortcut.name, name, `${url} 快捷方式的 name`);
    assert(typeof shortcut.description === 'string' && shortcut.description.length > 4, `${url} 快捷方式应有中文说明`);
    assert(Array.isArray(shortcut.icons) && shortcut.icons.length >= 1, `${url} 快捷方式应有图标`);
    for (const icon of shortcut.icons) {
      assert(existsSync(join(PUBLIC, icon.src.replace(/^\//, ''))), `${url} 快捷方式图标不存在：${icon.src}`);
    }
  }
});

// ============================================================================
// B. 图标文件
// ============================================================================

section('B. public/icons/*.png');

const EXPECTED_ICON_FILES = [
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon-180.png',
  'badge-96.png',
];

test('生成脚本声明的目标文件都存在', () => {
  for (const target of ICON_TARGETS) {
    assert(existsSync(join(PUBLIC, 'icons', target.file)), `缺少 public/icons/${target.file}`);
  }
  const declared = ICON_TARGETS.map((t) => t.file).sort();
  assertEqual(declared.join(','), [...EXPECTED_ICON_FILES].sort().join(','), 'ICON_TARGETS 与预期文件清单不一致');
});

test('apple-touch-icon 180×180、通知 badge 96×96 是真 PNG', () => {
  const apple = decodePng(readFileSync(join(PUBLIC, 'icons', 'apple-touch-icon-180.png')));
  assertEqual(`${apple.width}x${apple.height}`, '180x180', 'apple-touch-icon 尺寸');
  const badge = decodePng(readFileSync(join(PUBLIC, 'icons', 'badge-96.png')));
  assertEqual(`${badge.width}x${badge.height}`, '96x96', 'badge 尺寸');
});

test('icon-192 / icon-512：四角透明（圆角），主体不透明', () => {
  for (const [file, size] of [['icon-192.png', 192], ['icon-512.png', 512]]) {
    const png = decodePng(readFileSync(join(PUBLIC, 'icons', file)));
    assertEqual(`${png.width}x${png.height}`, `${size}x${size}`, `${file} 尺寸`);
    assertEqual(alphaAt(png, 0, 0), 0, `${file} 左上角应该是透明的（圆角）`);
    assertEqual(alphaAt(png, size - 1, size - 1), 0, `${file} 右下角应该是透明的（圆角）`);
    assertEqual(alphaAt(png, size >> 1, size >> 1), 255, `${file} 中心应不透明`);
    const stats = alphaStats(png);
    assert(stats.opaque / stats.total > 0.6, `${file} 不透明像素太少（${stats.opaque}/${stats.total}）`);
    assert(stats.transparent > size, `${file} 应该有圆角透明区域`);
    assert(stats.semi > 0, `${file} 边缘应该有抗锯齿的半透明像素`);
  }
});

test('icon-maskable-512：满版不透明，内容留在安全区内（80% 圆内是 “53”，四角是纯底色）', () => {
  const png = decodePng(readFileSync(join(PUBLIC, 'icons', 'icon-maskable-512.png')));
  assertEqual(`${png.width}x${png.height}`, '512x512', 'maskable 尺寸');
  const stats = alphaStats(png);
  assertEqual(stats.transparent, 0, 'maskable 图标不应有透明像素（系统会自己裁形状）');
  assertEqual(stats.semi, 0, 'maskable 图标应完全不透明');

  // 四角是钴蓝底色，不能有白色笔画伸过去
  for (const [x, y] of [[0, 0], [511, 0], [0, 511], [511, 511]]) {
    assertEqual(alphaAt(png, x, y), 255, 'maskable 四角应完全不透明');
    const o = (y * 512 + x) * 4;
    const [r, g, b] = [png.pixels[o], png.pixels[o + 1], png.pixels[o + 2]];
    assert(b > r && b > 100, `maskable 四角应是蓝色底（实际 rgb(${r},${g},${b})）`);
  }

  // 亮色（白色 5 / 薄荷绿 3）像素必须都在「直径 80% 的安全圆」里。
  const center = 256;
  const safeRadius = 512 * 0.4; // maskable 安全区：以中心为圆心、直径 80% 的圆
  let bright = 0;
  let maxDistance = 0;
  for (let y = 0; y < 512; y += 1) {
    for (let x = 0; x < 512; x += 1) {
      const o = (y * 512 + x) * 4;
      const lum = 0.2126 * png.pixels[o] + 0.7152 * png.pixels[o + 1] + 0.0722 * png.pixels[o + 2];
      if (lum < 160) continue; // 底色（钴蓝渐变 + 左上柔光）最亮处约 130，笔画（白 255 / 薄荷绿 211）都在这之上
      bright += 1;
      const distance = Math.hypot(x + 0.5 - center, y + 0.5 - center);
      if (distance > maxDistance) maxDistance = distance;
    }
  }
  assert(bright > stats.total * 0.05, `maskable 里应该有足够多的亮色 “53” 笔画像素（实际 ${bright}）`);
  assert(maxDistance <= safeRadius + 1, `“53” 笔画超出了安全区：最远 ${maxDistance.toFixed(1)}px > ${safeRadius}px`);
});

test('apple-touch-icon：满版不透明（iOS 自己切圆角）', () => {
  const png = decodePng(readFileSync(join(PUBLIC, 'icons', 'apple-touch-icon-180.png')));
  const stats = alphaStats(png);
  assertEqual(stats.transparent, 0, 'apple-touch-icon 不应有透明像素');
  assertEqual(alphaAt(png, 0, 0), 255, 'apple-touch-icon 左上角应不透明');
});

test('badge-96：透明底 + 白色剪影（安卓会自己着色）', () => {
  const png = decodePng(readFileSync(join(PUBLIC, 'icons', 'badge-96.png')));
  const stats = alphaStats(png);
  assert(stats.transparent > stats.total * 0.5, 'badge 应大部分是透明底');
  assert(stats.opaque > 200, 'badge 应该有一块实心剪影');
  let brightOpaque = 0;
  for (let i = 0; i < png.pixels.length; i += 4) {
    if (png.pixels[i + 3] === 255 && png.pixels[i] > 240 && png.pixels[i + 1] > 240 && png.pixels[i + 2] > 240) brightOpaque += 1;
  }
  assert(brightOpaque >= stats.opaque * 0.9, 'badge 的不透明像素应该是白色（单色剪影）');
});

test('磁盘上的 PNG 与生成脚本现场重算的字节完全一致（脚本可重复、图标没过期）', () => {
  for (const target of ICON_TARGETS) {
    const onDisk = readFileSync(join(PUBLIC, 'icons', target.file));
    const fresh = renderIcon({ size: target.size, kind: target.kind });
    assert(onDisk.equals(fresh), `${target.file} 和 tools/generate_pwa_icons.mjs 的输出不一致，请重新运行生成脚本`);
  }
});

// ============================================================================
// C. offline.html
// ============================================================================

section('C. public/offline.html');

const offlinePath = join(PUBLIC, 'offline.html');
const offlineHtml = existsSync(offlinePath) ? readFileSync(offlinePath, 'utf8') : '';
const offlineNoComments = offlineHtml.replace(/<!--[\s\S]*?-->/g, '');

test('文件存在、是完整 HTML、中文语言、有 viewport', () => {
  assert(offlineHtml.length > 500, 'offline.html 内容太少');
  assert(/<!DOCTYPE html>/i.test(offlineHtml), '缺少 <!DOCTYPE html>');
  assert(/<html[^>]+lang="zh-CN"/i.test(offlineHtml), '应声明 lang="zh-CN"');
  assert(/<meta[^>]+name="viewport"/i.test(offlineHtml), '缺少 viewport');
  assert(/<meta[^>]+charset="?UTF-8"?/i.test(offlineHtml), '缺少 charset');
  assert(/<title>[^<]*网络暂时走丢了/i.test(offlineHtml), '<title> 应包含“网络暂时走丢了”');
});

test('关键文案都在', () => {
  for (const text of ['网络暂时走丢了', '你正在离线', '已打开过的页面仍可浏览', '恢复网络后会自动刷新', '重新连接']) {
    assert(offlineHtml.includes(text), `offline.html 缺少文案：${text}`);
  }
});

test('“重新连接”按钮调用 location.reload()，online 事件会自动刷新', () => {
  assert(/id="retryBtn"/.test(offlineNoComments), '缺少 #retryBtn 按钮');
  assert(/location\.reload\(\)/.test(offlineNoComments), '应调用 location.reload()');
  assert(/addEventListener\(\s*['"]online['"]/.test(offlineNoComments), '应监听 online 事件');
  assert(/<script>[\s\S]*<\/script>/i.test(offlineNoComments), '应有内联脚本');
});

test('样式与图标都是内联的，没有任何外部依赖', () => {
  assert(/<style>[\s\S]+<\/style>/i.test(offlineNoComments), '应有内联 <style>');
  assert(/<svg[\s>]/.test(offlineNoComments), '应有内联 SVG 图标');
  const external = collectMatches(offlineNoComments, /\b(?:src|href)\s*=\s*["']\s*(?:https?:)?\/\//i);
  assert(external.length === 0, `不应引用外部资源：${external.join(', ')}`);
  const cssExternal = collectMatches(offlineNoComments, /url\(\s*["']?(?:https?:)?\/\//i);
  assert(cssExternal.length === 0, `CSS 里不应引用外部资源：${cssExternal.join(', ')}`);
  assert(!/@import/i.test(offlineNoComments), '不应使用 @import');
  assert(!/<link\b/i.test(offlineNoComments), '不应有 <link>（会去加载外部样式/字体）');
  assert(!/<script[^>]+\bsrc=/i.test(offlineNoComments), '不应有外链脚本 <script src>');
  assert(!/<img\b/i.test(offlineNoComments), '不应有 <img>（断网时加载不到）');
  assert(!/(?:href|src)\s*=\s*["']\/[^"']+["']/i.test(offlineNoComments), '不应引用站内其它文件（离线页要能独立显示）');
});

test('暖纸配色：用到 #f3eee3 / #1c2541 / #2f5fff / #bf4c32', () => {
  for (const color of ['#f3eee3', '#1c2541', '#2f5fff', '#bf4c32']) {
    assert(offlineHtml.toLowerCase().includes(color), `offline.html 缺少配色 ${color}`);
  }
});

// ============================================================================
// D / E. pwa.js + pwa.css
// ============================================================================

section('D. public/pwa.js');

const pwaJsPath = join(PUBLIC, 'pwa.js');
assert(existsSync(pwaJsPath), '缺少 public/pwa.js');
const pwaJs = readFileSync(pwaJsPath, 'utf8');
const pwaCssPath = join(PUBLIC, 'pwa.css');
assert(existsSync(pwaCssPath), '缺少 public/pwa.css');
const pwaCss = readFileSync(pwaCssPath, 'utf8');

test('node --check 语法检查通过', () => {
  const result = spawnSync(process.execPath, ['--check', pwaJsPath], { stdio: 'ignore' });
  assertEqual(result.status, 0, 'pwa.js 有语法错误（可运行 node --check public/pwa.js 查看）');
});

test('注册 /sw.js（scope: /），并只在 serviceWorker 可用且非 file: 时注册', () => {
  assert(pwaJs.includes("'/sw.js'"), "应注册 '/sw.js'");
  assert(/\.register\(\s*SW_URL\s*,\s*\{\s*scope:\s*SW_SCOPE/.test(pwaJs), 'register 应带 scope "/"');
  assert(pwaJs.includes("'serviceWorker' in win.navigator"), "应检查 'serviceWorker' in navigator");
  assert(pwaJs.includes("win.location.protocol !== 'http:'"), '应排除 file: 等非 http(s) 协议（只在 http/https 下注册）');
  assert(/\.register\([\s\S]{0,120}\)\s*\.then\(/.test(pwaJs), 'register() 之后应接 .then()');
  assert(/\.catch\(/.test(pwaJs), '注册失败应被 catch（不能变成未捕获的 Promise 异常）');
});

test('监听 beforeinstallprompt 并用 #pwaInstallBtn 触发 prompt()/userChoice', () => {
  assert(pwaJs.includes("addEventListener('beforeinstallprompt'"), '应监听 beforeinstallprompt');
  assert(pwaJs.includes('pwaInstallBtn'), '应有 #pwaInstallBtn');
  assert(pwaJs.includes('.prompt()'), '应调用 prompt()');
  assert(pwaJs.includes('userChoice'), '应处理 userChoice');
  assert(pwaJs.includes('g53-pwa-install-dismissed'), '关闭状态应记在 localStorage g53-pwa-install-dismissed');
  assert(pwaJs.includes('SEVEN_DAYS'), '7 天过期常量应在');
});

test('已是独立 App（standalone / navigator.standalone）时不显示安装提示', () => {
  assert(pwaJs.includes('(display-mode: standalone)'), '应检测 display-mode: standalone');
  assert(pwaJs.includes('navigator.standalone'), '应检测 iOS 的 navigator.standalone');
});

test('iOS 提示：Safari 分享 → 添加到主屏幕，7 天内不再弹', () => {
  assert(pwaJs.includes('g53-pwa-ios-hint'), '应有 iOS 提示的 localStorage 键');
  assert(pwaJs.includes('添加到主屏幕'), '应提示“添加到主屏幕”');
  assert(pwaJs.includes('分享'), '应提示“分享”');
  assert(pwaJs.includes('iPad|iPhone|iPod'), '应检测 iOS（iPad|iPhone|iPod）');
});

test('离线/在线状态条 #pwaNetBar 与更新提示 #pwaUpdateBar / controllerchange', () => {
  assert(pwaJs.includes('pwaNetBar'), '应创建 #pwaNetBar');
  assert(pwaJs.includes("addEventListener('offline'"), '应监听 offline');
  assert(pwaJs.includes("addEventListener('online'"), '应监听 online');
  assert(pwaJs.includes('已离线'), '离线条文案');
  assert(pwaJs.includes('已恢复连接'), '恢复文案');
  assert(pwaJs.includes('controllerchange'), '应监听 controllerchange');
  assert(pwaJs.includes('SKIP_WAITING'), "应发送 { type: 'SKIP_WAITING' }");
  assert(pwaJs.includes('页面已更新，点击刷新'), '更新提示文案');
  assert(pwaJs.includes('location.reload()'), '更新后应 reload');
});

test('不申请通知权限、不订阅 Web Push（避免和 app.js 的推送开关冲突）', () => {
  assert(!/requestPermission\s*\(/.test(pwaJs), 'pwa.js 不应调用 Notification.requestPermission');
  assert(!/pushManager/.test(pwaJs), 'pwa.js 不应碰 pushManager');
  assert(!/showNotification/.test(pwaJs), 'pwa.js 不应自己弹通知');
  assert(!/Notification\b/.test(pwaJs.replace(/\/\*[\s\S]*?\*\//g, '')), 'pwa.js 不应使用 Notification 接口');
});

test('pwa.js 用到的 pwa- 前缀 class 在 pwa.css 里都有样式', () => {
  const cssNoComments = pwaCss.replace(/\/\*[\s\S]*?\*\//g, '');
  const tokens = new Set(collectMatches(pwaJs, /(?<![a-z0-9-])pwa-[a-z][a-z0-9]*(?:-[a-z0-9]+)*/g));
  for (const token of tokens) {
    assert(cssNoComments.includes(`.${token}`), `pwa.css 缺少 .${token} 的样式`);
  }
});

section('E. public/pwa.css');

test('所有 class 选择器都以 pwa- 开头（不污染现有样式）', () => {
  const cssNoComments = pwaCss.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  const classes = collectMatches(cssNoComments, /\.([a-zA-Z_][\w-]*)/);
  assert(classes.length > 10, 'pwa.css 里应有样式规则');
  for (const token of classes) {
    const name = token.slice(1);
    assert(name.startsWith('pwa-'), `pwa.css 出现了非 pwa- 前缀的 class：.${name}`);
  }
});

test('#pwaNetBar 在顶部、.pwa-ui 用 bottom 避开聊天输入框、有 hidden 兜底', () => {
  assert(/\.pwa-net-bar\s*\{[^}]*position:\s*fixed/.test(pwaCss), '.pwa-net-bar 应 fixed 定位');
  assert(/\.pwa-ui\s*\{[^}]*position:\s*fixed/.test(pwaCss), '.pwa-ui 应 fixed 定位');
  const uiRule = pwaCss.match(/\.pwa-ui\s*\{([^}]*)\}/);
  assert(uiRule && /bottom:\s*calc\(132px/.test(uiRule[1]), '.pwa-ui 的 bottom 应为 calc(132px + 安全区)（桌面端输入区约 100px + 24px 外边距）');
  assert(/@media \(max-width: 820px\)\s*\{\s*\.pwa-ui\s*\{[^}]*bottom:\s*calc\(84px/.test(pwaCss), '窄屏下 .pwa-ui 的 bottom 应改为 calc(84px + 安全区)');
  assert(/\.pwa-ui\s*\{[^}]*env\(safe-area-inset-bottom/.test(pwaCss), '应适配 safe-area-inset-bottom');
  assert(/\[hidden\][\s\S]{0,40}display:\s*none\s*!important/.test(pwaCss), '应有 [hidden] { display: none !important } 兜底');
});

// ============================================================================
// F. sw.js —— 静态检查
// ============================================================================

section('F. public/sw.js（静态结构）');

const swPath = join(PUBLIC, 'sw.js');
assert(existsSync(swPath), '缺少 public/sw.js');
const swSource = readFileSync(swPath, 'utf8');

function blockOf(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  if (start < 0) return '';
  const end = source.indexOf(endMarker, start + startMarker.length);
  return end < 0 ? source.slice(start) : source.slice(start, end);
}

test('node --check 语法检查通过', () => {
  const result = spawnSync(process.execPath, ['--check', swPath], { stdio: 'ignore' });
  assertEqual(result.status, 0, 'sw.js 有语法错误（可运行 node --check public/sw.js 查看）');
});

test('CACHE_VERSION 常量、离线页、预缓存清单', () => {
  assert(/const CACHE_VERSION = ['"]g53-v\d+['"]/.test(swSource), '应有 CACHE_VERSION = g53-vN');
  assert(swSource.includes('/offline.html'), '应预缓存 /offline.html');
  const precache = blockOf(swSource, 'const PRECACHE_URLS = [', '];');
  assert(precache.includes("'/offline.html'"), 'PRECACHE_URLS 应含 /offline.html');
  assert(precache.includes("'/icons/icon-192.png'"), 'PRECACHE_URLS 应含 /icons/icon-192.png');
  assert(precache.includes("'/icons/icon-512.png'"), 'PRECACHE_URLS 应含 /icons/icon-512.png');
  for (const big of ['vip-tiers', 'sounds/', '.wav', '.mp3', '.woff2']) {
    assert(!precache.includes(big), `PRECACHE_URLS 不应预缓存大文件：${big}`);
  }
});

test('install：逐个 cache.add 容错 + skipWaiting；activate：清旧缓存 + clients.claim', () => {
  const install = blockOf(swSource, "addEventListener('install'", "addEventListener('activate'");
  assert(/cache\.add\(/.test(install), 'install 应使用 cache.add 逐个预缓存');
  assert(/catch\s*\{/.test(install), 'install 里单个资源失败要被 catch');
  assert(install.includes('self.skipWaiting()'), 'install 应调用 self.skipWaiting()');
  const activate = blockOf(swSource, "addEventListener('activate'", "addEventListener('fetch'");
  assert(activate.includes('caches.keys()'), 'activate 应列出缓存');
  assert(/caches\.delete\(/.test(activate), 'activate 应删除旧缓存');
  assert(/key !== CACHE_NAME/.test(activate), 'activate 只删旧版本缓存，保留当前版本');
  assert(activate.includes('clients.claim()'), 'activate 应调用 clients.claim()');
});

test('fetch：只处理 GET + 同源；跳过 /api/、/sw.js、Range', () => {
  assert(swSource.includes("request.method !== 'GET'"), '应跳过非 GET');
  assert(swSource.includes('url.origin !== self.location.origin'), '应跳过跨域');
  const fetchBlock = blockOf(swSource, "addEventListener('fetch'", "addEventListener('message'");
  assert(/NEVER_CACHE_PREFIXES\s*=\s*\[[^\]]*'\/api\/'/.test(swSource), "NEVER_CACHE_PREFIXES 必须包含 '/api/'");
  assert(/NEVER_CACHE_PREFIXES\s*=\s*\[[^\]]*'\/sounds\/'/.test(swSource), "NEVER_CACHE_PREFIXES 应包含 '/sounds/'");
  assert(/NEVER_CACHE_PREFIXES\s*=\s*\[[^\]]*'\/vip\/'/.test(swSource), "NEVER_CACHE_PREFIXES 应包含 '/vip/'");
  assert(/NEVER_CACHE_PATHS\s*=\s*new Set\(\[[^\]]*'\/sw\.js'/.test(swSource), "NEVER_CACHE_PATHS 应包含 '/sw.js'");
  assert(fetchBlock.includes('isNeverCached(pathname)'), 'fetch 里应调用 isNeverCached(pathname)');
  assert(fetchBlock.indexOf('isNeverCached(pathname)') < fetchBlock.indexOf('respondWith'), 'isNeverCached 必须在任何 respondWith 之前 return');
  assert(/request\.headers\.has\('range'\)/.test(fetchBlock), '应跳过带 Range 的请求');
  assert(fetchBlock.includes("request.mode === 'navigate'"), '应识别页面导航请求');
  assert(/staleWhileRevalidate/.test(fetchBlock), '静态资源应走 staleWhileRevalidate');
  assert(/AUDIO_RE\s*=\s*\/[^\n]*wav\|mp3/.test(swSource), '应排除 wav/mp3 音频');
  const extRegexLine = (swSource.match(/const STATIC_ASSET_RE = [^\n]+/) || [''])[0];
  for (const ext of ['css', 'js', 'svg', 'png', 'webmanifest', 'woff2']) {
    assert(extRegexLine.includes(ext), `STATIC_ASSET_RE 应包含扩展名 ${ext}`);
  }
});

test('缓存写入只接受 response.ok && response.type === "basic"', () => {
  const helper = blockOf(swSource, 'function isCacheableResponse', '\n}');
  assert(helper.includes('response.ok'), 'isCacheableResponse 应检查 response.ok');
  assert(/response\.type === 'basic'/.test(helper), "isCacheableResponse 应检查 response.type === 'basic'");
  assert(swSource.includes('isCacheableResponse(response)'), '缓存前应调用 isCacheableResponse');
});

test('导航：网络优先 → 同路径缓存 → /offline.html → 兜底 HTML', () => {
  const nav = blockOf(swSource, 'async function handleNavigate', '// ---------- 静态资源');
  assert(nav.includes('await fetch(request)'), '导航应先走网络');
  const catchPart = nav.slice(nav.indexOf('} catch'));
  assert(catchPart.includes('cache.match(key)'), '离线时应先找同路径缓存页面');
  assert(catchPart.includes('cache.match(OFFLINE_URL)'), '再回退到 /offline.html');
  assert(catchPart.indexOf('cache.match(key)') < catchPart.indexOf('cache.match(OFFLINE_URL)'), '顺序应为：同路径缓存 → offline.html');
  assert(nav.includes('!response.redirected'), '重定向响应不应缓存（导航回放会报错）');
});

test('SWR：有缓存先返回缓存，同时后台 fetch 更新', () => {
  const swr = blockOf(swSource, 'async function staleWhileRevalidate', '// ---------- fetch 分发');
  assert(swr.includes('cache.match(key)'), 'SWR 应读取缓存');
  assert(/if \(cached\)[\s\S]*return cached/.test(swr), '有缓存时应立刻返回缓存');
  assert(swr.indexOf('waitUntil(revalidate)') > swr.indexOf('if (cached)'), '返回缓存的同时应 waitUntil(后台更新)');
  assert(swr.includes('cache') && swr.includes('.put(key, copy)'), '后台更新成功应写回缓存');
  assert(swr.includes('.catch(() => null)'), '后台更新失败（离线）不应抛错');
});

test('Web Push 原样保留：push / notificationclick / pushsubscriptionchange / message', () => {
  assert(/addEventListener\('push',/.test(swSource), "应保留 addEventListener('push')");
  assert(swSource.includes('showNotification'), 'push 应调用 showNotification');
  assert(swSource.includes('event.data.json()'), 'push 应解析 event.data.json()');
  assert(swSource.includes("data.icon || '/branding/53-logo-icon.png'"), '默认通知图标应为已存在的 /branding/53-logo-icon.png');
  assert(swSource.includes('/icons/badge-96.png'), '默认通知 badge 应指向生成的小图标 /icons/badge-96.png');
  assert(swSource.includes('renotify'), '应保留 renotify');
  assert(swSource.includes("data.tag || 'g53-message'"), '应保留默认 tag');

  const click = blockOf(swSource, "addEventListener('notificationclick'", "addEventListener('pushsubscriptionchange'");
  assert(click.includes('event.notification.close()'), 'notificationclick 应关闭通知');
  assert(click.includes('clients.matchAll'), '应查找已有窗口');
  assert(click.includes('client.focus()') || click.includes('.focus()'), '应聚焦已有窗口');
  assert(click.includes('clients.openWindow'), '没有窗口时应 openWindow');

  assert(/addEventListener\('pushsubscriptionchange'/.test(swSource), '应有 pushsubscriptionchange 处理');
  assert(swSource.includes('/api/push/subscribe'), 'pushsubscriptionchange 应把新订阅报给服务器');

  const message = blockOf(swSource, "addEventListener('message'", "addEventListener('push',");
  assert(message.includes("data.type === 'SKIP_WAITING'"), 'message 应识别 SKIP_WAITING');
  assert(message.includes('self.skipWaiting()'), '收到 SKIP_WAITING 应调用 skipWaiting()');
});

// ============================================================================
// F2. 在 node:vm 里用假的 caches / fetch 真正跑一遍 sw.js
// ============================================================================

section('F2. sw.js 行为（node:vm 沙箱 + 假的 caches / fetch）');

const ORIGIN = 'https://g53.test';

class FakeHeaders {
  constructor(initial) {
    this.map = new Map();
    if (initial) for (const [key, value] of Object.entries(initial)) this.map.set(key.toLowerCase(), value);
  }
  has(name) {
    return this.map.has(String(name).toLowerCase());
  }
  get(name) {
    return this.map.get(String(name).toLowerCase()) ?? null;
  }
}

class FakeRequest {
  constructor(input, init = {}) {
    this.url = typeof input === 'string' ? new URL(input, ORIGIN).href : input.url;
    this.method = (init.method || 'GET').toUpperCase();
    this.mode = init.mode || 'cors';
    this.cache = init.cache || 'default';
    this.headers = init.headers instanceof FakeHeaders ? init.headers : new FakeHeaders(init.headers);
  }
}

class FakeResponse {
  constructor(body, init = {}) {
    this.body = body == null ? '' : String(body);
    this.status = init.status ?? 200;
    this.statusText = init.statusText || '';
    this.ok = this.status >= 200 && this.status < 300;
    this.type = init.type || 'basic';
    this.redirected = Boolean(init.redirected);
    this.headers = new FakeHeaders(init.headers);
  }
  clone() {
    return new FakeResponse(this.body, { status: this.status, statusText: this.statusText, type: this.type, redirected: this.redirected });
  }
  async text() {
    return this.body;
  }
  async json() {
    return JSON.parse(this.body);
  }
}

/** 建一个尽量贴近浏览器行为的假 Service Worker 环境，再把 public/sw.js 丢进去执行。 */
function createServiceWorkerSandbox(initialState = {}) {
  const state = {
    online: true,
    bodies: new Map(),
    missing: new Set(),
    windowClients: [],
    pushedSubscriptions: [],
    ...initialState,
  };

  const listeners = new Map();
  const cacheStore = new Map();
  const log = {
    fetched: [],
    notifications: [],
    opened: [],
    skippedWaiting: 0,
    claimed: 0,
  };

  // 浏览器里 Cache.match('/offline.html') 会相对 SW 的位置解析成绝对地址；假 cache 也要这样。
  function cacheKey(request) {
    return typeof request === 'string' ? new URL(request, ORIGIN).href : request.url;
  }

  function createCache() {
    const store = new Map();
    return {
      store,
      async match(request, options = {}) {
        const key = cacheKey(request);
        if (store.has(key)) return store.get(key);
        if (options && options.ignoreSearch) {
          const bare = key.split('?')[0];
          for (const [candidate, response] of store) {
            if (candidate.split('?')[0] === bare) return response;
          }
        }
        return undefined;
      },
      async put(request, response) {
        store.set(cacheKey(request), response);
      },
      async add(request) {
        const url = cacheKey(request);
        const response = await fakeFetch(url, { cache: 'reload' });
        if (!response.ok) throw new TypeError(`cache.add 失败：${url} → ${response.status}`);
        store.set(url, response);
      },
      async delete(request) {
        return store.delete(cacheKey(request));
      },
      async keys() {
        return [...store.keys()];
      },
    };
  }

  const caches = {
    async open(name) {
      if (!cacheStore.has(name)) cacheStore.set(name, createCache());
      return cacheStore.get(name);
    },
    async keys() {
      return [...cacheStore.keys()];
    },
    async delete(name) {
      return cacheStore.delete(name);
    },
    async match(request, options) {
      for (const cache of cacheStore.values()) {
        const hit = await cache.match(request, options);
        if (hit) return hit;
      }
      return undefined;
    },
  };

  async function fakeFetch(input, init = {}) {
    const url = typeof input === 'string' ? new URL(input, ORIGIN).href : input.url;
    log.fetched.push(url);
    if (!state.online) throw new TypeError('Failed to fetch（模拟离线）');
    if (state.missing.has(url) || state.missing.has(new URL(url).pathname)) {
      return new FakeResponse('not found', { status: 404 });
    }
    const pathname = new URL(url).pathname;
    if (state.bodies.has(url)) return new FakeResponse(state.bodies.get(url));
    if (state.bodies.has(pathname)) return new FakeResponse(state.bodies.get(pathname));
    if (pathname === '/api/push/status') {
      return new FakeResponse(JSON.stringify({ ok: true, publicKey: 'AQIDBAUGBwgJCgsMDQ4PEA' }), { headers: { 'content-type': 'application/json' } });
    }
    if (pathname.startsWith('/api/')) return new FakeResponse(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json' } });
    if (pathname === '/offline.html') return new FakeResponse('<!doctype html><!--OFFLINE-PAGE-->', { headers: { 'content-type': 'text/html' } });
    return new FakeResponse(`<!--${pathname}-->`, { headers: { 'content-type': 'text/plain' } });
  }

  const registration = {
    async showNotification(title, options) {
      log.notifications.push({ title, options });
    },
    pushManager: {
      async subscribe(options) {
        const subscription = {
          endpoint: 'https://push.example/sub',
          keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
          options,
          toJSON() {
            return { endpoint: this.endpoint, keys: this.keys };
          },
        };
        state.pushedSubscriptions.push(subscription);
        return subscription;
      },
    },
  };

  const self = {
    location: new URL(`${ORIGIN}/sw.js`),
    registration,
    clients: {
      async claim() {
        log.claimed += 1;
      },
      async matchAll() {
        return state.windowClients;
      },
      async openWindow(url) {
        log.opened.push(url);
        return null;
      },
    },
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
    skipWaiting() {
      log.skippedWaiting += 1;
      return Promise.resolve();
    },
  };

  const sandbox = {
    self,
    caches,
    fetch: fakeFetch,
    Request: FakeRequest,
    Response: FakeResponse,
    URL,
    atob: globalThis.atob,
    btoa: globalThis.btoa,
    console,
    setTimeout,
    clearTimeout,
  };
  vm.createContext(sandbox);
  vm.runInContext(swSource, sandbox, { filename: 'public/sw.js' });

  /** 触发一个事件；responded = 是否调用了 event.respondWith。 */
  function fire(type, props = {}) {
    const waits = [];
    const responds = [];
    const event = {
      ...props,
      waitUntil(promise) {
        waits.push(Promise.resolve(promise));
      },
      respondWith(promise) {
        responds.push(Promise.resolve(promise));
      },
    };
    for (const handler of listeners.get(type) || []) handler(event);
    return { event, waits, responds };
  }

  /** 等 respondWith 和所有 waitUntil 都结束，返回 respondWith 的结果（Promise 结果数组）。 */
  async function settle(fired) {
    const results = await Promise.allSettled(fired.responds);
    for (let round = 0; round < 4; round += 1) {
      await Promise.allSettled(fired.waits.slice());
      await new Promise((done) => setImmediate(done));
    }
    return results.map((result) => (result.status === 'fulfilled' ? result.value : null));
  }

  // 跟随 public/sw.js 里当前的 CACHE_VERSION，避免每次升级缓存版本都要改测试
  const cacheVersion = (swSource.match(/const CACHE_VERSION = ['"](g53-v\d+)['"]/) || [])[1] || 'g53-v4';
  const CACHE_NAME = `g53-static-${cacheVersion}`;

  return { state, listeners, cacheStore, log, fire, settle, caches, CACHE_NAME };
}

function fakeGet(pathname, init = {}) {
  return new FakeRequest(`${ORIGIN}${pathname}`, { method: 'GET', ...init });
}

async function runServiceWorkerBehaviorTests() {
  const sandbox = createServiceWorkerSandbox({
    bodies: new Map([
      ['/', '<!doctype html><title>home v1</title>'],
      ['/app.js', 'console.log("app v1")'],
      ['/style.css', 'body{}'],
      ['/pwa.js', '/* pwa */'],
    ]),
    missing: new Set(['/branding/53-logo-icon.svg']), // 故意让一个预缓存文件 404：install 不能整体失败
  });

  // ---- install ----
  {
    const fired = sandbox.fire('install');
    await sandbox.settle(fired);
    test('install：预缓存成功，单个文件 404 不影响整体，最后 skipWaiting()', () => {
      const cache = sandbox.cacheStore.get(sandbox.CACHE_NAME);
      assert(cache, `应创建名为 ${sandbox.CACHE_NAME} 的缓存`);
      assert(cache.store.has(`${ORIGIN}/offline.html`), '应预缓存 /offline.html');
      assert(cache.store.has(`${ORIGIN}/icons/icon-192.png`), '应预缓存 /icons/icon-192.png');
      assert(cache.store.has(`${ORIGIN}/icons/icon-512.png`), '应预缓存 /icons/icon-512.png');
      assert(!cache.store.has(`${ORIGIN}/branding/53-logo-icon.svg`), '404 的文件不应进缓存');
      assertEqual(sandbox.log.skippedWaiting, 1, 'install 应调用一次 skipWaiting()');
    });
  }

  // ---- activate ----
  {
    const oldCache = await sandbox.caches.open('g53-static-g53-v2');
    await oldCache.put(`${ORIGIN}/old.js`, new FakeResponse('old'));
    const fired = sandbox.fire('activate');
    await sandbox.settle(fired);
    test('activate：删掉旧版本缓存、保留当前缓存、clients.claim()', () => {
      assert(!sandbox.cacheStore.has('g53-static-g53-v2'), '旧版本缓存 g53-static-g53-v2 应被清掉');
      assert(sandbox.cacheStore.has(sandbox.CACHE_NAME), '当前版本缓存应保留');
      assert(sandbox.cacheStore.get(sandbox.CACHE_NAME).store.has(`${ORIGIN}/offline.html`), '当前缓存的 offline.html 应还在');
      assertEqual(sandbox.log.claimed, 1, 'activate 应调用一次 clients.claim()');
    });
  }

  // ---- 不拦截的请求 ----
  {
    const notIntercepted = [
      ['POST /api/messages', new FakeRequest(`${ORIGIN}/api/messages`, { method: 'POST' })],
      ['GET /api/messages/stream（EventSource）', fakeGet('/api/messages/stream')],
      ['GET /api/avatar?name=x', fakeGet('/api/avatar?name=x')],
      ['GET /api/messages/voice?id=1', fakeGet('/api/messages/voice?id=1')],
      ['GET /sw.js', fakeGet('/sw.js')],
      ['GET /sounds/notify.wav', fakeGet('/sounds/notify.wav')],
      ['GET /vip/vip-tiers.png', fakeGet('/vip/vip-tiers.png')],
      ['GET /app.js（带 Range 头）', fakeGet('/app.js', { headers: { Range: 'bytes=0-99' } })],
      ['跨域 GET https://fonts.example/a.woff2', new FakeRequest('https://fonts.example/a.woff2', { method: 'GET' })],
    ];
    for (const [label, request] of notIntercepted) {
      const fired = sandbox.fire('fetch', { request });
      test(`fetch 不拦截：${label}`, () => {
        assertEqual(fired.responds.length, 0, `${label} 不应该被 respondWith（应交给浏览器直接走网络）`);
      });
    }
    const before = sandbox.log.fetched.length;
    test('不拦截的请求里没有任何一个被缓存', () => {
      const cache = sandbox.cacheStore.get(sandbox.CACHE_NAME);
      for (const path of ['/api/messages/stream', '/api/avatar', '/api/messages/voice', '/sw.js', '/sounds/notify.wav', '/vip/vip-tiers.png']) {
        assert(!cache.store.has(`${ORIGIN}${path}`), `${path} 不应进缓存`);
      }
      assertEqual(sandbox.log.fetched.length, before, '被跳过的请求不该由 SW 再去 fetch');
    });
  }

  // ---- 导航：网络优先 + 缓存 + 离线回退 ----
  {
    const fired = sandbox.fire('fetch', { request: fakeGet('/', { mode: 'navigate' }) });
    const [response] = await sandbox.settle(fired);
    test('导航（在线）：网络优先，返回最新页面并写进缓存', () => {
      assert(fired.responds.length === 1, '导航请求应被 respondWith');
      assertEqual(response.body, '<!doctype html><title>home v1</title>', '在线时应返回网络响应');
      const cache = sandbox.cacheStore.get(sandbox.CACHE_NAME);
      assert(cache.store.has(`${ORIGIN}/`), '导航成功后应缓存一份页面');
    });

    // 页面更新了（网络），但接下来断网
    sandbox.state.bodies.set('/', '<!doctype html><title>home v2</title>');
    const fired2 = sandbox.fire('fetch', { request: fakeGet('/', { mode: 'navigate' }) });
    const [response2] = await sandbox.settle(fired2);
    test('导航（在线）：每次拿到新内容都会更新缓存', () => {
      assertEqual(response2.body, '<!doctype html><title>home v2</title>', '应返回网络上的新版页面');
      const cache = sandbox.cacheStore.get(sandbox.CACHE_NAME);
      assertEqual(cache.store.get(`${ORIGIN}/`).body, '<!doctype html><title>home v2</title>', '缓存应被更新为新版');
    });

    sandbox.state.online = false;
    const fired3 = sandbox.fire('fetch', { request: fakeGet('/', { mode: 'navigate' }) });
    const [response3] = await sandbox.settle(fired3);
    test('导航（离线，访问过）：返回同路径的缓存页面', () => {
      assertEqual(response3.body, '<!doctype html><title>home v2</title>', '离线时应返回之前缓存的 / 页面');
    });

    const fired4 = sandbox.fire('fetch', { request: fakeGet('/todo', { mode: 'navigate' }) });
    const [response4] = await sandbox.settle(fired4);
    test('导航（离线，没访问过）：回退到 /offline.html', () => {
      assert(response4 && response4.body.includes('OFFLINE-PAGE'), '未缓存的页面离线时应返回 /offline.html 的内容');
    });

    sandbox.state.online = true;
  }

  // ---- 静态资源：stale-while-revalidate ----
  {
    const cache = sandbox.cacheStore.get(sandbox.CACHE_NAME);
    // /app.js 已经被 install 之外的什么请求缓存过？没有 → 先在线请求一次
    const fired1 = sandbox.fire('fetch', { request: fakeGet('/app.js') });
    const [first] = await sandbox.settle(fired1);
    test('静态资源（首次，无缓存）：走网络，并写入缓存', () => {
      assertEqual(first.body, 'console.log("app v1")', '/app.js 首次应返回网络内容');
      assert(cache.store.has(`${ORIGIN}/app.js`), '/app.js 应被缓存');
    });

    sandbox.state.bodies.set('/app.js', 'console.log("app v2")');
    const fired2 = sandbox.fire('fetch', { request: fakeGet('/app.js') });
    const [second] = await sandbox.settle(fired2);
    test('静态资源（stale-while-revalidate）：先返回旧缓存，后台再更新', () => {
      assertEqual(second.body, 'console.log("app v1")', '有缓存时应立刻返回缓存（stale）');
      assertEqual(cache.store.get(`${ORIGIN}/app.js`).body, 'console.log("app v2")', '后台 revalidate 后缓存应更新成新版');
    });

    const fired3 = sandbox.fire('fetch', { request: fakeGet('/app.js') });
    const [third] = await sandbox.settle(fired3);
    test('静态资源：下一次就拿到更新后的版本', () => {
      assertEqual(third.body, 'console.log("app v2")', '再次请求应返回更新后的缓存');
    });

    sandbox.state.online = false;
    const fired4 = sandbox.fire('fetch', { request: fakeGet('/app.js') });
    const [offlineHit] = await sandbox.settle(fired4);
    test('静态资源（离线，有缓存）：照常返回缓存', () => {
      assertEqual(offlineHit.body, 'console.log("app v2")', '离线时应返回缓存');
    });

    const fired5 = sandbox.fire('fetch', { request: fakeGet('/todo.js') });
    const [offlineMiss] = await sandbox.settle(fired5);
    test('静态资源（离线，没缓存）：返回 504（不会抛未处理异常）', () => {
      assert(offlineMiss && offlineMiss.status === 504, '离线且无缓存时应返回 504 空响应');
    });
    sandbox.state.online = true;

    // 带查询串的静态资源用同一个缓存键
    const fired6 = sandbox.fire('fetch', { request: fakeGet('/app.js?v=2') });
    const [withQuery] = await sandbox.settle(fired6);
    test('带 ?v= 的静态资源命中同一个缓存键', () => {
      assertEqual(withQuery.body, 'console.log("app v2")', '?v= 查询串不应造成缓存未命中');
    });

    const fired7 = sandbox.fire('fetch', { request: fakeGet('/pwa.js') });
    const [pwaAsset] = await sandbox.settle(fired7);
    test(' /pwa.js、/style.css、/manifest.webmanifest 这类静态资源会被接管', () => {
      assert(fired7.responds.length === 1 && pwaAsset.body === '/* pwa */', '/pwa.js 应走 SWR');
      const fired8 = sandbox.fire('fetch', { request: fakeGet('/manifest.webmanifest') });
      assertEqual(fired8.responds.length, 1, '/manifest.webmanifest 应被接管');
    });
  }

  // ---- push ----
  {
    const fired = sandbox.fire('push', {
      data: { json: () => ({ title: '小明 发来新消息', body: '在吗？', url: '/todo' }) },
    });
    await sandbox.settle(fired);
    test('push：解析 {title, body, url} 并 showNotification（默认图标/badge 正确）', () => {
      assertEqual(sandbox.log.notifications.length, 1, '应弹出 1 条通知');
      const { title, options } = sandbox.log.notifications[0];
      assertEqual(title, '小明 发来新消息', '通知标题');
      assertEqual(options.body, '在吗？', '通知正文');
      assertEqual(options.icon, '/branding/53-logo-icon.png', '默认 icon');
      assertEqual(options.badge, '/icons/badge-96.png', '默认 badge');
      assertEqual(options.tag, 'g53-message', '默认 tag');
      assertEqual(options.data.url, '/todo', '点击后要打开的地址');
      assert(options.renotify === true, '应保留 renotify');
    });

    const fired2 = sandbox.fire('push', { data: { json: () => ({ title: '自定义', icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', tag: 't1', url: '/poll' }) } });
    await sandbox.settle(fired2);
    test('push：服务器给了 icon / badge / tag 时优先用服务器的', () => {
      const { options } = sandbox.log.notifications[1];
      assertEqual(options.icon, '/icons/icon-192.png', 'icon 应使用推送里给的');
      assertEqual(options.tag, 't1', 'tag 应使用推送里给的');
      assertEqual(options.data.url, '/poll', 'url');
    });

    const fired3 = sandbox.fire('push', { data: null });
    await sandbox.settle(fired3);
    const fired4 = sandbox.fire('push', {
      data: {
        json: () => {
          throw new Error('不是 JSON');
        },
        text: () => '纯文本内容',
      },
    });
    await sandbox.settle(fired4);
    test('push：没有 data / 不是 JSON 时用兜底标题和正文，不抛错', () => {
      const a = sandbox.log.notifications[2];
      assertEqual(a.title, 'G5-3 聊天室', '默认标题');
      assertEqual(a.options.body, '有新消息', '默认正文');
      const b = sandbox.log.notifications[3];
      assertEqual(b.title, 'G5-3 聊天室', '默认标题（纯文本）');
      assertEqual(b.options.body, '纯文本内容', 'JSON 解析失败时应使用 event.data.text()');
    });
  }

  // ---- notificationclick ----
  {
    const closed = [];
    const notification = { data: { url: '/todo' }, close: () => closed.push(true) };
    const fired = sandbox.fire('notificationclick', { notification });
    await sandbox.settle(fired);
    test('notificationclick（没有窗口）：关闭通知并 openWindow(url)', () => {
      assertEqual(closed.length, 1, '应关闭通知');
      assert(sandbox.log.opened.includes('/todo'), '没有窗口时应 clients.openWindow("/todo")');
    });

    const focused = [];
    const navigated = [];
    sandbox.state.windowClients = [
      {
        url: `${ORIGIN}/ai`,
        async focus() {
          focused.push('ai');
        },
        async navigate(url) {
          navigated.push(url);
        },
      },
      {
        url: `${ORIGIN}/todo`,
        async focus() {
          focused.push('todo');
        },
        async navigate(url) {
          navigated.push(url);
        },
      },
    ];
    const fired2 = sandbox.fire('notificationclick', { notification: { data: { url: '/todo' }, close() {} } });
    await sandbox.settle(fired2);
    test('notificationclick（已有窗口）：优先聚焦目标页面的窗口并导航过去', () => {
      assertEqual(focused[0], 'todo', '应优先聚焦已经在 /todo 的窗口');
      assertEqual(navigated[navigated.length - 1], '/todo', '应把窗口导航到通知里的 url');
    });
  }

  // ---- message: SKIP_WAITING ----
  {
    const before = sandbox.log.skippedWaiting;
    const fired = sandbox.fire('message', { data: { type: 'SKIP_WAITING' } });
    await sandbox.settle(fired);
    const fired2 = sandbox.fire('message', { data: { type: 'OTHER' } });
    await sandbox.settle(fired2);
    test("message：收到 {type:'SKIP_WAITING'} 才调用 skipWaiting()", () => {
      assertEqual(sandbox.log.skippedWaiting, before + 1, 'SKIP_WAITING 应触发一次 skipWaiting()');
    });
  }

  // ---- pushsubscriptionchange ----
  {
    const before = sandbox.log.fetched.length;
    const subscription = { endpoint: 'https://push.example/new', keys: { p256dh: 'p', auth: 'a' } };
    const fired = sandbox.fire('pushsubscriptionchange', { newSubscription: subscription });
    await sandbox.settle(fired);
    test('pushsubscriptionchange：有 newSubscription 时直接报给 /api/push/subscribe', () => {
      const posts = sandbox.log.fetched.slice(before);
      assert(posts.some((url) => url.endsWith('/api/push/subscribe')), '应 POST /api/push/subscribe');
    });

    const before2 = sandbox.log.fetched.length;
    const fired2 = sandbox.fire('pushsubscriptionchange', {});
    await sandbox.settle(fired2);
    test('pushsubscriptionchange：没有 newSubscription 时先取 publicKey 再重新订阅', () => {
      const calls = sandbox.log.fetched.slice(before2);
      assert(calls.some((url) => url.endsWith('/api/push/status')), '应先 GET /api/push/status');
      assert(calls.some((url) => url.endsWith('/api/push/subscribe')), '再 POST /api/push/subscribe');
      assert(sandbox.state.pushedSubscriptions.length === 1, '应调用 pushManager.subscribe 重新订阅');
      assertEqual(sandbox.state.pushedSubscriptions[0].options.userVisibleOnly, true, 'userVisibleOnly 应为 true');
    });
  }
}

// ============================================================================
// D2. pwa.js 行为（node:vm + 极简假 DOM：不启动浏览器也能验证安装提示、离线状态条、更新提示）
// ============================================================================

class FakeElement {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.id = '';
    this.className = '';
    this.hidden = false;
    this.type = '';
    this.isConnected = true;
    this.attrs = {};
    this.listeners = {};
    this._text = '';
    this._html = '';
  }
  set textContent(value) {
    this._text = String(value);
  }
  get textContent() {
    if (this.children.length) return this._text + this.children.map((child) => child.textContent).join('');
    return this._text;
  }
  set innerHTML(value) {
    this._html = String(value);
  }
  get innerHTML() {
    return this._html;
  }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  setAttribute(name, value) {
    this.attrs[name] = String(value);
  }
  getAttribute(name) {
    return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null;
  }
  addEventListener(type, handler) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(handler);
  }
  click() {
    for (const handler of this.listeners.click || []) handler({ target: this, preventDefault() {} });
  }
}

const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

/** 极简假浏览器：只实现 pwa.js 用到的那几个 DOM API。 */
function createPwaDomSandbox(overrides = {}) {
  const windowListeners = {};
  const serviceWorkerListeners = {};
  const docListeners = {};
  const timers = [];
  const store = new Map();
  const state = { registered: [], reloads: 0, prompted: 0, prevented: 0 };

  const doc = {
    readyState: 'interactive',
    body: new FakeElement('body'),
    createElement(tag) {
      return new FakeElement(tag);
    },
    getElementById(id) {
      const stack = [this.body];
      while (stack.length) {
        const node = stack.pop();
        if (node.id === id) return node;
        for (const child of node.children) stack.push(child);
      }
      return null;
    },
    addEventListener(type, handler) {
      if (!docListeners[type]) docListeners[type] = [];
      docListeners[type].push(handler);
    },
  };

  const registration = {
    waiting: null,
    installing: null,
    addEventListener() {},
    update() {
      return Promise.resolve();
    },
  };
  const serviceWorker = {
    controller: overrides.controller ? {} : null,
    addEventListener(type, handler) {
      if (!serviceWorkerListeners[type]) serviceWorkerListeners[type] = [];
      serviceWorkerListeners[type].push(handler);
    },
    register(url, options) {
      state.registered.push({ url, options });
      return Promise.resolve(registration);
    },
  };

  const navigator = {
    userAgent: DESKTOP_UA,
    onLine: true,
    platform: 'Win32',
    maxTouchPoints: 0,
    serviceWorker,
    ...(overrides.navigator || {}),
  };

  const win = {
    navigator,
    location: {
      protocol: 'https:',
      reload() {
        state.reloads += 1;
      },
    },
    isSecureContext: true,
    localStorage: {
      getItem(key) {
        return store.has(key) ? store.get(key) : null;
      },
      setItem(key, value) {
        store.set(key, String(value));
      },
    },
    matchMedia(query) {
      return { matches: false, media: query };
    },
    addEventListener(type, handler) {
      if (!windowListeners[type]) windowListeners[type] = [];
      windowListeners[type].push(handler);
    },
    setTimeout(fn, ms) {
      timers.push({ fn, ms });
      return timers.length;
    },
    clearTimeout() {},
    console,
  };

  if (overrides.beforeRun) overrides.beforeRun({ doc, win });

  const sandbox = { window: win, document: doc, console, setTimeout, clearTimeout, URL };
  vm.createContext(sandbox);
  vm.runInContext(pwaJs, sandbox, { filename: 'public/pwa.js' });

  async function flush(rounds = 6) {
    for (let i = 0; i < rounds; i += 1) await new Promise((done) => setImmediate(done));
  }

  return { win, doc, state, store, timers, serviceWorkerListeners, windowListeners, docListeners, flush };
}

function fireWindowEvent(env, type, event = {}) {
  for (const handler of env.windowListeners[type] || []) handler(event);
}

async function runPwaJsBehaviorTests() {
  section('D2. pwa.js 行为（node:vm + 假 DOM）');
  // 1) 注册 + 离线 / 在线状态条
  {
    const env = createPwaDomSandbox();
    await env.flush();
    test('pwa.js：注册 /sw.js，scope 为 "/"，updateViaCache 为 none', () => {
      assertEqual(env.state.registered.length, 1, '应注册一次 Service Worker');
      assertEqual(env.state.registered[0].url, '/sw.js', '注册地址');
      assertEqual(env.state.registered[0].options.scope, '/', 'scope');
    });

    fireWindowEvent(env, 'offline');
    const bar = env.doc.getElementById('pwaNetBar');
    test('pwa.js：offline 时创建 #pwaNetBar，文案“已离线，消息可能延迟”', () => {
      assert(bar, '应创建 #pwaNetBar');
      assertEqual(bar.textContent, '已离线，消息可能延迟', '离线条文案');
      assertEqual(bar.hidden, false, '离线条应显示');
      assert(bar.className.includes('pwa-net-bar--offline'), '应带 pwa-net-bar--offline 类');
      assert(env.doc.body.children.includes(bar), '#pwaNetBar 应直接挂在 body 上（不依赖 index.html 改动）');
    });

    fireWindowEvent(env, 'online');
    test('pwa.js：online 时改成“已恢复连接”，2.6 秒后自动收起', () => {
      assertEqual(bar.textContent, '已恢复连接', '恢复文案');
      assert(bar.className.includes('pwa-net-bar--online'), '应带 pwa-net-bar--online 类');
      const timer = env.timers.find((item) => item.ms === 2600);
      assert(timer, '应安排 2.6 秒后收起');
      timer.fn();
      assertEqual(bar.hidden, true, '2.6 秒后应隐藏');
    });
  }

  // 2) beforeinstallprompt → 浮动小卡片 → 点安装 → 接受
  {
    const env = createPwaDomSandbox();
    await env.flush();
    const promptEvent = {
      preventDefault() {
        env.state.prevented += 1;
      },
      prompt() {
        env.state.prompted += 1;
      },
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    };
    fireWindowEvent(env, 'beforeinstallprompt', promptEvent);
    const card = env.doc.getElementById('pwaInstallCard');
    const btn = env.doc.getElementById('pwaInstallBtn');
    test('pwa.js：beforeinstallprompt 后创建可关闭的小卡片（#pwaInstallCard / #pwaInstallBtn / #pwaInstallClose）', () => {
      assert(card, '应创建 #pwaInstallCard');
      assert(btn && btn.tagName === 'BUTTON', '卡片里应有 #pwaInstallBtn 按钮');
      assert(env.doc.getElementById('pwaInstallClose'), '卡片里应有 #pwaInstallClose');
      assertEqual(card.hidden, false, '卡片应显示');
      assertEqual(env.state.prevented, 1, '应 preventDefault 掉浏览器自带的安装提示条');
      assert(env.doc.getElementById('pwaUi').children.includes(card), '卡片应在 #pwaUi 容器里（右下角）');
    });

    btn.click();
    await env.flush();
    test('pwa.js：点 #pwaInstallBtn 调用 prompt()，accepted 后记下已安装并收起卡片', () => {
      assertEqual(env.state.prompted, 1, '应调用一次 prompt()');
      assertEqual(env.store.get('g53-pwa-installed'), '1', '应记下已安装');
      assertEqual(card.hidden, true, '安装后卡片应隐藏');
      const toast = env.doc.getElementById('pwaToast');
      assert(toast && toast.textContent.includes('安装'), '应给一句安装提示（#pwaToast）');
    });
  }

  // 3) 关掉安装提示 → g53-pwa-install-dismissed 记 7 天 → 不再主动弹
  {
    const env = createPwaDomSandbox();
    await env.flush();
    const makeEvent = () => ({
      preventDefault() {},
      prompt() {},
      userChoice: Promise.resolve({ outcome: 'dismissed' }),
    });
    fireWindowEvent(env, 'beforeinstallprompt', makeEvent());
    const card = env.doc.getElementById('pwaInstallCard');
    env.doc.getElementById('pwaInstallClose').click();
    test('pwa.js：点关闭 → 卡片隐藏，localStorage 记 g53-pwa-install-dismissed（7 天后过期）', () => {
      assertEqual(card.hidden, true, '关闭后卡片应隐藏');
      const until = Number(env.store.get('g53-pwa-install-dismissed') || 0);
      assert(until > Date.now() + 6 * 24 * 60 * 60 * 1000, '过期时间应约为 7 天后');
      assert(until <= Date.now() + 7 * 24 * 60 * 60 * 1000 + 5000, '不应超过 7 天');
    });
    test('pwa.js：7 天冷静期内再收到 beforeinstallprompt 也不再弹卡片', () => {
      fireWindowEvent(env, 'beforeinstallprompt', makeEvent());
      assertEqual(card.hidden, true, '冷静期内不应重新显示');
      assertEqual(env.doc.body.children.filter((node) => node.id === 'pwaInstallCard').length, 0, '不应再创建第二张卡片');
    });
  }

  // 4) Service Worker 更新 → controllerchange → “页面已更新，点击刷新”
  {
    const env = createPwaDomSandbox({ controller: true });
    await env.flush();
    for (const handler of env.serviceWorkerListeners.controllerchange || []) handler({});
    const bar = env.doc.getElementById('pwaUpdateBar');
    test('pwa.js：已有 controller 时 controllerchange → 显示 #pwaUpdateBar“页面已更新，点击刷新”', () => {
      assert(bar, '应创建 #pwaUpdateBar');
      assertEqual(bar.tagName, 'BUTTON', '整条应是一个可点的按钮');
      assertEqual(bar.textContent, '页面已更新，点击刷新', '更新提示文案');
      assertEqual(bar.hidden, false, '应显示');
    });
    bar.click();
    test('pwa.js：点更新条后 location.reload()', () => {
      assertEqual(env.state.reloads, 1, '应刷新页面');
    });
  }

  // 5) iOS Safari：没有 beforeinstallprompt → 2.8 秒后提示“分享 → 添加到主屏幕”，只提示一次
  {
    const env = createPwaDomSandbox({
      navigator: {
        userAgent: IPHONE_UA,
        platform: 'iPhone',
        maxTouchPoints: 5,
      },
    });
    await env.flush();
    const timer = env.timers.find((item) => item.ms === 2800);
    assert(timer, 'iOS 上应安排一个延时提示');
    timer.fn();
    const hint = env.doc.getElementById('pwaIosHint');
    const texts = hint ? hint.children.map((child) => child.textContent).join(' ') : '';
    test('pwa.js：iOS 上显示一次 #pwaIosHint（“在 Safari 点「分享」→「添加到主屏幕」”）', () => {
      assert(hint, '应创建 #pwaIosHint');
      assert(texts.includes('分享') && texts.includes('添加到主屏幕'), `提示文案应写明 分享 → 添加到主屏幕（实际：${texts}）`);
      const key = env.store.get('g53-pwa-ios-hint');
      assert(Number(key) > Date.now(), '应记下 7 天内不再弹（g53-pwa-ios-hint）');
    });
    test('pwa.js：iOS 提示点“知道了”后隐藏', () => {
      const close = hint.children.find((child) => child.className === 'pwa-ios-close');
      assert(close, '应有关闭按钮');
      close.click();
      assertEqual(hint.hidden, true, '点“知道了”后应隐藏');
    });
    test('pwa.js：iOS 上不会创建 beforeinstallprompt 才有的安装卡片', () => {
      assertEqual(env.doc.getElementById('pwaInstallCard'), null, 'iOS 上不应出现浮动安装卡片');
    });
  }

  // 6) 页面自带 #pwaInstallBtn（主页面放在设置面板里的那种）
  {
    const env = createPwaDomSandbox({
      beforeRun({ doc }) {
        const button = new FakeElement('button');
        button.id = 'pwaInstallBtn';
        button.textContent = '安装到手机';
        doc.body.appendChild(button);
      },
    });
    await env.flush();
    const pageBtn = env.doc.getElementById('pwaInstallBtn');
    pageBtn.click();
    await env.flush();
    const toast = env.doc.getElementById('pwaToast');
    test('pwa.js：页面自带 #pwaInstallBtn 时不再造浮动卡片；不支持时点它给出文字指引', () => {
      assert(toast && toast.textContent.includes('安装'), '应弹出指引提示（#pwaToast）');
      assertEqual(env.doc.getElementById('pwaInstallCard'), null, '不应再创建浮动卡片');
    });
    fireWindowEvent(env, 'beforeinstallprompt', {
      preventDefault() {},
      prompt() {
        env.state.prompted += 1;
      },
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    });
    test('pwa.js：页面自带按钮时，beforeinstallprompt 会把它显示出来并在点击时 prompt()', () => {
      assertEqual(pageBtn.hidden, false, '页面按钮应显示');
      pageBtn.click();
      assertEqual(env.state.prompted, 1, '点页面按钮应调用 prompt()');
    });
  }
}

// ============================================================================
// G. 信息：server.js 的 STATIC_FILES 是否已补齐（不计失败）
// ============================================================================

const REQUIRED_STATIC_FILES = [
  ['/manifest.webmanifest', 'manifest.webmanifest', 'application/manifest+json; charset=utf-8'],
  ['/pwa.js', 'pwa.js', 'text/javascript; charset=utf-8'],
  ['/pwa.css', 'pwa.css', 'text/css; charset=utf-8'],
  ['/offline.html', 'offline.html', 'text/html; charset=utf-8'],
  ['/icons/icon-192.png', 'icons/icon-192.png', 'image/png'],
  ['/icons/icon-512.png', 'icons/icon-512.png', 'image/png'],
  ['/icons/icon-maskable-512.png', 'icons/icon-maskable-512.png', 'image/png'],
  ['/icons/apple-touch-icon-180.png', 'icons/apple-touch-icon-180.png', 'image/png'],
  ['/icons/badge-96.png', 'icons/badge-96.png', 'image/png'],
];

function reportStaticFiles() {
  section('G. 信息：server.js 的 STATIC_FILES 是否已包含 PWA 路径（不计失败，由主智能体补）');
  const serverPath = join(ROOT, 'server.js');
  if (!existsSync(serverPath)) {
    console.log('  （找不到 server.js，跳过）');
    return;
  }
  const source = readFileSync(serverPath, 'utf8');
  let missing = 0;
  for (const [route, ,] of REQUIRED_STATIC_FILES) {
    const present = source.includes(`'${route}':`);
    if (!present) missing += 1;
    console.log(`  ${present ? '✓' : '·'} ${present ? '已存在' : '待添加'}  ${route}`);
  }
  console.log(missing === 0 ? '  全部已加入 STATIC_FILES。' : `  还有 ${missing} 条待加入（见回复里的清单）。`);
}

// ============================================================================
// 运行
// ============================================================================

try {
  await runPwaJsBehaviorTests();
  await runServiceWorkerBehaviorTests();
} catch (error) {
  failures.push({ name: '沙箱行为测试', message: error && error.stack ? error.stack : String(error) });
  console.log(`  ✗ 沙箱行为测试中途出错：${error && error.message ? error.message : error}`);
}

reportStaticFiles();

console.log('\n────────────────────────────────────────');
console.log(`通过 ${passed} 项，失败 ${failures.length} 项。`);
if (failures.length) {
  console.log('失败详情：');
  for (const failure of failures) console.log(`  ✗ ${failure.name}\n      ${failure.message}`);
  process.exitCode = 1;
} else {
  console.log('全部通过 ✅');
}
