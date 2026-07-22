import websocket from '@fastify/websocket';
import type { FastifyInstance } from 'fastify';
import type { SessionStore } from '@main/services/session-store';
import { WS_EVENTS } from '@shared/constants';
import type { CapturedRequest } from '@shared/types';

interface WSMessage {
  type: string;
  data?: unknown;
  ts: number;
}

export async function registerSessionEventsWs(
  app: FastifyInstance,
  store: SessionStore,
): Promise<void> {
  await app.register(websocket);

  app.get('/api/session/events', { websocket: true }, (socket) => {
    const send = (msg: WSMessage): void => {
      if (socket.readyState === 1) socket.send(JSON.stringify(msg));
    };

    const onCaptured = (r: CapturedRequest): void =>
      send({ type: WS_EVENTS.REQUEST_CAPTURED, data: r, ts: Date.now() });
    const onCleared = (): void =>
      send({ type: WS_EVENTS.SESSION_CLEARED, ts: Date.now() });

    store.on(WS_EVENTS.REQUEST_CAPTURED, onCaptured);
    store.on(WS_EVENTS.SESSION_CLEARED, onCleared);

    socket.on('close', () => {
      store.off(WS_EVENTS.REQUEST_CAPTURED, onCaptured);
      store.off(WS_EVENTS.SESSION_CLEARED, onCleared);
    });
  });
}
