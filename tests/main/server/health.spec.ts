import { describe, it, expect, afterEach } from 'vitest';
import { startEmbeddedServer, type EmbeddedServer } from '@main/server/embedded';
import { SessionManager } from '@main/services/session-manager';

describe('Embedded Fastify + /api/health', () => {
  let server: EmbeddedServer | null = null;

  afterEach(async () => {
    await server?.close();
    server = null;
  });

  it('startEmbeddedServer 返回 port 且 > 0', async () => {
    server = await startEmbeddedServer({ manager: new SessionManager(), host: '127.0.0.1', port: 0 });
    expect(server.port).toBeGreaterThan(0);
  });

  it('GET /api/health 返回 { status: "ok", version: string }', async () => {
    server = await startEmbeddedServer({ manager: new SessionManager(), host: '127.0.0.1', port: 0 });
    const res = await fetch(`http://127.0.0.1:${server.port}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(typeof body.version).toBe('string');
  });
});
