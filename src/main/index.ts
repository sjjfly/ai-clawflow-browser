import { app, BrowserWindow, nativeImage, type NativeImage } from 'electron';
import path from 'node:path';
import { SessionManager } from './services/session-manager';
import { FileSessionPersistence } from './services/session-persistence';
import { LlmConfigStore } from './services/llm-config-store';
import { startEmbeddedServer, type EmbeddedServer } from './server/embedded';
import { BrowserManager } from './browser/browser-manager';
import { registerTabHandlers } from './ipc/tab-handlers';
import { registerCaptureHandlers } from './ipc/capture-handlers';
import { registerAppHandlers, registerPersistHandlers } from './ipc/app-handlers';
import { registerAiHandlers } from './ipc/ai-handlers';
import { APP_NAME } from './shared/constants';

const isDev = !app.isPackaged;
let mainWindow: BrowserWindow | null = null;

// 打包后 mac 用应用包内 icns、win 用 exe 内 ico，均由 electron-builder 生成，
// 无需在此设置；此处仅为开发期（未打包）补上窗口/Dock 图标。build/ 不进打包产物。
function loadDevIcon(): NativeImage | undefined {
  if (!isDev) return undefined;
  // 运行时 __dirname = out/main，项目根在其上两级。
  const iconPath = path.join(__dirname, '..', '..', 'build', 'icon.png');
  const img = nativeImage.createFromPath(iconPath);
  return img.isEmpty() ? undefined : img;
}
const devIcon = loadDevIcon();
let embedded: EmbeddedServer | null = null;
let browserManager: BrowserManager | null = null;
const disposers: Array<() => void> = [];
const persistence = new FileSessionPersistence(
  path.join(app.getPath('userData'), 'clawflow-sessions.json'),
);
const sessionManager = new SessionManager({ persistence });
const llmConfigStore = new LlmConfigStore(
  path.join(app.getPath('userData'), 'clawflow-llm.json'),
);

async function createWindow(backendPort: number) {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    title: APP_NAME,
    backgroundColor: '#0a0a0f',
    // Windows/Linux 开发期窗口图标（mac 忽略此项，改用下方 Dock 图标）。
    ...(devIcon ? { icon: devIcon } : {}),
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      // NOTE: intentional; preload reads process.argv (backend-port, tab-id).
      // Do not enable sandbox without moving args through IPC first.
      sandbox: false,
      additionalArguments: [`--clawflow-backend-port=${backendPort}`],
    },
  });

  browserManager = new BrowserManager(mainWindow, sessionManager);
  disposers.push(registerTabHandlers(browserManager));
  disposers.push(registerCaptureHandlers(browserManager));
  disposers.push(registerAppHandlers(() => backendPort));
  disposers.push(registerPersistHandlers(sessionManager));
  disposers.push(registerAiHandlers(llmConfigStore, sessionManager));

  if (isDev) {
    await mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'] ?? 'http://localhost:5173');
  } else {
    await mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  }
}

app.whenReady().then(async () => {
  // macOS 开发期 Dock 图标（打包后由应用包 icns 提供，无需设置）。
  if (devIcon && process.platform === 'darwin') app.dock?.setIcon(devIcon);
  embedded = await startEmbeddedServer({ manager: sessionManager, version: app.getVersion() });
  console.log(`[embedded] http://127.0.0.1:${embedded.port}`);
  await createWindow(embedded.port);
  // 每会话独立视图：BrowserManager 构造时已按会话快照创建视图，
  // 并懒加载激活会话的 lastUrl，无需在此额外开标签页。
});

app.on('window-all-closed', async () => {
  for (const d of disposers) d();
  browserManager?.destroyAll();
  await embedded?.close();
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', async () => {
  for (const d of disposers) d();
  browserManager?.destroyAll();
  sessionManager.destroy();
  await embedded?.close();
});
