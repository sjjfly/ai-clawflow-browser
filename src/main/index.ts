import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import { SessionStore } from './services/session-store';
import { startEmbeddedServer, type EmbeddedServer } from './server/embedded';
import { APP_NAME } from './shared/constants';

const isDev = !app.isPackaged;
let mainWindow: BrowserWindow | null = null;
let embedded: EmbeddedServer | null = null;
const sessionStore = new SessionStore();

async function createWindow() {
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
      additionalArguments: [`--clawflow-backend-port=${embedded!.port}`],
    },
  });

  if (isDev) {
    await mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'] ?? 'http://localhost:5173');
  } else {
    await mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  }
}

app.whenReady().then(async () => {
  embedded = await startEmbeddedServer({ store: sessionStore, version: app.getVersion() });
  console.log(`[embedded] http://127.0.0.1:${embedded.port}`);
  await createWindow();
});

app.on('window-all-closed', async () => {
  await embedded?.close();
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', async () => {
  await embedded?.close();
});
