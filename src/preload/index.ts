import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '@shared/constants';
import type {
  AiChatRequest,
  AiResult,
  BrowserBounds,
  CapturedRequest,
  LlmConfig,
  TabInfo,
} from '@shared/types';

const portArg = process.argv.find((a) => a.startsWith('--clawflow-backend-port='));
const backendPort = portArg ? Number(portArg.split('=')[1]) : 8000;
const apiBaseUrl = `http://127.0.0.1:${backendPort}/api`;
const wsBaseUrl = `ws://127.0.0.1:${backendPort}/api`;

const ipc = {
  backendPort: () => ipcRenderer.invoke(IPC.APP_BACKEND_PORT) as Promise<number>,
  saveFile: (defaultPath: string, content: string) =>
    ipcRenderer.invoke(IPC.APP_SAVE_FILE, { defaultPath, content }) as Promise<{
      saved: boolean;
      filePath?: string;
    }>,
  getPersist: () => ipcRenderer.invoke(IPC.APP_GET_PERSIST) as Promise<boolean>,
  setPersist: (enabled: boolean) =>
    ipcRenderer.invoke(IPC.APP_SET_PERSIST, { enabled }) as Promise<boolean>,

  aiGetConfig: () => ipcRenderer.invoke(IPC.AI_GET_CONFIG) as Promise<LlmConfig>,
  aiSetConfig: (config: LlmConfig) =>
    ipcRenderer.invoke(IPC.AI_SET_CONFIG, config) as Promise<LlmConfig>,
  aiTestConfig: (config: LlmConfig) =>
    ipcRenderer.invoke(IPC.AI_TEST_CONFIG, config) as Promise<AiResult>,
  aiAnalyze: (req: CapturedRequest) =>
    ipcRenderer.invoke(IPC.AI_ANALYZE, req) as Promise<AiResult>,
  aiChat: (payload: AiChatRequest) =>
    ipcRenderer.invoke(IPC.AI_CHAT, payload) as Promise<AiResult>,

  listTabs: () => ipcRenderer.invoke(IPC.TAB_LIST) as Promise<TabInfo[]>,
  setBounds: (bounds: BrowserBounds) => ipcRenderer.invoke(IPC.TAB_SET_BOUNDS, { bounds }) as Promise<boolean>,
  hideAll: () => ipcRenderer.invoke(IPC.TAB_HIDE_ALL) as Promise<boolean>,
  navigate: (url: string) => ipcRenderer.invoke(IPC.TAB_NAVIGATE, { url }) as Promise<boolean>,
  goBack: () => ipcRenderer.invoke(IPC.TAB_GO_BACK) as Promise<boolean>,
  goForward: () => ipcRenderer.invoke(IPC.TAB_GO_FORWARD) as Promise<boolean>,
  reload: () => ipcRenderer.invoke(IPC.TAB_RELOAD) as Promise<boolean>,
  devtools: () => ipcRenderer.invoke(IPC.TAB_DEVTOOLS) as Promise<boolean>,
  clearStorage: () => ipcRenderer.invoke(IPC.TAB_CLEAR_STORAGE) as Promise<boolean>,

  startCapture: () => ipcRenderer.invoke(IPC.CAPTURE_START) as Promise<boolean>,
  stopCapture: () => ipcRenderer.invoke(IPC.CAPTURE_STOP) as Promise<boolean>,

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
