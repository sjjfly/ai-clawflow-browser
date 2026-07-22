import type { FastifyInstance } from 'fastify';

export function registerHealthRoute(app: FastifyInstance, opts: { version: string }): void {
  app.get('/api/health', async () => ({ status: 'ok', version: opts.version }));
}
