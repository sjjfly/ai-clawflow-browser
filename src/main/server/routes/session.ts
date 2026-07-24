import type { FastifyInstance } from 'fastify';
import type { SessionManager } from '@main/services/session-manager';

export function registerSessionRoutes(app: FastifyInstance, manager: SessionManager): void {
  // 兼容旧接口：返回当前激活会话的 meta
  app.get('/api/session', async () => manager.activeMeta());

  // 清空请求：默认清空激活会话，可用 ?sessionId= 指定
  app.delete<{ Querystring: { sessionId?: string } }>(
    '/api/session/requests',
    async (req) => {
      const deleted = manager.clear(req.query.sessionId);
      return { deleted };
    },
  );

  // ---- 多会话管理 ----

  app.get('/api/sessions', async () => manager.snapshot());

  app.post<{ Body: { name?: string; url?: string } }>('/api/sessions', async (req) => {
    const created = manager.createSession(req.body ?? {});
    return { session: created, snapshot: manager.snapshot() };
  });

  app.post<{ Params: { id: string } }>('/api/sessions/:id/activate', async (req, reply) => {
    const s = manager.activateSession(req.params.id);
    if (!s) {
      reply.code(404);
      return { error: 'not_found', id: req.params.id };
    }
    return { session: s, snapshot: manager.snapshot() };
  });

  app.patch<{ Params: { id: string }; Body: { name?: string } }>(
    '/api/sessions/:id',
    async (req, reply) => {
      const s = manager.renameSession(req.params.id, req.body?.name ?? '');
      if (!s) {
        reply.code(404);
        return { error: 'not_found', id: req.params.id };
      }
      return { session: s, snapshot: manager.snapshot() };
    },
  );

  app.delete<{ Params: { id: string } }>('/api/sessions/:id', async (req, reply) => {
    const res = manager.deleteSession(req.params.id);
    if (!res.deleted) {
      reply.code(404);
      return { error: 'not_found', id: req.params.id };
    }
    return { deleted: true, snapshot: manager.snapshot() };
  });
}
