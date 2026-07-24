import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { startEmbeddedServer, type EmbeddedServer } from '@main/server/embedded';
import { SessionManager } from '@main/services/session-manager';

describe('/api/session/* + /api/sessions/*', () => {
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

  it('GET /api/session 返回激活会话 meta', async () => {
    const res = await fetch(url('/api/session'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe('default');
    expect(body.requestCount).toBe(0);
  });

  it('DELETE /api/session/requests 清空激活会话且返回 { deleted: N }', async () => {
    manager.addToActive({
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
    expect(manager.list()).toEqual([]);
  });

  it('GET /api/sessions 返回快照（默认一个激活会话）', async () => {
    const snap = await fetch(url('/api/sessions')).then((r) => r.json());
    expect(snap.sessions).toHaveLength(1);
    expect(snap.activeSessionId).toBe('default');
    expect(snap.sessions[0].isActive).toBe(true);
  });

  it('POST /api/sessions 新建并自动激活', async () => {
    const res = await fetch(url('/api/sessions'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '小红书', url: 'https://www.xiaohongshu.com' }),
    });
    const body = await res.json();
    expect(body.session.name).toBe('小红书');
    expect(body.session.isActive).toBe(true);
    expect(body.snapshot.sessions).toHaveLength(2);
    expect(body.snapshot.activeSessionId).toBe(body.session.id);
  });

  it('POST /api/sessions/:id/activate 切换会话', async () => {
    const created = await fetch(url('/api/sessions'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    }).then((r) => r.json());

    const res = await fetch(url('/api/sessions/default/activate'), { method: 'POST' });
    const body = await res.json();
    expect(body.snapshot.activeSessionId).toBe('default');
    expect(created.session.id).not.toBe('default');
  });

  it('PATCH /api/sessions/:id 重命名', async () => {
    const res = await fetch(url('/api/sessions/default'), {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '重命名了' }),
    });
    const body = await res.json();
    expect(body.session.name).toBe('重命名了');
  });

  it('DELETE /api/sessions/:id 删除会话；删掉最后一个会自动补一个', async () => {
    const res = await fetch(url('/api/sessions/default'), { method: 'DELETE' });
    const body = await res.json();
    expect(body.deleted).toBe(true);
    // 删掉唯一会话后应自动创建新的激活会话
    expect(body.snapshot.sessions).toHaveLength(1);
    expect(body.snapshot.activeSessionId).not.toBe('default');
  });

  it('切换后 GET /api/session 反映新的激活会话', async () => {
    const created = await fetch(url('/api/sessions'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'S2' }),
    }).then((r) => r.json());
    const meta = await fetch(url('/api/session')).then((r) => r.json());
    expect(meta.id).toBe(created.session.id);
  });
});
