import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import type { SessionManager } from '@main/services/session-manager';
import { registerHealthRoute } from './routes/health';
import { registerSessionRoutes } from './routes/session';
import { registerRequestsRoutes } from './routes/requests';
import { registerSessionEventsWs } from './ws/session-events';

export interface EmbeddedServerOptions {
  manager: SessionManager;
  host?: string;
  port?: number;
  version?: string;
}

export interface EmbeddedServer {
  app: FastifyInstance;
  port: number;
  close: () => Promise<void>;
}

export async function startEmbeddedServer(opts: EmbeddedServerOptions): Promise<EmbeddedServer> {
  const app = Fastify({ logger: false });
  await app.register(cors, { origin: true });

  const version = opts.version ?? '0.1.0';
  registerHealthRoute(app, { version });
  registerSessionRoutes(app, opts.manager);
  registerRequestsRoutes(app, opts.manager);
  await registerSessionEventsWs(app, opts.manager);

  const address = await app.listen({ host: opts.host ?? '127.0.0.1', port: opts.port ?? 0 });
  const url = new URL(address);
  const port = Number(url.port);

  return {
    app,
    port,
    close: async () => {
      await app.close();
    },
  };
}
