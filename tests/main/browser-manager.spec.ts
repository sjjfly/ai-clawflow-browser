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
      session: { on: vi.fn(), clearStorageData: vi.fn() },
      navigationHistory: { canGoBack: () => false, canGoForward: () => false },
      close: vi.fn(),
    },
    setBounds: vi.fn(),
    setVisible: vi.fn(),
  })),
  shell: { openExternal: vi.fn() },
}));

import { BrowserManager } from '@main/browser/browser-manager';
import { SessionStore } from '@main/services/session-store';

describe('BrowserManager (smoke)', () => {
  const fakeWin: any = {
    contentView: { addChildView: vi.fn(), removeChildView: vi.fn() },
    webContents: { send: vi.fn() },
    isDestroyed: () => false,
  };

  it('newTab 返回 TabInfo，list 长度 +1', () => {
    const store = new SessionStore();
    const mgr = new BrowserManager(fakeWin, store);
    const t = mgr.newTab('https://example.com/');
    expect(t.id).toBe(42);
    expect(t.url).toBe('https://example.com/');
    expect(mgr.list()).toHaveLength(1);
  });

  it('closeTab 删除后 list 为空', () => {
    const store = new SessionStore();
    const mgr = new BrowserManager(fakeWin, store);
    const t = mgr.newTab('https://example.com/');
    mgr.closeTab(t.id);
    expect(mgr.list()).toEqual([]);
  });

  it('setActive 存在的 tab 返回 true，不存在返回 false', () => {
    const store = new SessionStore();
    const mgr = new BrowserManager(fakeWin, store);
    const t = mgr.newTab('https://example.com/');
    expect(mgr.setActive(t.id)).toBe(true);
    expect(mgr.setActive(999)).toBe(false);
  });
});
