import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import WebSocket from 'ws';
import { startEmbeddedServer, type EmbeddedServer } from '@main/server/embedded';
import { SessionStore } from '@main/services/session-store';

describe('WS /api/session/events', () => {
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

  it('新增请求时收到 request.captured 事件', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${server!.port}/api/session/events`);
    await new Promise((r) => ws.on('open', r));

    const messages: any[] = [];
    ws.on('message', (buf) => messages.push(JSON.parse(buf.toString())));

    store.add({
      sessionId: 'default',
      tabId: 1,
      source: 'cdp',
      method: 'GET',
      url: 'https://x.com/api',
      host: '',
      path: '',
      requestHeaders: {},
      startedAt: new Date().toISOString(),
    });

    await new Promise((r) => setTimeout(r, 100));
    expect(messages).toHaveLength(1);
    expect(messages[0].type).toBe('request.captured');
    expect(messages[0].data.url).toBe('https://x.com/api');
    ws.close();
  });

  it('clear() 触发 session.cleared', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${server!.port}/api/session/events`);
    await new Promise((r) => ws.on('open', r));

    const messages: any[] = [];
    ws.on('message', (buf) => messages.push(JSON.parse(buf.toString())));

    store.clear();
    await new Promise((r) => setTimeout(r, 100));
    expect(messages.some((m) => m.type === 'session.cleared')).toBe(true);
    ws.close();
  });
});
