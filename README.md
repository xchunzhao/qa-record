# qa-record

薄壳包装 Playwright 的内部 recorder，让 tester 用一条命令录出 `.spec.ts` 文件。

- **给 tester 看的用法**：[TESTER_GUIDE.md](./TESTER_GUIDE.md)
- 本文件是**给维护者看的**：架构、开发、发布流程。

---

## 它做什么

Tester 跑：
```
qa-record <case-id>
```
→ 弹出真实浏览器（Chrome/Edge），tester 手动点点点 → 关掉浏览器 → 生成 `~/.qa-record/tests/<case-id>-<timestamp>.spec.ts`，交给开发。

首次运行会先弹一次登录窗口，把 cookies + localStorage 存到 `~/.qa-record/auth.json`。之后录制会带着登录态直接进应用。登录失效会自动检测并重新弹登录。

## 架构

```
src/
├── cli.ts                # 入口：解析参数 → 决定 login / record
├── config.ts             # 读 qa.config.js（项目本地 > ~/.qa-record/qa.config.js）
├── browser.ts            # 探测本机 Chrome / Edge 可执行路径
├── auth.ts               # 登录流：launchPersistentContext 拉起浏览器，
│                         # 手动轮询抓 cookies+localStorage 存 auth.json
│                         # （不用 storageState() 是因为它触发闪屏）
├── record.ts             # 录制流：newContext + storageState 加载登录态，
│                         # 挂 recorder / keyboard / badge，等浏览器关闭
├── types.ts              # Config / DetectedBrowser / CapturedState
├── recorder/
│   ├── sink.ts           # 调 Playwright 内部 `_enableRecorder` 拿 codegen 输出
│   ├── keyboard.ts       # 补录键盘事件（Playwright recorder 漏 Enter 等键）
│   └── badge.ts          # 页面右上角贴 🎬 <case-id> 红标
└── util/
    └── wait-closed.ts    # 追踪"我们自己开的页"，最后一个关掉才算录制结束
                          # （用户日常 Edge 窗口不算）
```

### 一些非显然的点

- **打包方式**：`bun build --target=node --format=cjs --external playwright-core`，产物是单文件 `dist/qa-record.js`。playwright-core 保留为运行时依赖（自带 chromium 太大）。
- **依赖注入 playwright 内部 API**：`sink.ts` 用了未公开的 `context._enableRecorder(...)`，Playwright 升级可能失效，升级前先手测。
- **不用系统 Chrome 的默认 profile**：录制用 `chromium.launch()` 起一个干净临时 profile；登录用 `launchPersistentContext` 起独立临时 profile。这样跟用户日常浏览器完全隔离。
- **登录态用 cookies + localStorage 手抓**，不用 `context.storageState()`。原因：`storageState()` 会创建后台 CDP 连接，触发 Edge 的登录态识别机制产生闪屏。
- **spec 文件名带秒级时间戳** + `wx` flag 打开：`<id>-YYYYMMDD-HHMMSS.spec.ts`，同秒撞了自动加 `-2 / -3`，绝不覆盖历史录制。
- **下载文件**：Playwright launch 强制通过 CDP 把浏览器下载行为设成 `allowAndName`（临时目录 + GUID 命名），这是内建行为改不掉。`record.ts` 监听 `download` 事件把文件另存到 `~/Downloads/<原文件名>` 并在终端打印路径。浏览器下载栏里显示 UUID / "Open file" 打不开是**已知现象**，让 tester 去终端看路径。

## 开发

```bash
npm install
cp qa.config.example.js qa.config.js   # 改里面 baseURL
npm run dev -- <case-id>               # build + 跑一次

npm run typecheck                       # tsc --noEmit
npm run build                           # 只产出 dist/qa-record.js
```

首次开发要装一次 chromium（playwright-core 只带 API 不带浏览器）：本机装了 Chrome/Edge 就用系统的，`browser.ts` 会自动探测。

## 发布链

> 老板懒到不想 `git clone`，也不想 `npm install -g` —— 所以搞了个 installer 仓库让 tester 一行 curl 装完。

发布分两个仓库：

1. **本仓库（xchunzhao/qa-record）**：源码。改代码在这里 commit。
2. **installer 仓库（xchunzhao/praestoclaw-installer-staging，分支 `qa-record`）**：托管 `installer.sh` / `installer.ps1` 和打包好的 `qa-record.tgz`。tester 一行 curl 拉的是这个。

发一版的完整流程：

```bash
# 1) 本仓库改代码 → commit
git commit -am "fix: xxx"

# 2) 打 tgz（会跑 build + npm ci --omit=dev + tar + npm install 恢复 devDeps）
npm run pack:tgz
# 产出 qa-record.tgz（含 dist/ + node_modules/ + package.json）

# 3) 复制 tgz 到 installer 仓库并 push
cp qa-record.tgz ../praestoclaw-installer-staging/qa-record.tgz
cd ../praestoclaw-installer-staging
git checkout qa-record
git add qa-record.tgz
git commit -m "qa-record: xxx"
git push origin qa-record
```

Tester 下次跑安装命令（或已装用户重跑）就会拉到新版。老配置（`auth.json` / `qa.config.js` / `tests/`）会被 installer 保留，只覆盖 `dist/` + `node_modules/` + `package.json`。

### installer 里的环境列表

`installer.sh` / `installer.ps1` 头部有个 `ENV_NAMES` / `$Environments` 数组，加/删环境改这两个文件（保持同步），然后走上面步骤 3 push 即可。

## qa.config.js

Tester 侧默认放 `~/.qa-record/qa.config.js`（installer 初次装的时候按选择写入）。开发时也可以在项目根放一个 `qa.config.js`，本地优先。

```js
module.exports = {
  baseURL: 'https://your-app.com',
  loginCheck: { urlIncludes: '/login' },  // 打开首页被跳到含这个的 URL = 登录态失效
  // storageState: './auth.json',           // 登录态文件名，默认 auth.json
  // channel: 'chrome',                     // 强制某浏览器；不填自动 chrome > edge
};
```

## 已知限制

- **Enter 键有时录不到**：Playwright 内部 recorder 的问题。Tester 指南里已说明"优先点按钮别按 Enter"。
- **hover 触发的菜单录不到**：同上。
- **滚动录不到**：Playwright 回放会自动滚到目标元素，所以不需要录。
- **下载文件在浏览器下载栏显示 UUID**：见上面架构里"下载文件"那段。
- **只测过 macOS + Windows 的 Chrome / Edge**：Linux 理论上能跑（`browser.ts` 里有路径），没实测。

## 维护者交接

- 联系过的原作者：维护者
- 用户群：Societas 项目 tester
- 部署目标：`~/.qa-record/`（Mac/Linux）、`%USERPROFILE%\.qa-record\`（Windows）
- 遇到 Playwright 升级破坏 recorder API，优先看 `src/recorder/sink.ts` 里的 `_enableRecorder` 调用
