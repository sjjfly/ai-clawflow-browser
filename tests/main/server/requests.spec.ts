import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { startEmbeddedServer, type EmbeddedServer } from '@main/server/embedded';
import { SessionStore } from '@main/services/session-store';

describe('/api/requests/*', () => {
  let server: EmbeddedServer | null = null;
  let store: SessionStore;

  beforeEach(async () => {
    store = new SessionStore();
    server = await startEmbeddedServer({ store, port: 0 });
  });
  afterEach(async () => {
    await server?.close();
    server = null;
  });

  const url = (p: string) => `http://127.0.0.1:${server!.port}${p}`;

  it('GET /api/requests 空列表', async () => {
    const res = await fetch(url('/api/requests'));
    const body = await res.json();
    expect(body).toEqual({ total: 0, items: [] });
  });

  it('GET /api/requests 支持 tabId / urlContains 过滤', async () => {
    store.add({
      sessionId: 'default',
      tabId: 1,
      source: 'cdp',
      method: 'GET',
      url: 'https://x.com/a',
      host: '',
      path: '',
      requestHeaders: {},
      startedAt: new Date().toISOString(),
    });
    store.add({
      sessionId: 'default',
      tabId: 2,
      source: 'cdp',
      method: 'GET',
      url: 'https://x.com/b',
      host: '',
      path: '',
      requestHeaders: {},
      startedAt: new Date().toISOString(),
    });
    const r = await fetch(url('/api/requests?tabId=2')).then((r) => r.json());
    expect(r.total).toBe(1);
    expect(r.items[0].tabId).toBe(2);
  });

  it('GET /api/requests/:id 返回详情', async () => {
    const added = store.add({
      sessionId: 'default',
      tabId: 1,
      source: 'cdp',
      method: 'POST',
      url: 'https://x.com/api',
      host: '',
      path: '',
      requestHeaders: { auth: 't' },
      requestBody: 'hello',
      startedAt: new Date().toISOString(),
    });
    const r = await fetch(url(`/api/requests/${added.id}`)).then((r) => r.json());
    expect(r.id).toBe(added.id);
    expect(r.requestBody).toBe('hello');
  });

  it('GET /api/requests/:id 404 若不存在', async () => {
    const res = await fetch(url('/api/requests/nonexistent'));
    expect(res.status).toBe(404);
  });
});
