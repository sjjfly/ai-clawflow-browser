import type { FastifyInstance } from 'fastify';
import type { SessionStore } from '@main/services/session-store';

export function registerRequestsRoutes(app: FastifyInstance, store: SessionStore): void {
  app.get<{
    Querystring: {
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
    const items = store.list(filter);
    return { total: items.length, items };
  });

  app.get<{ Params: { id: string } }>('/api/requests/:id', async (req, reply) => {
    const r = store.getById(req.params.id);
    if (!r) {
      reply.code(404);
      return { error: 'not_found', id: req.params.id };
    }
    return r;
  });
}
