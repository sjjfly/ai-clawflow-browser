export {};

import type { BrowserBounds, TabInfo } from '@shared/types';

interface ClawflowBrowserIPC {
  backendPort(): Promise<number>;

  newTab(url?: string): Promise<TabInfo>;
  closeTab(tabId: number): Promise<boolean>;
  listTabs(): Promise<TabInfo[]>;
  setActive(tabId: number): Promise<boolean>;
  setBounds(bounds: BrowserBounds): Promise<boolean>;
  hideAll(): Promise<boolean>;
  navigate(tabId: number, url: string): Promise<boolean>;
  goBack(tabId: number): Promise<boolean>;
  goForward(tabId: number): Promise<boolean>;
  reload(tabId: number): Promise<boolean>;
  devtools(tabId: number): Promise<boolean>;
  clearStorage(tabId: number): Promise<boolean>;

  startCapture(tabId: number): Promise<boolean>;
  stopCapture(tabId: number): Promise<boolean>;

  onTabUpdated(cb: (tab: TabInfo) => void): () => void;
  onTabClosed(cb: (p: { id: number }) => void): () => void;
  onCaptureStatus(cb: (s: { tabId: number; isCapturing: boolean }) => void): () => void;
}

declare global {
  interface Window {
    clawflowBrowser: {
      apiBaseUrl: string;
      wsBaseUrl: string;
      version: string;
      ipc: ClawflowBrowserIPC;
    };
  }
}
