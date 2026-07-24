import { describe, it, expect, expectTypeOf } from 'vitest';
import { IPC, APP_NAME, WS_EVENTS } from '@shared/constants';
import type { CapturedRequest, TabInfo, SessionMeta } from '@shared/types';

describe('shared/constants', () => {
  it('APP_NAME 定义', () => {
    expect(APP_NAME).toBe('ClawFlow Browser');
  });

  it('IPC channels 全部以 tab: / capture: / app: / ai: 开头', () => {
    Object.values(IPC).forEach((ch) => {
      expect(ch).toMatch(/^(tab|capture|app|ai):/);
    });
  });

  it('WS_EVENTS 包含 request.captured / session.cleared', () => {
    expect(WS_EVENTS.REQUEST_CAPTURED).toBe('request.captured');
    expect(WS_EVENTS.SESSION_CLEARED).toBe('session.cleared');
  });
});

describe('shared/types', () => {
  it('CapturedRequest 字段完整', () => {
    const r: CapturedRequest = {
      id: 'a',
      sessionId: 'default',
      tabId: 1,
      source: 'cdp',
      method: 'GET',
      url: 'https://x.com/',
      host: 'x.com',
      path: '/',
      requestHeaders: {},
      startedAt: '2026-07-22T00:00:00Z',
    };
    expectTypeOf(r).toHaveProperty('id');
    expectTypeOf(r).toHaveProperty('sessionId');
    expectTypeOf(r).toHaveProperty('tabId');
  });

  it('TabInfo 字段完整', () => {
    const t: TabInfo = {
      id: 1,
      title: '',
      url: '',
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
      isCapturing: false,
      isActive: false,
    };
    expectTypeOf(t).toHaveProperty('id');
  });

  it('SessionMeta 字段完整', () => {
    const s: SessionMeta = { id: 'default', startedAt: '2026-07-22T00:00:00Z', requestCount: 0 };
    expectTypeOf(s).toHaveProperty('id');
  });
});
