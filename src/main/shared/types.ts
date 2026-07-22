export type Source = 'cdp' | 'hook';

export interface CDPInitiator {
  type: 'parser' | 'script' | 'preload' | 'SignedExchange' | 'preflight' | 'other';
  stack?: unknown;
  url?: string;
  lineNumber?: number;
}

export interface HookCallRecord {
  type: 'fetch' | 'xhr' | 'crypto-encrypt' | 'crypto-decrypt' | 'crypto-hash' | 'subtle';
  algorithm?: string;
  input?: string;
  output?: string;
  meta?: Record<string, unknown>;
  ts: number;
}

export interface CapturedRequest {
  id: string;
  sessionId: string;
  tabId: number;
  tabTitle?: string;
  source: Source;

  method: string;
  url: string;
  host: string;
  path: string;
  requestHeaders: Record<string, string>;
  requestBody?: string;

  statusCode?: number;
  mimeType?: string;
  responseHeaders?: Record<string, string>;
  responseBody?: string;
  responseSize?: number;

  elapsedMs?: number;
  startedAt: string;
  requestIdExternal?: string;

  extra?: {
    initiator?: CDPInitiator;
    hookCalls?: HookCallRecord[];
    fromCache?: boolean;
    [key: string]: unknown;
  };
}

export interface SessionMeta {
  id: string;
  startedAt: string;
  requestCount: number;
}

export interface TabInfo {
  id: number;
  title: string;
  url: string;
  favicon?: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  isCapturing: boolean;
  isActive: boolean;
}

export interface BrowserBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}
