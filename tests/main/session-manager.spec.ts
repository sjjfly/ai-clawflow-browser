import { describe, it, expect } from 'vitest';
import { SessionManager } from '@main/services/session-manager';
import { WS_EVENTS } from '@main/shared/constants';
import type { CapturedRequest, SessionsSnapshot } from '@main/shared/types';

const sampleReq = (over: Partial<Omit<CapturedRequest, 'id'>> = {}): Omit<CapturedRequest, 'id'> => ({
  sessionId: 'ignored',
  tabId: 1,
  source: 'cdp',
  method: 'GET',
  url: 'https://x.com/a',
  host: '',
  path: '',
  requestHeaders: {},
  startedAt: new Date().toISOString(),
  ...over,
});

describe('SessionManager', () => {
  it('初始有一个 default 激活会话', () => {
    const m = new SessionManager();
    const snap = m.snapshot();
    expect(snap.sessions).toHaveLength(1);
    expect(snap.activeSessionId).toBe('default');
    expect(snap.sessions[0].isActive).toBe(true);
    m.destroy();
  });

  it('addToActive 强制把请求归属到激活会话', () => {
    const m = new SessionManager();
    const r = m.addToActive(sampleReq({ sessionId: 'whatever' }));
    expect(r.sessionId).toBe('default');
    expect(m.list()).toHaveLength(1);
    m.destroy();
  });

  it('createSession 自动激活，新会话请求相互隔离', () => {
    const m = new SessionManager();
    m.addToActive(sampleReq({ url: 'https://a.com/' }));
    const s2 = m.createSession({ name: 'S2' });
    expect(m.activeSessionId()).toBe(s2.id);
    m.addToActive(sampleReq({ url: 'https://b.com/' }));

    expect(m.list({}, 'default')).toHaveLength(1);
    expect(m.list({}, s2.id)).toHaveLength(1);
    expect(m.list({}, s2.id)[0].url).toBe('https://b.com/');
    m.destroy();
  });

  it('activateSession 切换激活会话', () => {
    const m = new SessionManager();
    const s2 = m.createSession({ name: 'S2' });
    expect(m.activeSessionId()).toBe(s2.id);
    m.activateSession('default');
    expect(m.activeSessionId()).toBe('default');
    m.destroy();
  });

  it('renameSession 改名', () => {
    const m = new SessionManager();
    const s = m.renameSession('default', '新名字');
    expect(s?.name).toBe('新名字');
    m.destroy();
  });

  it('deleteSession 删除后切到相邻会话', () => {
    const m = new SessionManager();
    const s2 = m.createSession({ name: 'S2' }); // 激活 s2
    m.deleteSession(s2.id);
    expect(m.activeSessionId()).toBe('default');
    expect(m.snapshot().sessions).toHaveLength(1);
    m.destroy();
  });

  it('删除唯一会话时自动补一个新的激活会话', () => {
    const m = new SessionManager();
    m.deleteSession('default');
    const snap = m.snapshot();
    expect(snap.sessions).toHaveLength(1);
    expect(snap.activeSessionId).not.toBe('default');
    m.destroy();
  });

  it('clear 只清空目标会话并返回删除数量', () => {
    const m = new SessionManager();
    m.addToActive(sampleReq());
    m.addToActive(sampleReq());
    expect(m.clear('default')).toBe(2);
    expect(m.list({}, 'default')).toHaveLength(0);
    m.destroy();
  });

  it('getById 跨会话查找', () => {
    const m = new SessionManager();
    const s2 = m.createSession({ name: 'S2' });
    const r = m.addToActive(sampleReq({ url: 'https://only-s2.com/' }));
    expect(m.getById(r.id)?.sessionId).toBe(s2.id);
    m.destroy();
  });

  it('会话结构变化广播 SESSIONS_CHANGED', () => {
    const m = new SessionManager();
    const snaps: SessionsSnapshot[] = [];
    m.on(WS_EVENTS.SESSIONS_CHANGED, (s: SessionsSnapshot) => snaps.push(s));
    m.createSession({ name: 'S2' });
    m.renameSession('default', 'X');
    expect(snaps.length).toBe(2);
    expect(snaps[0].sessions).toHaveLength(2);
    m.destroy();
  });

  it('抓包透传 REQUEST_CAPTURED 事件', () => {
    const m = new SessionManager();
    const got: CapturedRequest[] = [];
    m.on(WS_EVENTS.REQUEST_CAPTURED, (r: CapturedRequest) => got.push(r));
    m.addToActive(sampleReq());
    expect(got).toHaveLength(1);
    expect(got[0].sessionId).toBe('default');
    m.destroy();
  });
});
