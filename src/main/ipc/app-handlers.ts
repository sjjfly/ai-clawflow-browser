import { ipcMain, dialog, BrowserWindow } from 'electron';
import { writeFile } from 'node:fs/promises';
import { IPC } from '@shared/constants';

export interface SaveFileArgs {
  defaultPath: string;
  content: string;
}

export interface SaveFileResult {
  saved: boolean;
  filePath?: string;
}

export function registerAppHandlers(getBackendPort: () => number): () => void {
  ipcMain.handle(IPC.APP_BACKEND_PORT, () => getBackendPort());

  ipcMain.handle(IPC.APP_SAVE_FILE, async (_e, args: SaveFileArgs): Promise<SaveFileResult> => {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null;
    const res = win
      ? await dialog.showSaveDialog(win, { defaultPath: args.defaultPath })
      : await dialog.showSaveDialog({ defaultPath: args.defaultPath });
    if (res.canceled || !res.filePath) return { saved: false };
    await writeFile(res.filePath, args.content, 'utf-8');
    return { saved: true, filePath: res.filePath };
  });

  return () => {
    ipcMain.removeHandler(IPC.APP_BACKEND_PORT);
    ipcMain.removeHandler(IPC.APP_SAVE_FILE);
  };
}

export interface PersistToggle {
  isPersistEnabled(): boolean;
  setPersistEnabled(enabled: boolean): boolean;
}

export function registerPersistHandlers(manager: PersistToggle): () => void {
  ipcMain.handle(IPC.APP_GET_PERSIST, () => manager.isPersistEnabled());
  ipcMain.handle(IPC.APP_SET_PERSIST, (_e, args: { enabled: boolean }) =>
    manager.setPersistEnabled(Boolean(args?.enabled)),
  );
  return () => {
    ipcMain.removeHandler(IPC.APP_GET_PERSIST);
    ipcMain.removeHandler(IPC.APP_SET_PERSIST);
  };
}
