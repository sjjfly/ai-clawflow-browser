import type { FastifyInstance } from 'fastify';
import type { SessionStore } from '@main/services/session-store';

export function registerSessionRoutes(app: FastifyInstance, store: SessionStore): void {
  app.get('/api/session', async () => store.meta());

  app.delete('/api/session/requests', async () => {
    const before = store.list().length;
    store.clear();
    return { deleted: before };
  });
}
