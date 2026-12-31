# G5-3 聊天室 · 部署文档

> 记录时间：2026-12-31  
> 编写时线上版本：Git commit `319005d`（之后的新版本以上线后的 Railway 部署记录为准）  
> 线上地址：<https://g5-3-chatroom-production.up.railway.app>  
> GitHub 仓库：<https://github.com/BEN71421/g53-chatroom>（`main` 分支）

这份文档记录的是这台电脑上实际使用的部署方法：**先推送到 GitHub，由 Railway 自动部署**；当 GitHub 网络连不上时，也有一个**直接上传到 Railway 的备用流程**。

> 2027 新年主题（`public/newyear.css`、`public/newyear.js`）是纯前端静态文件，上线后不需要改 Railway 配置，也不影响 `/data` 数据；主题会在 2027-01-06 00:12（北京时间）自动失效，不需要重新部署。

---

## 1. 这次我是怎么部署的

最后一次部署的完整顺序如下：

1. 检查了工作区、最近提交和未提交的新文件。
2. 检查了 `server.js`、`ai-service.js`、`class-service.js`、`rewards-service.js`、各前端脚本的语法。
3. 运行了项目自带的测试：
   - `node tools/test-class.mjs`：48 项通过
   - `node tools/test-pwa.mjs`：82 项通过
   - `node tools/test-rewards.mjs`：351 项通过
4. 用临时数据目录和 `3114` 端口启动了一次本地服务器，确认 `/class`、`/rewards`、`/ai`、`/manifest.webmanifest`、`/sw.js`、`/offline.html`、`/icons/icon-192.png`、`/pwa.js` 都能返回 200。
5. 更新 `.gitignore`，确保临时草稿 `ai-call.tmp.txt` 不会进入仓库。
6. 重新生成 `G5-3聊天室-部署包.zip`，把新增的服务端模块和全部 `public/` 文件放进去。
7. 执行 `git add -A`、`git commit`、`git push origin main`，提交是 `319005d`。
8. Railway 检测到 GitHub 的 `main` 分支更新，自动开始部署。
9. 用 `railway deployment list --json` 查看部署状态，确认：
   - 最新部署的 `commitHash` 是 `319005d004e76fbd5ed6a763725975af9775a3d1`
   - 部署状态是 `SUCCESS`
10. 用 HTTP 请求检查线上页面和 PWA 文件，确认新版本已经生效。

这次没有把 `data/` 目录、管理员密码、AI 密钥或 Railway 登录令牌放进 GitHub 或部署包。

---

## 2. 当前线上配置

### 2.1 GitHub

| 项目 | 值 |
| --- | --- |
| 仓库 | `BEN71421/g53-chatroom` |
| 分支 | `main` |
| 地址 | <https://github.com/BEN71421/g53-chatroom> |
| 当前提交 | `319005d`（`Add class tools, rewards center, PWA offline support, and AI updates`） |

### 2.2 Railway

| 项目 | 值 |
| --- | --- |
| 工作区 | `ben71421's Projects` |
| 项目名 | `fortunate-courtesy` |
| 项目 ID | `1ffe0a7f-8f38-4fb1-a290-161a0f82db38` |
| 环境 | `production` |
| 环境 ID | `91d56d46-d326-414f-a575-5b180809fd26` |
| 服务名 | `g5-3-chatroom` |
| 服务 ID | `72f89642-8ce7-4b2f-a3e2-fbfe2bde0292` |
| 代码来源 | GitHub `BEN71421/g53-chatroom`，`main` 分支，开启 Auto Deploy |
| 区域 | `iad` |
| 持久卷 | `g5-3-chatroom-volume` → `/data`，容量 500 MB（部署时已用约 44 MB） |
| 线上地址 | <https://g5-3-chatroom-production.up.railway.app> |
| 最近一次确认成功的部署 ID | `cb27ce97-6f74-4a0f-8a9c-363a4e541d6e` |

### 2.3 Railway 环境变量

部署时在 Railway 里看到的变量名包括：

| 变量名 | 作用 | 说明 |
| --- | --- | --- |
| `DATA_DIR` | 数据目录 | **必须是 `/data`**，这样 SQLite 数据库才会放在持久卷里 |
| `ADMIN_PASSWORD` | 管理员登录密码 | 值只在 Railway 里查看，不要写进代码、文档、聊天群或截图 |
| `AI_PROVIDER` | 小 AI 使用的服务提供方 | 按需设置 |
| `GITHUB_REPO` | 部署辅助信息 | 当前为 `BEN71421/g53-chatroom` |
| `GITHUB_BRANCH` | 部署辅助信息 | 当前为 `main` |

如果以后要启用真实 AI 接口，可能还需要在 Railway Variables 里添加 AI 服务密钥，例如 `AI_API_KEY`、`AI_SECRET_KEY` 等。**这些密钥不能写进 `public/`、`README`、`DEPLOYMENT.md`、GitHub 或部署包。**

Railway 还会自动提供一批 `RAILWAY_*` 变量（项目 ID、域名、卷信息等），不需要手动修改。

### 2.4 需要的根目录文件

线上运行至少需要这些文件在项目根目录：

- `server.js`
- `ai-service.js`
- `web-push.js`
- `rewards-service.js`
- `class-service.js`
- `package.json`
- `render.yaml`（Render 用，Railway 里留着不碍事）
- `.nvmrc`
- `public/`
- `doc/`

运行数据不在这里：它在 Railway 的 `/data` 卷中，对应 `chatroom.db`。

---

## 3. 部署前准备

### 3.1 这台电脑上实际使用的程序路径

这些路径只适用于这台电脑。换一台电脑时，换成自己终端里的 `git`、`node`、`railway` 即可。

```powershell
$git = 'C:\Program Files\Git\cmd\git.exe'
$node = 'C:\Users\Administrator\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
$railway = 'C:\Users\Administrator\AppData\Roaming\npm\railway.cmd'
```

这个项目的目录是：

```powershell
Set-Location 'E:\Code\01 Chatroom'
```

### 3.2 登录状态

- GitHub 使用 Windows 凭据管理器里保存的凭据来推送 HTTPS 仓库；`git push` 能成功就不需要额外登录。
- Railway 命令行已经登录；可以用下面的命令确认：

```powershell
& $railway whoami
& $railway status
```

如果换了一台电脑、没有登录过 Railway：

```powershell
& $railway login
Set-Location 'E:\Code\01 Chatroom'
& $railway link
```

### 3.3 不要提交或上传的内容

`.gitignore` 已经忽略：

```gitignore
node_modules/
data/
doc/pas.txt
.DS_Store
*.tmp.txt
```

特别检查：

- **不要提交 `data/`**：里面有 `chatroom.db`、`ai-secret.key`、管理员密码文件等。
- **不要提交 `ai-call.tmp.txt`**：这是临时草稿，不是运行文件。
- **不要提交 `.tmp-*`**：这是部署和测试时的临时目录/压缩包。
- **不要把 Railway 登录令牌、AI 密钥、管理员密码写进文档或代码。**

---

## 4. 标准部署流程（推荐：GitHub → Railway 自动部署）

### 第一步：查看当前改动

```powershell
& $git status --short --branch
& $git diff --stat
& $git diff --check
```

确认：

- 没有把 `data/`、密码文件或临时文件列入待提交列表。
- 没有不必要的格式空白错误（`git diff --check` 没有输出）。

### 第二步：运行测试

```powershell
& $node --check server.js
& $node --check ai-service.js
& $node --check class-service.js
& $node --check rewards-service.js
& $node --check public/app.js
& $node --check public/ai.js
& $node --check public/pwa.js
& $node --check public/sw.js
& $node --check public/class.js
& $node --check public/rewards.js

& $node tools/test-class.mjs
& $node tools/test-pwa.mjs
& $node tools/test-rewards.mjs
```

这次的结果是：

- 班级互动：48 项通过
- PWA：82 项通过
- 奖励中心：351 项通过

### 第三步：本地启动一次做烟雾测试

用临时数据目录，避免碰到本机真实 `data/chatroom.db`：

```powershell
$env:PORT = '3114'
$env:DATA_DIR = 'E:\Code\01 Chatroom\.tmp-runtime-data'
& $node server.js
```

然后另开一个终端检查常用页面：

```powershell
$base = 'http://localhost:3114'
foreach ($path in @(
  '/api/health', '/class', '/rewards', '/ai', '/apps', '/todo', '/admin',
  '/manifest.webmanifest', '/sw.js', '/offline.html', '/icons/icon-192.png', '/pwa.js'
)) {
  $r = Invoke-WebRequest -Uri ($base + $path) -UseBasicParsing
  "$path -> $($r.StatusCode)"
}
```

按 `Ctrl + C` 停止服务器，然后删除临时数据：

```powershell
Remove-Item -LiteralPath 'E:\Code\01 Chatroom\.tmp-runtime-data' -Recurse -Force
```

### 第四步：更新部署包

GitHub 上的源码是 Railway 直接使用的；`G5-3聊天室-部署包.zip` 是给手动上传或本地备份使用的副本。

这个项目实际使用的打包方式：

```powershell
$root = 'E:\Code\01 Chatroom'
$stage = Join-Path $root '.tmp-deploy'

if (Test-Path -LiteralPath $stage) {
  Remove-Item -LiteralPath $stage -Recurse -Force
}
New-Item -ItemType Directory -Path $stage | Out-Null

foreach ($f in @(
  'server.js', 'ai-service.js', 'web-push.js', 'rewards-service.js', 'class-service.js',
  'package.json', 'render.yaml', 'README.md', '.nvmrc'
)) {
  Copy-Item -LiteralPath (Join-Path $root $f) -Destination $stage
}

Copy-Item -LiteralPath (Join-Path $root 'public') -Destination $stage -Recurse

New-Item -ItemType Directory -Path (Join-Path $stage 'doc') | Out-Null
foreach ($f in 'namelist.txt', 'blocked-profanity.txt') {
  Copy-Item -LiteralPath (Join-Path $root "doc\$f") -Destination (Join-Path $stage "doc\$f")
}

$guide = @'
G5-3 聊天室 · 部署包
====================

这个压缩包只包含部署需要的文件，不含聊天记录、学生账号、管理员密码、AI 密钥或其它私人文件。
本版本使用 Node.js 自带的 SQLite，需要 Node.js 22.5 或更高版本（.nvmrc 已指定 22）。

更新方法：用包内文件覆盖 GitHub 仓库 main 分支的同名文件，保持 public 和 doc 文件夹结构，不要上传 data。
确认 Railway 最新部署成功，然后打开线上地址并按 Ctrl + F5 刷新。
'@
Set-Content -LiteralPath (Join-Path $stage '部署说明.txt') -Value $guide -Encoding utf8

$zipPath = Join-Path $root 'G5-3聊天室-部署包.zip'
if (Test-Path -LiteralPath $zipPath) {
  Remove-Item -LiteralPath $zipPath -Force
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory(
  $stage, $zipPath,
  [System.IO.Compression.CompressionLevel]::Optimal,
  $false,
  [System.Text.Encoding]::UTF8
)

Remove-Item -LiteralPath $stage -Recurse -Force
```

本次还往部署包里放了一份 `部署说明.txt`，方便以后直接解压查看。

> `G5-3聊天室.html` 是没有服务器的单文件预览，不包含账号、待办、管理后台、班级互动、奖励中心、小 AI 和离线推送。完整功能请使用服务器版或线上网站。

### 第五步：提交并推送到 GitHub

```powershell
& $git add -A
& $git commit -m "说明这次改了什么"
& $git push origin main
```

确认远端已经更新：

```powershell
& $git status --short --branch
& $git log -1 --oneline
```

正常时应该看到 `## main...origin/main`（没有 `ahead`），最后一行是刚才的提交。

> 本次实际提交是：
>
> `319005d Add class tools, rewards center, PWA offline support, and AI updates`

### 第六步：等待 Railway 自动部署

Railway 配置为监听 GitHub 的 `main` 分支。`git push origin main` 成功后：

1. 可以在 Railway 网页 → 项目 `fortunate-courtesy` → 服务 `g5-3-chatroom` → **Deployments** 里看进度。
2. 或者用命令行：

```powershell
& $railway status
& $railway deployment list --json
```

部署成功后，最新一条部署应该：

- `status` 是 `SUCCESS`
- `meta.commitHash` 和本地 `git log -1` 的提交哈希一致
- 页面显示 `Online`

本次成功部署的信息：

- 部署 ID：`cb27ce97-6f74-4a0f-8a9c-363a4e541d6e`
- 提交：`319005d004e76fbd5ed6a763725975af9775a3d1`
- 状态：`SUCCESS`

### 第七步：线上验证

```powershell
$base = 'https://g5-3-chatroom-production.up.railway.app'
foreach ($path in @(
  '/api/health', '/class', '/rewards', '/ai', '/apps', '/todo', '/admin',
  '/manifest.webmanifest', '/sw.js', '/offline.html', '/icons/icon-192.png', '/pwa.js'
)) {
  $r = Invoke-WebRequest -Uri ($base + $path + '?v=deploy-check') -UseBasicParsing
  "$path -> $($r.StatusCode), $($r.Headers['Content-Type'])"
}
(Invoke-WebRequest -Uri ($base + '/api/health') -UseBasicParsing).Content
```

正常时至少应该看到：

- 各页面和静态资源返回 `200`
- `/api/health` 里：
  - `"ok": true`
  - `"storage": "persistent-volume"`
  - `"dataDir": "/data"`

最后在浏览器打开线上地址，按 `Ctrl + F5` 强制刷新。

---

## 5. 备用流程：用 Railway 命令行直接上传

有些时候这台电脑连不上 `github.com:443`，`git push` 会超时。这种情况下，如果只是想让线上先更新，可以直接把**已经 commit 的干净版本**送到 Railway。

这个流程**只更新 Railway，不会更新 GitHub**。网络恢复后还要再补一次 `git push`。

### 5.1 确认本地已经提交

```powershell
& $git status --short --branch
& $git log -1 --oneline
```

未提交的改动不属于这次上传，所以要先决定是否 commit。

### 5.2 从 Git 提交生成干净目录

不要直接上传整个工作目录，因为里面可能有 `data/`、临时文件或本机草稿。用 `git archive` 只导出已提交的文件：

```powershell
$root = 'E:\Code\01 Chatroom'
$git = 'C:\Program Files\Git\cmd\git.exe'
$railway = 'C:\Users\Administrator\AppData\Roaming\npm\railway.cmd'

Set-Location $root
& $git archive --format=zip --output=.tmp-railway-src.zip HEAD
Expand-Archive -LiteralPath .tmp-railway-src.zip -DestinationPath .tmp-railway-deploy
```

可以检查临时目录里没有私人文件：

```powershell
Get-ChildItem '.tmp-railway-deploy' -Recurse -Force |
  Where-Object { $_.FullName -match 'chatroom\.db|ai-secret\.key|password' }
```

正常应该没有输出。

### 5.3 上传到 Railway

使用固定的项目、环境和服务的 ID/名称，避免链接到别的项目：

```powershell
& $railway up '.tmp-railway-deploy' `
  --path-as-root `
  -p '1ffe0a7f-8f38-4fb1-a290-161a0f82db38' `
  -e 'production' `
  -s 'g5-3-chatroom' `
  -m '说明这次改了什么' `
  --detach --json -y
```

- `--path-as-root`：把临时目录里的文件当成项目根目录。
- `--detach`：上传后立即返回，不一直挂着看日志。
- `-m`：这次部署在 Railway 里的说明。
- `--json`：输出部署 ID 等信息。

命令成功时大概会返回：

```json
{"deploymentId":"...","logsUrl":"https://railway.com/project/..."}
```

### 5.4 查看结果并清理

```powershell
& $railway status
& $railway deployment list --json
```

等最新部署变成 `SUCCESS` 后，执行线上验证（和第七步一样），最后删除临时目录：

```powershell
Remove-Item -LiteralPath '.tmp-railway-deploy' -Recurse -Force
Remove-Item -LiteralPath '.tmp-railway-src.zip' -Force
```

---

## 6. Railway 项目怎么配置

如果以后需要重新建一个 Railway 项目，按下面设置。

### 6.1 连接 GitHub

1. 登录 <https://railway.com/>。
2. 新建项目，选择从 GitHub 仓库部署。
3. 选择仓库 `BEN71421/g53-chatroom`。
4. 分支选择 `main`。
5. 服务名可以设为 `g5-3-chatroom`。
6. 保持 Auto Deploy 开启。

`package.json` 里已经写好：

- `engines.node`: `>=22.5.0`
- `scripts.start`: `node server.js`

Railway 会识别为 Node 项目，使用 `npm install` 构建并执行 `npm start`。

### 6.2 持久卷

1. 在服务里添加 Volume。
2. 挂载路径填 `/data`。
3. 在 Variables 里设置 `DATA_DIR=/data`。
4. 不要删除已有的 `g5-3-chatroom-volume`，否则账号、消息、待办、VIP 钱包等数据库内容会失去。

现在的持久卷信息：

- 名称：`g5-3-chatroom-volume`
- 挂载路径：`/data`
- 容量：500 MB

### 6.3 管理员密码

- 在 Railway Variables 里设置 `ADMIN_PASSWORD`。
- 管理员后台地址是 `/admin`。
- 建议不要在班级群、GitHub、README 或截图里写这个密码。

### 6.4 小 AI（可选）

- 默认的 AI 提供方由 `AI_PROVIDER` 控制。
- 如果要接入需要密钥的服务，在 Railway Variables 里设置密钥（例如 `AI_API_KEY`、`AI_SECRET_KEY`）。
- 密钥只放在 Railway；不要写进 JSON、前端脚本或文档。

### 6.5 公开访问

Railway 服务的 Public Networking 开启后，会生成类似 `https://g5-3-chatroom-production.up.railway.app` 的域名；当前域名就是上面写的地址。

---

## 7. 数据存储与备份

- 本地开发的数据在 `E:\Code\01 Chatroom\data\chatroom.db`。
- 线上数据在 Railway 持久卷的 `/data/chatroom.db`。
- 所有账号、消息、私聊、待办、头像、VIP 与 五三币、禁言/封禁记录都在 SQLite 数据库里。
- `.gitignore` 已忽略 `data/`；`git archive` 也只会导出已 tracked 的文件，所以临时目录里天然没有私密数据。

**重要：**

- 不要把 `data/` 上传到 GitHub。
- 不要为了“重新部署”删除 Railway Volume。
- 更换代码不等于更换数据。GitHub 推送只更新代码，`/data` 中的数据库会保留。
- `ai-secret.key`、管理员密码文件和数据库都应视为私密文件。

需要备份线上数据时，最稳妥的是在 Railway 里拆下或暂停服务后复制 Volume，或者用 Railway CLI 的 SSH / 文件下载功能在数据库没有写入时复制 `chatroom.db` 以及可能存在的 `-wal`、`-shm` 文件。**不要用 Git 部署数据文件。**

---

## 8. 本次新增内容在线上怎么检查

| 页面或文件 | 地址 | 说明 |
| --- | --- | --- |
| 首页 | `/` | 登录 / 注册 / 聊天室 |
| 应用中心 | `/apps` | 应用入口 |
| 五三待办 | `/todo` | 个人待办清单 |
| 班级互动 | `/class` | 投票、随机点名、排行榜等 |
| 奖励中心 | `/rewards` | 每日任务、兑换商店和五三币流水 |
| 小 AI | `/ai` | AI 助手 |
| 管理后台 | `/admin` | 管理员登录后使用 |
| PWA 清单 | `/manifest.webmanifest` | 安装为应用时使用 |
| Service Worker | `/sw.js` | 离线缓存和通知 |
| 离线页 | `/offline.html` | 断网提示 |
| PWA 图标 | `/icons/icon-192.png` 等 | 应用图标 |
| 新年主题样式 | `/newyear.css` | 只在 `html.ny-on` 下生效，自动到期 |
| 新年主题脚本 | `/newyear.js` | 自动开关、到期计时和灯笼 / 烟花装饰 |

检查健康状态：

```powershell
(Invoke-WebRequest -Uri 'https://g5-3-chatroom-production.up.railway.app/api/health' -UseBasicParsing).Content
```

正常结果应该包含：

```json
{"ok":true,"storage":"persistent-volume","dataDir":"/data"}
```

---

## 9. 常见问题

### GitHub 已经 push，但 Railway 还是旧页面

1. 打开 Railway 的 Deployments，确认最新部署的 commit 和本地 `git log -1` 一致。
2. 如果状态是 `BUILDING`，等它变成 `SUCCESS`。
3. 如果是 `FAILED` 或 `CRASHED`，看部署日志；常见原因是 Node 版本太低或启动报错。
4. 浏览器按 `Ctrl + F5` 强刷；如果启用了 PWA/Service Worker，也可以关闭再重新打开页面。

### `git push` 报 `Failed to connect to github.com:443`

- 这是当前网络连不上 GitHub，不是仓库损坏。
- 先检查网络、代理或 VPN，再重试 `git push origin main`。
- 如果只是想先让线上更新，可以按第 5 节直接用 Railway CLI 上传；之后网络恢复再补推 GitHub。
- 不要为了“能推上去”把令牌写入仓库 URL 或保存到项目文件中。

### `railway` 命令找不到

这台电脑直接使用完整路径：

```powershell
& 'C:\Users\Administrator\AppData\Roaming\npm\railway.cmd' status
```

换一台电脑的话，先安装并登录 Railway CLI；登录后进入项目目录执行 `railway link`。

### Railway 部署成功，但账号或聊天记录不见了

重点检查两处：

1. Volume 是否仍挂载在 `/data`。
2. Variables 里是否有 `DATA_DIR=/data`。

如果两者都正确，数据应该在 `/data/chatroom.db`。不要在没有备份时删除或重建 Volume。

### 页面提示 `node:sqlite` 相关错误

项目使用 Node.js 自带的 `node:sqlite`，需要 **Node.js 22.5 或更高版本**。检查：

- `.nvmrc` 是否还在；
- `package.json` 的 `engines.node` 是否是 `>=22.5.0`；
- Railway 实际运行的 Node 版本。

### 管理员密码忘了

在 Railway 的项目变量里重新设置 `ADMIN_PASSWORD`，保存并重新部署/重启后使用新密码。不要把密码写进文档或仓库。

### 离线/安装功能不更新

`sw.js` 会缓存静态资源。部署后强刷页面；如果还不更新，关闭所有该站点的标签页，重新打开，让 Service Worker 检查更新。

---

## 10. 回滚

### 通过 GitHub 回滚

```powershell
& $git revert '这里填有问题的提交哈希'
& $git push origin main
```

Railway 会自动重新部署回滚后的版本。`git revert` 会新增一条反向提交，比较适合已经推送过的提交。

### 直接在 Railway 回滚

在 Railway 的 Deployments 里选择之前一个状态为 `SUCCESS` 的部署重新部署。注意：**回滚代码不会回滚数据库**；如果新版本改过数据库结构，要另外确认数据兼容性。

---

## 11. 每次部署前的检查清单

```text
[ ] git status 里没有 data/、ai-secret、password、*.tmp.txt、.tmp-*
[ ] 相关 node --check 通过
[ ] 项目测试通过
[ ] 部署包里包含最新根目录服务模块（server.js、ai-service.js、web-push.js、rewards-service.js、class-service.js）
[ ] git commit 成功
[ ] git push origin main 成功
[ ] Railway 最新部署状态是 SUCCESS，commit 与本地一致
[ ] /api/health 显示 persistent-volume 和 /data
[ ] 常用页面返回 200，浏览器 Ctrl + F5 后正常
[ ] 测试临时目录已删除
```

---

## 12. 部署后的当前状态

最后一次确认的正常线上状态：

- 线上 URL：<https://g5-3-chatroom-production.up.railway.app>
- 首页、应用中心、五三待办、班级互动、奖励中心、小 AI、管理后台均返回 200。
- PWA 资源 `/manifest.webmanifest`、`/sw.js`、`/offline.html`、`/icons/icon-192.png`、`/pwa.js` 均返回 200。
- `/api/health` 返回 `storage: "persistent-volume"`、`dataDir: "/data"`。
- 本地报表：班级互动 48 项通过、PWA 82 项通过、奖励中心 351 项通过。

如果以后页面打不开，先看 Railway 最新部署的状态和日志，再检查 `/data` 持久卷和 `DATA_DIR=/data`。
