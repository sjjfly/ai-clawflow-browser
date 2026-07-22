import { ipcMain } from 'electron';
import { IPC } from '@shared/constants';

export function registerAppHandlers(getBackendPort: () => number): () => void {
  const fn = () => getBackendPort();
  ipcMain.handle(IPC.APP_BACKEND_PORT, fn);
  return () => ipcMain.removeHandler(IPC.APP_BACKEND_PORT);
}
