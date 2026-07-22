export const APP_NAME = 'ClawFlow Browser';
export const DEFAULT_SESSION_ID = 'default';

export const IPC = {
  APP_BACKEND_PORT: 'app:backend-port',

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
} as const;

export type WsEventType = (typeof WS_EVENTS)[keyof typeof WS_EVENTS];
