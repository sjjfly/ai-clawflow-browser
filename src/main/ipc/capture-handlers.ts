import { ipcMain } from 'electron';
import type { BrowserManager } from '@main/browser/browser-manager';
import { IPC } from '@shared/constants';

export function registerCaptureHandlers(mgr: BrowserManager): () => void {
  const handlers: Array<[string, (...a: any[]) => any]> = [
    [IPC.CAPTURE_START, () => mgr.startCapture()],
    [IPC.CAPTURE_STOP, () => mgr.stopCapture()],
  ];
  for (const [ch, fn] of handlers) ipcMain.handle(ch, fn);
  return () => {
    for (const [ch] of handlers) ipcMain.removeHandler(ch);
  };
}
