# ClawFlow Browser

AI 辅助抓包分析桌面工具（BrowserView + CDP + AI）。

`ai_clawflow` 主项目 De-Electronize Step 2 的独立 Electron 项目：把 BrowserView + CDP + AI 分析 拆到独立进程。

## 技术栈

- Electron 33 + electron-vite
- React 18 + TypeScript + Tailwind CSS
- Fastify（本地控制平面 + WebSocket）
- Vitest（单测）
- 状态管理：Zustand

## 目录结构

```
src/
  main/         Electron 主进程（BrowserView、CDP、Fastify 服务）
  preload/      Preload 脚本（contextBridge / 页面 hooks）
  renderer/     React 渲染进程 UI
tests/          Vitest 测试
```

## 常用命令

```bash
pnpm install       # 安装依赖
pnpm dev           # 启动 electron-vite 开发模式
pnpm build         # 构建生产包
pnpm typecheck     # 类型检查（node + web 双 tsconfig）
pnpm test          # 运行 vitest 单测
pnpm lint          # ESLint
pnpm format        # Prettier 格式化
```

## 里程碑

- **M0（进行中）**：脚手架 + 最小 Electron 启动，本地控制平面雏形。
- 后续里程碑详见 `../ai_clawflow/docs/superpowers/plans/`。
