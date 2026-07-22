# ClawFlow Browser

AI 辅助抓包分析桌面工具（内嵌浏览器 + CDP 抓包 + AI 分析）。

`ai_clawflow` 主项目 De-Electronize Step 2 的独立 Electron 项目：把 BrowserView + CDP + AI 分析拆到独立进程，与主项目（Python 后端 + 工作流引擎）解耦。

## M0 已交付能力

- 多 Tab 内嵌浏览器（WebContentsView），地址栏 + 前进/后退/刷新/DevTools
- CDP 网络抓包（Network domain）：`requestWillBeSent` / `responseReceived` / `loadingFinished`
- 页面级 fetch/XHR hook（`preload/hooks.cjs` + `webFrame.executeJavaScript`）
- 内嵌 Fastify HTTP + WebSocket 服务（`127.0.0.1` + 随机空闲端口）：
  - `GET /api/health`
  - `GET /api/session`、`DELETE /api/session/requests`
  - `GET /api/requests`（filter: tabId/source/method/host/urlContains/limit/offset）、`GET /api/requests/:id`
  - `WS /api/session/events`（`request.captured` / `session.cleared`）
- 内存 SessionStore（应用生命周期，退出即清空；无 SQLite 持久化）
- 单 Session、Multi-Tab 共享
- Renderer 最小 UI：AddressBar + WebViewFrame（bounds 上报）+ RequestList（Zustand + WS 实时同步）

**尚未包含**（M1+ 规划）：
- AI 分析（单请求参数分析、Session 审计、跨请求关联、cURL/Python/Node 代码生成、Chat UI）
- LLM 配置面板（`electron-store`）
- 请求详情 Drawer、虚拟滚动、搜索过滤 UI
- Windows / Linux 打包

## 技术栈

- **Electron 33** + **electron-vite 3** + **electron-builder**
- **主进程**：Node.js 22, TypeScript, **Fastify 5**, `@fastify/cors`, `@fastify/websocket`
- **渲染进程**：React 18, TypeScript, TailwindCSS, **Zustand**
- **测试**：Vitest 2（happy-dom）
- **包管理**：pnpm 9

## 目录结构

```
src/
├─ main/                    Electron 主进程
│  ├─ index.ts              入口：Fastify + BrowserWindow + IPC handlers
│  ├─ browser/
│  │  ├─ browser-manager.ts WebContentsView 多 Tab 管理
│  │  └─ cdp-capture.ts     CDP Network domain 抓包，写入 SessionStore
│  ├─ server/
│  │  ├─ embedded.ts        Fastify 启动 + 路由挂载
│  │  ├─ routes/            HTTP 路由（health / session / requests）
│  │  └─ ws/                WebSocket 端点（session-events）
│  ├─ services/
│  │  └─ session-store.ts   内存请求存储 + EventEmitter
│  ├─ ipc/                  IPC handlers（tab / capture / app）
│  └─ shared/               constants + types（被 preload/renderer 共享）
├─ preload/
│  ├─ index.ts              主窗口 preload：contextBridge → window.clawflowBrowser
│  └─ hooks.ts              WebContentsView 内嵌页 preload：fetch/XHR hook 注入
└─ renderer/
   └─ src/
      ├─ App.tsx            3 区布局
      ├─ components/        AddressBar / WebViewFrame / RequestList
      ├─ services/          api / ws / ipc 客户端封装
      └─ stores/            Zustand sessionStore

tests/                      Vitest 单元测试
out/                        electron-vite 构建产物
```

## 常用命令

> **注意**：本项目位于 `ai_clawflow` monorepo 同级目录，但不在同一 pnpm workspace 内。若从上级目录运行 pnpm 需加 `--ignore-workspace`。

```bash
pnpm install        # 安装依赖
pnpm dev            # 启动 electron-vite 开发模式（自动打开 Electron 窗口）
pnpm build          # 生产构建（main + preload + renderer 三通道）
pnpm typecheck      # tsconfig.node.json + tsconfig.web.json 双 tsconfig 类型检查
pnpm test           # 运行 vitest 单测（32 tests / 8 files）
pnpm test:watch     # watch 模式
pnpm lint           # ESLint
pnpm format         # Prettier 格式化
```

## 架构：数据流

```
┌───────────────────────────────────────────────────────────────────┐
│                    Electron Main Process                          │
│                                                                   │
│  ┌────────────────┐   ┌────────────────┐   ┌──────────────────┐   │
│  │ WebContentsView│──▶│  CdpCapture    │──▶│  SessionStore    │   │
│  │  (每个 Tab)    │   │ (CDP Network)  │   │ (内存 + Emitter) │   │
│  └────────────────┘   └────────────────┘   └────────┬─────────┘   │
│                                                     │             │
│                                                     ▼             │
│  ┌────────────────────────────────────────────────────────────┐   │
│  │  Fastify (127.0.0.1:随机端口)                              │   │
│  │  • /api/health · /api/session · /api/requests              │   │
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
│  • stores/sessionStore ── Zustand                                 │
└───────────────────────────────────────────────────────────────────┘
                           ▲
                           │ IPC (原生交互：Tab bounds / DevTools / capture ctrl)
                           │
                    Preload (contextBridge)
```

- **HTTP + WS**：数据平面（Session、Requests、请求推送）
- **IPC**：控制平面（Tab 生命周期、WebContentsView bounds 布局、DevTools、启停抓包）

## 与主项目 `ai_clawflow` 的关系

- **完全独立**：不共享代码库、不共享后端、不共享数据库
- 组件设计沿用 `ai_clawflow` 前端风格（Tailwind + Zustand）方便未来复用
- 主项目专注 Python 后端 + Frida + 工作流引擎 + PC 自动化
- 本项目专注：浏览器抓包 + Web 逆向前期分析 + AI 辅助

## 开发规范

- **TDD**：新功能先写失败测试再实现
- **类型安全**：主进程与 preload 共享 `src/main/shared/*`，渲染进程通过 `@shared/*` alias 引用同一份定义
- **YAGNI**：不引入未使用的抽象；SQLite / 持久化 / 复杂过滤 UI 等推迟到 M1+

## 里程碑

- ✅ **M0 Scaffold**：完成骨架 + 抓包 + 前后端最小闭环（本 README 描述范围）
- 🚧 **M1**：请求详情 Drawer、搜索/过滤、导出（HAR/JSON）、Session 持久化选项
- 🚧 **M2**：AI 分析（单请求 → cURL / Python / Node）、LLM 配置面板
- 🚧 **M3**：Session 审计、跨请求关联、Chat UI
- 🚧 **M4**：Windows/Linux 打包、发布流水线

详细里程碑规划见 `../ai_clawflow/docs/superpowers/plans/`。

## License

MIT
