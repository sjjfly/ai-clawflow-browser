import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '@shared/constants';
import type { BrowserBounds, TabInfo } from '@shared/types';

const portArg = process.argv.find((a) => a.startsWith('--clawflow-backend-port='));
const backendPort = portArg ? Number(portArg.split('=')[1]) : 8000;
const apiBaseUrl = `http://127.0.0.1:${backendPort}/api`;
const wsBaseUrl = `ws://127.0.0.1:${backendPort}/api`;

const ipc = {
  backendPort: () => ipcRenderer.invoke(IPC.APP_BACKEND_PORT) as Promise<number>,

  newTab: (url?: string) => ipcRenderer.invoke(IPC.TAB_NEW, { url }) as Promise<TabInfo>,
  closeTab: (tabId: number) => ipcRenderer.invoke(IPC.TAB_CLOSE, { tabId }) as Promise<boolean>,
  listTabs: () => ipcRenderer.invoke(IPC.TAB_LIST) as Promise<TabInfo[]>,
  setActive: (tabId: number) => ipcRenderer.invoke(IPC.TAB_SET_ACTIVE, { tabId }) as Promise<boolean>,
  setBounds: (bounds: BrowserBounds) => ipcRenderer.invoke(IPC.TAB_SET_BOUNDS, { bounds }) as Promise<boolean>,
  hideAll: () => ipcRenderer.invoke(IPC.TAB_HIDE_ALL) as Promise<boolean>,
  navigate: (tabId: number, url: string) => ipcRenderer.invoke(IPC.TAB_NAVIGATE, { tabId, url }) as Promise<boolean>,
  goBack: (tabId: number) => ipcRenderer.invoke(IPC.TAB_GO_BACK, { tabId }) as Promise<boolean>,
  goForward: (tabId: number) => ipcRenderer.invoke(IPC.TAB_GO_FORWARD, { tabId }) as Promise<boolean>,
  reload: (tabId: number) => ipcRenderer.invoke(IPC.TAB_RELOAD, { tabId }) as Promise<boolean>,
  devtools: (tabId: number) => ipcRenderer.invoke(IPC.TAB_DEVTOOLS, { tabId }) as Promise<boolean>,
  clearStorage: (tabId: number) => ipcRenderer.invoke(IPC.TAB_CLEAR_STORAGE, { tabId }) as Promise<boolean>,

  startCapture: (tabId: number) => ipcRenderer.invoke(IPC.CAPTURE_START, { tabId }) as Promise<boolean>,
  stopCapture: (tabId: number) => ipcRenderer.invoke(IPC.CAPTURE_STOP, { tabId }) as Promise<boolean>,

  onTabUpdated: (cb: (tab: TabInfo) => void) => {
    const wrap = (_: unknown, tab: TabInfo) => cb(tab);
    ipcRenderer.on(IPC.TAB_UPDATED, wrap);
    return () => ipcRenderer.off(IPC.TAB_UPDATED, wrap);
  },
  onTabClosed: (cb: (p: { id: number }) => void) => {
    const wrap = (_: unknown, p: { id: number }) => cb(p);
    ipcRenderer.on(IPC.TAB_CLOSED, wrap);
    return () => ipcRenderer.off(IPC.TAB_CLOSED, wrap);
  },
  onCaptureStatus: (cb: (s: { tabId: number; isCapturing: boolean }) => void) => {
    const wrap = (_: unknown, s: { tabId: number; isCapturing: boolean }) => cb(s);
    ipcRenderer.on(IPC.CAPTURE_STATUS, wrap);
    return () => ipcRenderer.off(IPC.CAPTURE_STATUS, wrap);
  },
};

contextBridge.exposeInMainWorld('clawflowBrowser', {
  apiBaseUrl,
  wsBaseUrl,
  version: '0.1.0',
  ipc,
});

declare global {
  interface Window {
    clawflowBrowser: {
      apiBaseUrl: string;
      wsBaseUrl: string;
      version: string;
      ipc: typeof ipc;
    };
  }
}
