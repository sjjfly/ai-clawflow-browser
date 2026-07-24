export const APP_NAME = 'ClawFlow Browser';
export const DEFAULT_SESSION_ID = 'default';

export const IPC = {
  APP_BACKEND_PORT: 'app:backend-port',
  APP_SAVE_FILE: 'app:save-file',
  APP_GET_PERSIST: 'app:get-persist',
  APP_SET_PERSIST: 'app:set-persist',

  AI_GET_CONFIG: 'ai:get-config',
  AI_SET_CONFIG: 'ai:set-config',
  AI_TEST_CONFIG: 'ai:test-config',
  AI_ANALYZE: 'ai:analyze',
  AI_CHAT: 'ai:chat',

  TAB_NEW: 'tab:new',
  TAB_CLOSE: 'tab:close',
  TAB_LIST: 'tab:list',
  TAB_SET_ACTIVE: 'tab:set-active',
  TAB_SET_BOUNDS: 'tab:set-bounds',
  TAB_HIDE_ALL: 'tab:hide-all',
  TAB_NAVIGATE: 'tab:navigate',
  TAB_GO_BACK: 'tab:go-back',
  TAB_GO_FORWARD: 'tab:go-forward',
  TAB_RELOAD: 'tab:reload',
  TAB_DEVTOOLS: 'tab:devtools',
  TAB_CLEAR_STORAGE: 'tab:clear-storage',

  TAB_UPDATED: 'tab:updated',
  TAB_CLOSED: 'tab:closed',

  CAPTURE_START: 'capture:start',
  CAPTURE_STOP: 'capture:stop',
  CAPTURE_STATUS: 'capture:status',

  TAB_HOOK_REPORT: 'tab:hook-report',
} as const;

export type IpcChannel = (typeof IPC)[keyof typeof IPC];

export const WS_EVENTS = {
  REQUEST_CAPTURED: 'request.captured',
  REQUEST_UPDATED: 'request.updated',
  SESSION_CLEARED: 'session.cleared',
  /** 会话结构变化（新建/切换/删除/重命名）时推送完整快照 */
  SESSIONS_CHANGED: 'sessions.changed',
} as const;

export type WsEventType = (typeof WS_EVENTS)[keyof typeof WS_EVENTS];
