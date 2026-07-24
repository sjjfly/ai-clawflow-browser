import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  FileSessionPersistence,
  type PersistedState,
  type SessionPersistence,
} from '@main/services/session-persistence';
import { SessionManager } from '@main/services/session-manager';

const state: PersistedState = {
  activeSessionId: 's2',
  sessions: [
    { id: 's1', name: '会话 1', createdAt: '2026-01-01T00:00:00Z', requests: [] },
    {
      id: 's2',
      name: '登录抓包',
      createdAt: '2026-01-02T00:00:00Z',
      targetUrl: 'https://a.com',
      requests: [
        {
          id: 'r1',
          sessionId: 's2',
          tabId: 1,
          source: 'cdp',
          method: 'GET',
          url: 'https://a.com/x',
          host: 'a.com',
          path: '/x',
          requestHeaders: {},
          startedAt: '2026-01-02T00:00:01Z',
        },
      ],
    },
  ],
};

describe('FileSessionPersistence', () => {
  let dir: string;
  let file: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'clawflow-'));
    file = join(dir, 'sessions.json');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('默认未启用，loadState 返回 null', () => {
    const p = new FileSessionPersistence(file);
    expect(p.isEnabled()).toBe(false);
    expect(p.loadState()).toBeNull();
  });

  it('未启用时 saveState 不写盘', () => {
    const p = new FileSessionPersistence(file);
    p.saveState(state);
    expect(existsSync(file)).toBe(false);
  });

  it('启用后保存并可读回', () => {
    const p = new FileSessionPersistence(file);
    p.setEnabled(true);
    p.saveState(state);
    const loaded = new FileSessionPersistence(file).loadState();
    expect(loaded?.activeSessionId).toBe('s2');
    expect(loaded?.sessions).toHaveLength(2);
    expect(loaded?.sessions[1].requests[0].id).toBe('r1');
  });

  it('关闭持久化会清空已存状态', () => {
    const p = new FileSessionPersistence(file);
    p.setEnabled(true);
    p.saveState(state);
    p.setEnabled(false);
    expect(p.loadState()).toBeNull();
    p.setEnabled(true);
    expect(p.loadState()).toBeNull();
  });
});

/** 内存态假实现，便于验证 SessionManager 的存/取行为 */
class FakePersistence implements SessionPersistence {
  enabled: boolean;
  saved: PersistedState | null = null;
  constructor(private initial: PersistedState | null, enabled: boolean) {
    this.enabled = enabled;
  }
  isEnabled() {
    return this.enabled;
  }
  setEnabled(v: boolean) {
    this.enabled = v;
  }
  loadState() {
    return this.enabled ? this.initial : null;
  }
  saveState(s: PersistedState) {
    this.saved = s;
  }
}

describe('SessionManager 持久化集成', () => {
  it('启用且有历史状态时恢复会话与请求', () => {
    const mgr = new SessionManager({ persistence: new FakePersistence(state, true) });
    const snap = mgr.snapshot();
    expect(snap.sessions.map((s) => s.id)).toEqual(['s1', 's2']);
    expect(snap.activeSessionId).toBe('s2');
    expect(mgr.list({}, 's2')).toHaveLength(1);
    expect(mgr.getById('r1', 's2')?.url).toBe('https://a.com/x');
  });

  it('未启用时使用默认单会话', () => {
    const mgr = new SessionManager({ persistence: new FakePersistence(state, false) });
    expect(mgr.snapshot().sessions).toHaveLength(1);
  });

  it('开启开关会立即快照当前状态', () => {
    const fake = new FakePersistence(null, false);
    const mgr = new SessionManager({ persistence: fake });
    expect(mgr.setPersistEnabled(true)).toBe(true);
    expect(fake.saved).not.toBeNull();
    expect(fake.saved?.sessions).toHaveLength(1);
    expect(mgr.isPersistEnabled()).toBe(true);
  });

  it('setActiveUrl 记录当前会话浏览 URL 并写入快照', () => {
    const fake = new FakePersistence(null, true);
    const mgr = new SessionManager({ persistence: fake });
    mgr.setActiveUrl('about:blank'); // 非 http 忽略
    expect(mgr.activeLastUrl()).toBeUndefined();
    mgr.setActiveUrl('https://example.com/page');
    expect(mgr.activeLastUrl()).toBe('https://example.com/page');
    // 写盘为防抖异步，强制 flush 后校验快照
    mgr.setPersistEnabled(true);
    expect(fake.saved?.sessions[0].lastUrl).toBe('https://example.com/page');
  });

  it('恢复时带回 lastUrl', () => {
    const withUrl: PersistedState = {
      activeSessionId: 's1',
      sessions: [
        {
          id: 's1',
          name: '会话 1',
          createdAt: '2026-01-01T00:00:00Z',
          lastUrl: 'https://baidu.com/',
          requests: [],
        },
      ],
    };
    const mgr = new SessionManager({ persistence: new FakePersistence(withUrl, true) });
    expect(mgr.activeLastUrl()).toBe('https://baidu.com/');
  });
});
