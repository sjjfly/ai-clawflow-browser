import { describe, it, expect, vi } from 'vitest';

vi.mock('electron', () => ({
  WebContentsView: vi.fn().mockImplementation(() => ({
    webContents: {
      id: 42,
      debugger: { on: vi.fn(), removeAllListeners: vi.fn(), attach: vi.fn(), detach: vi.fn(), sendCommand: vi.fn() },
      loadURL: vi.fn().mockResolvedValue(undefined),
      openDevTools: vi.fn(),
      setWindowOpenHandler: vi.fn(),
      on: vi.fn(),
      getURL: () => 'https://example.com/',
      session: { on: vi.fn(), clearStorageData: vi.fn() },
      navigationHistory: { canGoBack: () => false, canGoForward: () => false },
      close: vi.fn(),
      reload: vi.fn(),
    },
    setBounds: vi.fn(),
    setVisible: vi.fn(),
  })),
  shell: { openExternal: vi.fn() },
}));

import { BrowserManager } from '@main/browser/browser-manager';
import { SessionManager } from '@main/services/session-manager';

const fakeWin: any = {
  contentView: { addChildView: vi.fn(), removeChildView: vi.fn() },
  webContents: { send: vi.fn() },
  isDestroyed: () => false,
};

describe('BrowserManager（每会话独立视图）', () => {
  it('构造时按会话快照创建视图：默认单会话 → 1 个视图且为激活', () => {
    const mgr = new BrowserManager(fakeWin, new SessionManager());
    const list = mgr.list();
    expect(list).toHaveLength(1);
    expect(list.filter((t) => t.isActive)).toHaveLength(1);
  });

  it('新建会话 → 视图随之 +1（由 SESSIONS_CHANGED 驱动 reconcile）', () => {
    const sm = new SessionManager();
    const mgr = new BrowserManager(fakeWin, sm);
    expect(mgr.list()).toHaveLength(1);
    sm.createSession({ name: 'S2' });
    expect(mgr.list()).toHaveLength(2);
    // 新建会话即激活，应恰有一个激活视图
    expect(mgr.list().filter((t) => t.isActive)).toHaveLength(1);
  });

  it('删除会话 → 视图随之移除', () => {
    const sm = new SessionManager();
    const mgr = new BrowserManager(fakeWin, sm);
    const s2 = sm.createSession({ name: 'S2' });
    expect(mgr.list()).toHaveLength(2);
    sm.deleteSession(s2.id);
    expect(mgr.list()).toHaveLength(1);
  });

  it('导航/刷新/抓包作用于激活视图并返回成功', async () => {
    const mgr = new BrowserManager(fakeWin, new SessionManager());
    expect(mgr.navigate('https://example.com/')).toBe(true);
    expect(mgr.reload()).toBe(true);
    expect(await mgr.startCapture()).toBe(true);
    expect(await mgr.stopCapture()).toBe(true);
    // 无历史时前进/后退返回 false
    expect(mgr.goBack()).toBe(false);
    expect(mgr.goForward()).toBe(false);
  });

  it('destroyAll 后视图清空', () => {
    const mgr = new BrowserManager(fakeWin, new SessionManager());
    mgr.destroyAll();
    expect(mgr.list()).toEqual([]);
  });
});
