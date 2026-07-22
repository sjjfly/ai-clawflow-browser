import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import { SessionStore } from './services/session-store';
import { startEmbeddedServer, type EmbeddedServer } from './server/embedded';
import { BrowserManager } from './browser/browser-manager';
import { registerTabHandlers } from './ipc/tab-handlers';
import { registerCaptureHandlers } from './ipc/capture-handlers';
import { registerAppHandlers } from './ipc/app-handlers';
import { APP_NAME } from './shared/constants';

const isDev = !app.isPackaged;
let mainWindow: BrowserWindow | null = null;
let embedded: EmbeddedServer | null = null;
let browserManager: BrowserManager | null = null;
const disposers: Array<() => void> = [];
const sessionStore = new SessionStore();

async function createWindow(backendPort: number) {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    title: APP_NAME,
    backgroundColor: '#0a0a0f',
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

  browserManager = new BrowserManager(mainWindow, sessionStore);
  disposers.push(registerTabHandlers(browserManager));
  disposers.push(registerCaptureHandlers(browserManager));
  disposers.push(registerAppHandlers(() => backendPort));

  if (isDev) {
    await mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'] ?? 'http://localhost:5173');
  } else {
    await mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  }
}

app.whenReady().then(async () => {
  embedded = await startEmbeddedServer({ store: sessionStore, version: app.getVersion() });
  console.log(`[embedded] http://127.0.0.1:${embedded.port}`);
  await createWindow(embedded.port);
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
  await embedded?.close();
});
