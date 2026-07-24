# ClawFlow Browser

AI 辅助抓包分析桌面工具（内嵌浏览器 + CDP 抓包 + AI 分析）。

在一个内嵌浏览器里边浏览边抓包，按会话隔离管理请求，配合离线代码生成、跨请求关联可视化、会话审计，以及可选的 LLM 智能分析，帮助做 Web 接口调试与逆向前期分析。

## 功能特性

### 内嵌浏览器 & 多会话
- 内嵌浏览器（Electron `WebContentsView`）：地址栏 + 前进 / 后退 / 刷新 / 停止 / 清空抓包。
- **多会话管理**：左侧会话栏支持新建 / 切换 / 删除 / 双击重命名；**每个会话拥有独立的浏览视图与请求集合**，切换会话即切换页面（各自保留页面与前进/后退历史）。
- **亮 / 暗双主题**，一键切换。

### 网络抓包
- 基于 Chrome DevTools Protocol（CDP Network domain）抓取请求：`requestWillBeSent` / `responseReceived` / `loadingFinished`。
- 附加页面级 `fetch` / `XHR` hook，补齐前端发起的请求。
- 抓包写入当前激活会话，实时通过 WebSocket 推送到界面。

### 请求详情 & 搜索导出
- **请求详情**：概览 / 请求 / 响应多 Tab，headers 键值表 + body 自动 JSON 美化 + base64/二进制标记 + 复制。
- **搜索 / 过滤**：按 URL 关键字 + Method 实时过滤，显示「过滤数 / 总数」。
- **导出 HAR / JSON**：一键导出当前会话全部请求（HAR 1.2 可导入 Chrome DevTools / Charles / Fiddler）。

### 代码生成（离线，无需 LLM）
- 请求详情「代码」Tab 一键生成 **cURL / Python(`requests`) / Node(`fetch`)** 可运行代码，含 headers/body，shell 转义、`base64:` body 自动解码。

### AI 智能分析（需配置 LLM）
- **单请求分析**：解读接口用途、关键参数（签名/加密/时间戳/token 等）、可能的加密/签名算法猜测与复现建议。
- **会话级 AI Chat**：基于当前会话全部抓包请求做多轮对话式分析，可用「#序号」引用具体请求，可勾选附带选中请求的完整明细。
- LLM 调用在主进程完成，API Key 不进入网页上下文；兼容任意 OpenAI 兼容接口（可配 Base URL / API Key / Model 并测试连接）。

### 跨请求关联 & 审计（离线，无需 LLM）
- **跨请求关联可视化**：自动分析参数流转——某请求响应产出的值（`Set-Cookie` / 响应体字段）被后续请求当作 query / Cookie / Authorization / 请求体带入时，画成弧线依赖图 + 可点击的关联明细，快速看清鉴权/签名链路。
- **Session 审计视图**：概览（请求数/域名数/响应总量/时间跨度、方法与状态码分布）、按域名聚合、敏感字段高亮（token/鉴权/会话/密码/签名/密钥等，值脱敏展示）、请求时间线。

### 会话持久化
- 侧边栏「保留会话」开关：开启后会话结构与请求（含 body）落盘到本地 JSON，下次启动自动恢复，并可自动重开上次浏览的页面。

## 技术栈

- **Electron 33** + **electron-vite 3** + **electron-builder**
- **主进程**：Node.js, TypeScript, **Fastify 5**（`@fastify/cors` / `@fastify/websocket`）
- **渲染进程**：React 18, TypeScript, TailwindCSS, **Zustand**
- **测试**：Vitest 2（happy-dom）
- **包管理**：pnpm 9

## 快速开始

```bash
pnpm install        # 安装依赖
pnpm dev            # 启动开发模式（自动打开 Electron 窗口）
```

> 若 `pnpm dev` 报 `Cannot read properties of undefined (reading 'isPackaged')`：说明环境变量 `ELECTRON_RUN_AS_NODE=1` 让 Electron 以纯 Node 模式启动。执行 `unset ELECTRON_RUN_AS_NODE && pnpm dev` 即可（若每次新终端都存在，检查 `~/.zshrc` / `~/.zshenv`）。

### 常用命令

```bash
pnpm build          # 生产构建（main + preload + renderer 三通道）
pnpm typecheck      # 双 tsconfig 类型检查
pnpm test           # 运行 vitest 单测
pnpm test:watch     # watch 模式
pnpm lint           # ESLint
pnpm format         # Prettier 格式化
```

### 使用说明

1. 启动后在地址栏输入网址并 **Go**，页面在内嵌浏览器中打开。
2. 点「**开始抓包**」开始记录网络请求；再点「**停止抓包**」暂停。
3. 右侧统一面板通过顶部 Tab 切换 **请求列表 / 请求详情 / 关联 / 审计 / AI 对话**；面板左边缘可拖动调宽，右上角可折叠。
4. 点击请求列表任一行查看详情，或在「代码」Tab 生成 cURL/Python/Node 代码。
5. 需要 AI 分析前，先在侧边栏「**⚙️ 设置**」里填好 LLM 的 Base URL / API Key / Model 并「测试连接」。
6. 用左侧会话栏新建 / 切换 / 重命名会话，不同会话彼此独立。

## 打包发布（electron-builder）

配置见根目录 `electron-builder.yml`，图标说明见 `build/README.md`。

```bash
pnpm pack:dir       # 仅打包为免安装目录（release/<platform>-<arch>/），最快，用于验证配置
pnpm dist           # 打当前平台安装包 → release/
pnpm dist:mac       # macOS：dmg + zip（arm64 + x64）
pnpm dist:win       # Windows：NSIS 安装程序（x64）
pnpm dist:linux     # Linux：AppImage + deb（x64）
```

- 产物统一输出到 `release/`（已加入 `.gitignore`）。
- 仅打包 `out/**` + `package.json` + 生产依赖（`dependencies` 自动裁剪进 `app.asar`）。
- macOS 未配置签名证书时以 ad-hoc 签名（`mac.identity: null`），本地可直接运行；首次打开若被拦截，右键 →「打开」，或执行 `xattr -dr com.apple.quarantine "/Applications/ClawFlow Browser.app"`。正式分发需配置签名与公证。
- 跨平台：mac 包需在 macOS 构建，Windows/Linux 包建议在对应系统或 CI 上构建。
- 应用图标：替换 `build/icon.png`（≥512×512，推荐 1024×1024）即可，electron-builder 自动转各平台格式。
- 首次安装 Electron 二进制若下载超时：项目 `.npmrc` 已配置淘宝镜像；仍失败时可手动 `unzip` 缓存 zip 到 `node_modules/.pnpm/electron@*/node_modules/electron/dist/` 并补写 `path.txt`。

## 架构：数据流

```
┌───────────────────────────────────────────────────────────────────┐
│                    Electron Main Process                          │
│                                                                   │
│  ┌────────────────┐   ┌────────────────┐   ┌──────────────────┐   │
│  │ WebContentsView│──▶│  CdpCapture    │──▶│  SessionStore    │   │
│  │  (每个会话)    │   │ (CDP Network)  │   │ (内存 + Emitter) │   │
│  └────────────────┘   └────────────────┘   └────────┬─────────┘   │
│                                                     │             │
│                                                     ▼             │
│  ┌────────────────────────────────────────────────────────────┐   │
│  │  Fastify (127.0.0.1:随机端口)                              │   │
│  │  • /api/health · /api/session · /api/requests · /api/sessions│  │
│  │  • WS /api/session/events   ◀── EventEmitter               │   │
│  └────────────────────────────────────────────────────────────┘   │
│                          ▲                                        │
└──────────────────────────┼────────────────────────────────────────┘
                           │ HTTP + WebSocket（跨窗口 CORS）
                           │
┌──────────────────────────┼────────────────────────────────────────┐
│                          ▼                                        │
│               Renderer (React SPA)                                │
│  • services/api.ts     ── fetch()                                 │
│  • services/ws.ts      ── WebSocket + 指数退避重连                │
│  • services/ipc.ts     ── window.clawflowBrowser.ipc              │
│  • stores/*            ── Zustand（session / ui / chat）          │
└───────────────────────────────────────────────────────────────────┘
                           ▲
                           │ IPC（原生交互：视图 bounds / DevTools / 启停抓包）
                           │
                    Preload (contextBridge)
```

- **HTTP + WS**：数据平面（会话、请求、请求推送）。
- **IPC**：控制平面（视图布局 bounds、DevTools、启停抓包、导航）。

## 目录结构

```
src/
├─ main/                    Electron 主进程
│  ├─ index.ts              入口：Fastify + BrowserWindow + IPC handlers
│  ├─ browser/              WebContentsView 会话视图管理 + CDP 抓包
│  ├─ server/               Fastify（health / session / requests / sessions + WS）
│  ├─ services/             会话存储/管理、持久化、LLM 配置与客户端
│  ├─ ipc/                  IPC handlers（tab / capture / app / ai）
│  └─ shared/               constants + types（被 preload/renderer 共享）
├─ preload/                 contextBridge → window.clawflowBrowser + 内嵌页 hook 注入
└─ renderer/src/            React 界面（会话栏 / 地址栏 / 浏览器 / 右侧统一面板）
   ├─ components/           SessionSidebar / AddressBar / WebViewFrame / RightPanel / Correlation / Audit / Chat / Settings ...
   ├─ services/             api / ws / ipc + exporters（HAR/JSON）+ codegen + correlate + audit
   └─ stores/               Zustand（sessionStore / uiStore / chatStore）

tests/                      Vitest 单元测试
```

## License

MIT
