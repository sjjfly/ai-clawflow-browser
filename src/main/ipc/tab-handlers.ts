import { ipcMain } from 'electron';
import type { BrowserManager } from '@main/browser/browser-manager';
import { IPC } from '@shared/constants';
import type { BrowserBounds } from '@shared/types';

export function registerTabHandlers(mgr: BrowserManager): () => void {
  const handlers: Array<[string, (...a: any[]) => any]> = [
    [IPC.TAB_NEW, (_e, arg: { url?: string }) => mgr.newTab(arg?.url ?? 'about:blank')],
    [IPC.TAB_CLOSE, (_e, arg: { tabId: number }) => mgr.closeTab(arg.tabId)],
    [IPC.TAB_LIST, () => mgr.list()],
    [IPC.TAB_SET_ACTIVE, (_e, arg: { tabId: number }) => mgr.setActive(arg.tabId)],
    [IPC.TAB_SET_BOUNDS, (_e, arg: { bounds: BrowserBounds }) => { mgr.setBounds(arg.bounds); return true; }],
    [IPC.TAB_HIDE_ALL, () => { mgr.hideAll(); return true; }],
    [IPC.TAB_NAVIGATE, (_e, arg: { tabId: number; url: string }) => mgr.navigate(arg.tabId, arg.url)],
    [IPC.TAB_GO_BACK, (_e, arg: { tabId: number }) => mgr.goBack(arg.tabId)],
    [IPC.TAB_GO_FORWARD, (_e, arg: { tabId: number }) => mgr.goForward(arg.tabId)],
    [IPC.TAB_RELOAD, (_e, arg: { tabId: number }) => mgr.reload(arg.tabId)],
    [IPC.TAB_DEVTOOLS, (_e, arg: { tabId: number }) => mgr.openDevTools(arg.tabId)],
    [IPC.TAB_CLEAR_STORAGE, (_e, arg: { tabId: number }) => mgr.clearStorage(arg.tabId)],
  ];
  for (const [ch, fn] of handlers) ipcMain.handle(ch, fn);
  return () => {
    for (const [ch] of handlers) ipcMain.removeHandler(ch);
  };
}
