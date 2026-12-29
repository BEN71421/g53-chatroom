// G5-3 聊天室 · 双击“管理后台.cmd”时运行：启动服务器并打开后台页面
import { spawn } from 'node:child_process';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;
const BASE = `http://localhost:${PORT}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function serverAlive() {
  try {
    const response = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(1500) });
    return response.ok;
  } catch {
    return false;
  }
}

function openBrowser(url) {
  if (process.env.G53_NO_OPEN === '1') return; // 自动化测试时跳过打开浏览器
  try {
    if (process.platform === 'win32') {
      spawn('cmd.exe', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    console.log(`请手动在浏览器打开：${url}`);
  }
}

async function copyToClipboard(text) {
  if (process.platform !== 'win32') return false;
  const tempFile = path.join(root, 'data', `.clipboard-${process.pid}.tmp`);
  try {
    await writeFile(tempFile, text, 'utf8');
    // 用 cmd 自带的输入重定向把密码交给 clip，避免依赖 Node 的管道
    const exitCode = await new Promise((resolve) => {
      let finished = false;
      const finish = (value) => {
        if (!finished) {
          finished = true;
          resolve(value);
        }
      };
      try {
        const child = spawn('cmd.exe', ['/c', `clip < "${tempFile}"`], {
          stdio: 'ignore',
          windowsHide: true,
        });
        child.on('error', () => finish(null));
        child.on('exit', (code) => finish(code));
      } catch {
        finish(null);
      }
      setTimeout(() => finish(null), 2000);
    });
    await unlink(tempFile).catch(() => {});
    return exitCode === 0;
  } catch {
    return false;
  }
}

async function readAdminPassword() {
  const fromEnv = (process.env.ADMIN_PASSWORD || '').trim();
  if (fromEnv) return fromEnv;
  for (let i = 0; i < 20; i += 1) {
    const dbPath = path.join(root, 'data', 'chatroom.db');
    if (existsSync(dbPath)) {
      try {
        const db = new DatabaseSync(dbPath);
        const row = db.prepare("SELECT value FROM settings WHERE key = 'admin_password'").get();
        db.close();
        const value = row && row.value ? String(row.value).trim() : '';
        if (value) return value;
      } catch {
        // 数据库可能还在初始化，稍后再试
      }
    }
    // 兼容还没迁移到 SQLite 的旧目录
    try {
      const value = (await readFile(path.join(root, 'data', 'admin-password.txt'), 'utf8')).trim();
      if (value) return value;
    } catch {
      // 密码文件可能还没生成，稍等再读
    }
    await sleep(150);
  }
  return '';
}

async function announce() {
  const password = await readAdminPassword();
  console.log('\n==============================================');
  console.log('  G5-3 聊天室 · 管理后台');
  console.log(`  聊天室：${BASE}`);
  console.log(`  管理后台：${BASE}/admin`);
  if (password) {
    console.log(`  管理员密码：${password}`);
    if (await copyToClipboard(password)) {
      console.log('  （密码已复制到剪贴板，登录时直接粘贴即可）');
    } else {
      console.log('  （如果密码没有自动复制，请手动选中上面的密码复制）');
    }
  } else {
    console.log('  管理员密码：请查看上方服务器输出，或使用环境变量 ADMIN_PASSWORD');
  }
  console.log('==============================================\n');
  openBrowser(`${BASE}/admin`);
}

console.log('正在检查聊天室服务器...');
const running = await serverAlive();

if (running) {
  console.log('聊天室服务器已经在运行，直接打开管理后台。');
  await announce();
  console.log('窗口将在 8 秒后自动关闭，服务器会继续运行。');
  await sleep(8000);
  process.exit(0);
}

console.log('聊天室服务器还没有启动，正在启动...\n');
const child = spawn(process.execPath, ['server.js'], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
});

let ready = false;
for (let i = 0; i < 80; i += 1) {
  if (await serverAlive()) {
    ready = true;
    break;
  }
  if (child.exitCode !== null) break;
  await sleep(250);
}

if (!ready) {
  console.error('\n❌ 聊天室服务器启动失败。请查看上面的错误信息，或双击 tools 文件夹里的 start.cmd 查看详细输出。');
  try {
    child.kill();
  } catch {
    // ignore
  }
  process.exitCode = 1;
} else {
  await announce();
  console.log('后台页面应该已经在浏览器中打开了。');
  console.log('⚠️ 保持这个窗口开着：关闭它，聊天室服务器也会停止。');
  console.log('   按 Ctrl + C 或直接关闭窗口即可停止。\n');
  child.on('exit', (code) => {
    console.log('聊天室服务器已停止。');
    process.exit(code ?? 0);
  });
}
