import websocket from '@fastify/websocket';
import type { FastifyInstance } from 'fastify';
import type { SessionManager } from '@main/services/session-manager';
import { WS_EVENTS } from '@shared/constants';
import type { CapturedRequest, SessionsSnapshot } from '@shared/types';

interface WSMessage {
  type: string;
  data?: unknown;
  sessionId?: string;
  ts: number;
}

export async function registerSessionEventsWs(
  app: FastifyInstance,
  manager: SessionManager,
): Promise<void> {
  await app.register(websocket);

  app.get('/api/session/events', { websocket: true }, (socket) => {
    const send = (msg: WSMessage): void => {
      if (socket.readyState === 1) socket.send(JSON.stringify(msg));
    };

    // 连接建立时先推一份会话快照，供前端初始化
    send({ type: WS_EVENTS.SESSIONS_CHANGED, data: manager.snapshot(), ts: Date.now() });

    const onCaptured = (r: CapturedRequest): void =>
      send({ type: WS_EVENTS.REQUEST_CAPTURED, data: r, sessionId: r.sessionId, ts: Date.now() });
    const onCleared = (p: { sessionId: string }): void =>
      send({ type: WS_EVENTS.SESSION_CLEARED, sessionId: p?.sessionId, ts: Date.now() });
    const onSessionsChanged = (snap: SessionsSnapshot): void =>
      send({ type: WS_EVENTS.SESSIONS_CHANGED, data: snap, ts: Date.now() });

    manager.on(WS_EVENTS.REQUEST_CAPTURED, onCaptured);
    manager.on(WS_EVENTS.SESSION_CLEARED, onCleared);
    manager.on(WS_EVENTS.SESSIONS_CHANGED, onSessionsChanged);

    socket.on('close', () => {
      manager.off(WS_EVENTS.REQUEST_CAPTURED, onCaptured);
      manager.off(WS_EVENTS.SESSION_CLEARED, onCleared);
      manager.off(WS_EVENTS.SESSIONS_CHANGED, onSessionsChanged);
    });
  });
}
