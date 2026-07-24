import type { FastifyInstance } from 'fastify';
import type { SessionManager } from '@main/services/session-manager';

export function registerRequestsRoutes(app: FastifyInstance, manager: SessionManager): void {
  app.get<{
    Querystring: {
      sessionId?: string;
      tabId?: string;
      source?: 'cdp' | 'hook';
      method?: string;
      host?: string;
      urlContains?: string;
      limit?: string;
      offset?: string;
    };
  }>('/api/requests', async (req) => {
    const q = req.query;
    const filter = {
      tabId: q.tabId ? Number(q.tabId) : undefined,
      source: q.source,
      method: q.method,
      host: q.host,
      urlContains: q.urlContains,
      limit: q.limit ? Number(q.limit) : undefined,
      offset: q.offset ? Number(q.offset) : undefined,
    };
    const items = manager.list(filter, q.sessionId);
    return { total: items.length, items };
  });

  app.get<{ Params: { id: string }; Querystring: { sessionId?: string } }>(
    '/api/requests/:id',
    async (req, reply) => {
      const r = manager.getById(req.params.id, req.query.sessionId);
      if (!r) {
        reply.code(404);
        return { error: 'not_found', id: req.params.id };
      }
      return r;
    },
  );
}
