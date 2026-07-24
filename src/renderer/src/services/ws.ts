import type { WS_EVENTS } from '@shared/constants';
import type { CapturedRequest, SessionsSnapshot } from '@shared/types';

export type WsMessage =
  | { type: typeof WS_EVENTS.REQUEST_CAPTURED; data: CapturedRequest; sessionId: string; ts: number }
  | { type: typeof WS_EVENTS.SESSION_CLEARED; sessionId: string; ts: number }
  | { type: typeof WS_EVENTS.SESSIONS_CHANGED; data: SessionsSnapshot; ts: number };

export interface WsClient {
  close(): void;
}

export function connectSessionEvents(onMessage: (m: WsMessage) => void): WsClient {
  const url = `${window.clawflowBrowser.wsBaseUrl}/session/events`;
  let ws: WebSocket | null = null;
  let closed = false;
  let retry = 0;

  const open = () => {
    if (closed) return;
    ws = new WebSocket(url);
    ws.onmessage = (e) => {
      try {
        onMessage(JSON.parse(e.data));
      } catch {
        // ignore malformed frames
      }
    };
    ws.onclose = () => {
      if (closed) return;
      retry = Math.min(retry + 1, 6);
      setTimeout(open, Math.min(1000 * 2 ** retry, 15000));
    };
    ws.onopen = () => {
      retry = 0;
    };
  };
  open();

  return {
    close() {
      closed = true;
      ws?.close();
    },
  };
}
