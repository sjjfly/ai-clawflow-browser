import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { startEmbeddedServer, type EmbeddedServer } from '@main/server/embedded';
import { SessionStore } from '@main/services/session-store';

describe('/api/session/*', () => {
  let server: EmbeddedServer | null = null;
  let store: SessionStore;

  beforeEach(async () => {
    store = new SessionStore({ sessionId: 'default' });
    server = await startEmbeddedServer({ store, port: 0 });
  });
  afterEach(async () => {
    await server?.close();
    server = null;
  });

  const url = (p: string) => `http://127.0.0.1:${server!.port}${p}`;

  it('GET /api/session 返回 meta', async () => {
    const res = await fetch(url('/api/session'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe('default');
    expect(body.requestCount).toBe(0);
  });

  it('DELETE /api/session/requests 清空且返回 { deleted: N }', async () => {
    store.add({
      sessionId: 'default',
      tabId: 1,
      source: 'cdp',
      method: 'GET',
      url: 'https://x.com/',
      host: 'x.com',
      path: '/',
      requestHeaders: {},
      startedAt: new Date().toISOString(),
    });
    const res = await fetch(url('/api/session/requests'), { method: 'DELETE' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.deleted).toBe(1);
    expect(store.list()).toEqual([]);
  });
});
