export {};

import type {
  AiChatRequest,
  AiResult,
  BrowserBounds,
  CapturedRequest,
  LlmConfig,
  TabInfo,
} from '@shared/types';

interface ClawflowBrowserIPC {
  backendPort(): Promise<number>;
  saveFile(defaultPath: string, content: string): Promise<{ saved: boolean; filePath?: string }>;
  getPersist(): Promise<boolean>;
  setPersist(enabled: boolean): Promise<boolean>;

  aiGetConfig(): Promise<LlmConfig>;
  aiSetConfig(config: LlmConfig): Promise<LlmConfig>;
  aiTestConfig(config: LlmConfig): Promise<AiResult>;
  aiAnalyze(req: CapturedRequest): Promise<AiResult>;
  aiChat(payload: AiChatRequest): Promise<AiResult>;

  listTabs(): Promise<TabInfo[]>;
  setBounds(bounds: BrowserBounds): Promise<boolean>;
  hideAll(): Promise<boolean>;
  navigate(url: string): Promise<boolean>;
  goBack(): Promise<boolean>;
  goForward(): Promise<boolean>;
  reload(): Promise<boolean>;
  devtools(): Promise<boolean>;
  clearStorage(): Promise<boolean>;

  startCapture(): Promise<boolean>;
  stopCapture(): Promise<boolean>;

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
