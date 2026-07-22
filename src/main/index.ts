import { app, BrowserWindow } from 'electron';
import path from 'node:path';

const isDev = !app.isPackaged;

async function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    title: 'ClawFlow Browser',
    backgroundColor: '#0a0a0f',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      // NOTE: intentional; preload reads process.argv (backend-port, tab-id).
      // Do not enable sandbox without moving args through IPC first.
      sandbox: false,
    },
  });

  if (isDev) {
    await win.loadURL(process.env['ELECTRON_RENDERER_URL'] ?? 'http://localhost:5173');
  } else {
    await win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
