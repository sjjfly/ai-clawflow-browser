import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import WebSocket from 'ws';
import { startEmbeddedServer, type EmbeddedServer } from '@main/server/embedded';
import { SessionManager } from '@main/services/session-manager';

describe('WS /api/session/events', () => {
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

  // 在 open 之前就挂载 message 监听，避免漏掉连接建立时立即下发的初始快照
  const openWs = async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${server!.port}/api/session/events`);
    const messages: any[] = [];
    ws.on('message', (buf) => messages.push(JSON.parse(buf.toString())));
    await new Promise((r) => ws.on('open', r));
    return { ws, messages };
  };

  it('连接建立时先收到 sessions.changed 快照', async () => {
    const { ws, messages } = await openWs();
    await new Promise((r) => setTimeout(r, 100));
    expect(messages[0].type).toBe('sessions.changed');
    expect(messages[0].data.activeSessionId).toBe('default');
    ws.close();
  });

  it('新增请求时收到 request.captured 事件（带 sessionId）', async () => {
    const { ws, messages } = await openWs();

    manager.addToActive({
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
    const captured = messages.filter((m) => m.type === 'request.captured');
    expect(captured).toHaveLength(1);
    expect(captured[0].data.url).toBe('https://x.com/api');
    expect(captured[0].sessionId).toBe('default');
    ws.close();
  });

  it('clear() 触发 session.cleared（带 sessionId）', async () => {
    const { ws, messages } = await openWs();

    manager.clear();
    await new Promise((r) => setTimeout(r, 100));
    const cleared = messages.find((m) => m.type === 'session.cleared');
    expect(cleared).toBeTruthy();
    expect(cleared.sessionId).toBe('default');
    ws.close();
  });

  it('新建会话广播 sessions.changed', async () => {
    const { ws, messages } = await openWs();

    manager.createSession({ name: 'S2' });
    await new Promise((r) => setTimeout(r, 100));
    const changed = messages.filter((m) => m.type === 'sessions.changed');
    // 初始快照 + 新建广播
    expect(changed.length).toBeGreaterThanOrEqual(2);
    expect(changed[changed.length - 1].data.sessions).toHaveLength(2);
    ws.close();
  });
});
