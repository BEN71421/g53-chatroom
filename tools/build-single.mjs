// 把 HTML、CSS、JS、图标、班级名单和屏蔽词合并成一个可以直接双击打开的单文件聊天室
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFile(path.join(root, file), 'utf8');

const [html, css, paperCss, newyearCss, js, newyearJs, i18n, svg, iconSvg, namelistRaw, blockedRaw, notifySound, companyLogoRaw, vipImageRaw] = await Promise.all([
  read('public/index.html'),
  read('public/style.css'),
  read('public/paper.css'),
  read('public/newyear.css'),
  read('public/app.js'),
  read('public/newyear.js'),
  read('public/i18n.js'),
  read('public/favicon.svg'),
  read('public/branding/53-logo-icon.svg'),
  read('doc/namelist.txt').catch(() => ''),
  read('doc/blocked-profanity.txt').catch(() => ''),
  readFile(path.join(root, 'public/sounds/notify.wav')).catch(() => Buffer.alloc(0)),
  read('public/branding/53-logo-primary.svg'),
  readFile(path.join(root, 'public/vip/vip-tiers.png')),
]);

const names = [];
const seen = new Set();
for (const line of namelistRaw.replace(/^\uFEFF/, '').split(/\r?\n/)) {
  const item = line.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  if (!item || item.startsWith('#') || item.startsWith('//')) continue;
  const key = item.normalize('NFKC').toLowerCase();
  if (!seen.has(key)) {
    seen.add(key);
    names.push(item);
  }
}

const blockedTerms = [];
const blockedSeen = new Set();
for (const line of blockedRaw.replace(/^\uFEFF/, '').split(/\r?\n/)) {
  const item = line.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  if (!item || item.startsWith('#') || item.startsWith('//')) continue;
  const key = item.normalize('NFKC').toLowerCase();
  if (!blockedSeen.has(key)) {
    blockedSeen.add(key);
    blockedTerms.push(item);
  }
}

const notifySoundUri = notifySound.length
  ? `data:audio/wav;base64,${notifySound.toString('base64')}`
  : '';
const prelude = [
  `window.__G53_NAMELIST__ = ${JSON.stringify(names).replace(/</g, '\\u003c')};`,
  `window.__G53_BLOCKED_TERMS__ = ${JSON.stringify(blockedTerms).replace(/</g, '\\u003c')};`,
  `window.__G53_NOTIFY_SOUND__ = ${JSON.stringify(notifySoundUri)};`,
  '',
].join('\n');
const safeJs = js.replace(/<\/script/gi, '<\\/script');
const safeNewyearJs = newyearJs.replace(/<\/script/gi, '<\\/script');
const safeI18n = i18n.replace(/<\/script/gi, '<\\/script');
const favicon = `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
const brandIcon = `data:image/svg+xml;base64,${Buffer.from(iconSvg, 'utf8').toString('base64')}`;
const companyLogo = `data:image/svg+xml;base64,${Buffer.from(companyLogoRaw, 'utf8').toString('base64')}`;
const vipImage = `data:image/png;base64,${vipImageRaw.toString('base64')}`;

let out = html;
out = out.replace(/<link rel="icon"[^>]*>/, () => `<link rel="icon" href="${favicon}">`);
out = out.replace(/<link rel="stylesheet" href="\/style\.css"[^>]*>/, () => `<style>\n${css}\n${paperCss}\n</style>`);
out = out.replace(/\s*<link rel="stylesheet" href="\/paper\.css"[^>]*>/, '');
out = out.replace(/<link rel="stylesheet" href="\/newyear\.css"[^>]*>/, () => `<style>\n${newyearCss}\n</style>`);
out = out.replace(/<script src="\/newyear\.js"[^>]*><\/script>/, () => `<script>\n${safeNewyearJs}\n</script>`);
out = out.replace(/<script src="\/i18n\.js"[^>]*><\/script>/, () => `<script>\n${safeI18n}\n</script>`);
out = out.replace(/<script src="\/app\.js"[^>]*><\/script>/, () => `<script>\n${prelude}${safeJs}\n</script>`);
out = out.replace(/src="\/branding\/53-logo-primary\.svg"/g, () => `src="${companyLogo}"`);
out = out.replace(/src="\/branding\/53-logo-icon\.svg"/g, () => `src="${brandIcon}"`);
out = out.replace(/\s*<a class="company-apps-link"[\s\S]*?<\/a>/, '');
// 单文件预览版没有账号系统，也不提供 /todo 与 /admin 页面，避免留下打不开的导航链接
out = out.replace(/\s*<a href="\/todo"[^>]*>[\s\S]*?<\/a>/, '');
out = out.replace(/\s*<a href="\/admin"[^>]*>[\s\S]*?<\/a>/, '');
// 小 AI 需要服务器保存密钥和会话，单文件预览版不提供 /ai 导航
out = out.replace(/\s*<a href="\/ai"[^>]*>[\s\S]*?<\/a>/, '');
out = out.replace(/src="\/vip\/vip-tiers\.png"/g, () => `src="${vipImage}"`);
out = out.replace(/href="\/vip\/vip-tiers\.png"/g, () => `href="${vipImage}"`);

if (
  out.includes('href="/style.css"') ||
  out.includes('href="/paper.css"') ||
  out.includes('href="/newyear.css"') ||
  out.includes('src="/newyear.js"') ||
  out.includes('src="/branding/53-logo-icon.svg"') ||
  out.includes('src="/i18n.js"') ||
  out.includes('src="/app.js"') ||
  out.includes('src="/branding/53-logo-primary.svg"') ||
  out.includes('src="/vip/vip-tiers.png"') ||
  out.includes('href="/vip/vip-tiers.png"') ||
  out.includes('href="/ai"') ||
  out.includes('class="company-apps-link"')
) {
  throw new Error('单文件打包失败：仍有外部文件引用');
}

const target = path.join(root, 'G5-3聊天室.html');
await writeFile(target, out, 'utf8');
const size = Buffer.byteLength(out, 'utf8');
console.log(
  `✅ 已生成单文件版：${target}（${(size / 1024).toFixed(1)} KB，内嵌 ${names.length} 个班级名单名字、${blockedTerms.length} 个屏蔽词${notifySound.length ? '、清泉叮咚提示音' : ''}、53 公司标志）`,
);
