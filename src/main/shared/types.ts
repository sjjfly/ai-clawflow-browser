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

/** 多会话侧边栏展示用的会话摘要 */
export interface SessionSummary {
  id: string;
  name: string;
  startedAt: string;
  requestCount: number;
  isActive: boolean;
  /** 主要域名，用于侧边栏副标题展示（取最近一条请求 host，回退到目标 URL host） */
  host?: string;
  targetUrl?: string;
  /** 该会话最后浏览的页面 URL（每会话独立视图恢复用） */
  lastUrl?: string;
}

/** SESSIONS_CHANGED 事件与 GET /api/sessions 的载荷 */
export interface SessionsSnapshot {
  sessions: SessionSummary[];
  activeSessionId: string;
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

/** OpenAI 兼容 LLM 配置（baseUrl 可指向任意兼容服务） */
export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

/** AI 调用统一结果：ok=false 时带 error 文案 */
export interface AiResult {
  ok: boolean;
  content?: string;
  error?: string;
}

/** 会话级 Chat 的一轮对话（不含 system，system 由主进程根据会话请求构造） */
export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** AI_CHAT 请求载荷：基于某会话的多条抓包请求做对话式分析 */
export interface AiChatRequest {
  sessionId: string;
  /** 历史对话（含本次用户输入），按时间顺序 */
  messages: ChatTurn[];
  /** 需要附带完整明细的请求 id（如列表中选中的请求） */
  detailIds?: string[];
}
