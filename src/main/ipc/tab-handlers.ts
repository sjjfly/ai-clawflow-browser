import { ipcMain } from 'electron';
import type { BrowserManager } from '@main/browser/browser-manager';
import { IPC } from '@shared/constants';
import type { BrowserBounds } from '@shared/types';

// 每会话独立视图：导航/刷新等作用于「当前激活会话的视图」，不再需要 tabId
export function registerTabHandlers(mgr: BrowserManager): () => void {
  const handlers: Array<[string, (...a: any[]) => any]> = [
    [IPC.TAB_LIST, () => mgr.list()],
    [IPC.TAB_SET_BOUNDS, (_e, arg: { bounds: BrowserBounds }) => { mgr.setBounds(arg.bounds); return true; }],
    [IPC.TAB_HIDE_ALL, () => { mgr.hideAll(); return true; }],
    [IPC.TAB_NAVIGATE, (_e, arg: { url: string }) => mgr.navigate(arg.url)],
    [IPC.TAB_GO_BACK, () => mgr.goBack()],
    [IPC.TAB_GO_FORWARD, () => mgr.goForward()],
    [IPC.TAB_RELOAD, () => mgr.reload()],
    [IPC.TAB_DEVTOOLS, () => mgr.openDevTools()],
    [IPC.TAB_CLEAR_STORAGE, () => mgr.clearStorage()],
  ];
  for (const [ch, fn] of handlers) ipcMain.handle(ch, fn);
  return () => {
    for (const [ch] of handlers) ipcMain.removeHandler(ch);
  };
}
