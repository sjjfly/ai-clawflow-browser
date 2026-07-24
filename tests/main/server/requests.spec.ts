import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { startEmbeddedServer, type EmbeddedServer } from '@main/server/embedded';
import { SessionManager } from '@main/services/session-manager';

describe('/api/requests/*', () => {
  let server: EmbeddedServer | null = null;
  let manager: SessionManager;

  beforeEach(async () => {
    manager = new SessionManager();
    server = await startEmbeddedServer({ manager, port: 0 });
  });
  afterEach(async () => {
    await server?.close();
    manager.destroy();
    server = null;
  });

  const url = (p: string) => `http://127.0.0.1:${server!.port}${p}`;

  it('GET /api/requests 空列表', async () => {
    const res = await fetch(url('/api/requests'));
    const body = await res.json();
    expect(body).toEqual({ total: 0, items: [] });
  });

  it('GET /api/requests 支持 tabId / urlContains 过滤', async () => {
    manager.addToActive({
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
    manager.addToActive({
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
    const added = manager.addToActive({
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

  it('GET /api/requests?sessionId= 只返回指定会话的请求', async () => {
    manager.addToActive({
      sessionId: 'default',
      tabId: 1,
      source: 'cdp',
      method: 'GET',
      url: 'https://a.com/',
      host: '',
      path: '',
      requestHeaders: {},
      startedAt: new Date().toISOString(),
    });
    // 新建并激活 S2，往 S2 写一条
    const s2 = manager.createSession({ name: 'S2' });
    manager.addToActive({
      sessionId: s2.id,
      tabId: 9,
      source: 'cdp',
      method: 'GET',
      url: 'https://b.com/',
      host: '',
      path: '',
      requestHeaders: {},
      startedAt: new Date().toISOString(),
    });

    const inDefault = await fetch(url('/api/requests?sessionId=default')).then((r) => r.json());
    expect(inDefault.total).toBe(1);
    expect(inDefault.items[0].url).toBe('https://a.com/');

    const inS2 = await fetch(url(`/api/requests?sessionId=${s2.id}`)).then((r) => r.json());
    expect(inS2.total).toBe(1);
    expect(inS2.items[0].url).toBe('https://b.com/');
  });
});
