import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SessionStore } from '@main/services/session-store';
import type { CapturedRequest } from '@shared/types';

const sampleReq = (over: Partial<CapturedRequest> = {}): Omit<CapturedRequest, 'id'> => ({
  sessionId: 'default',
  tabId: 1,
  source: 'cdp',
  method: 'GET',
  url: 'https://x.com/api',
  host: 'x.com',
  path: '/api',
  requestHeaders: { 'x-test': '1' },
  startedAt: new Date().toISOString(),
  ...over,
});

describe('SessionStore', () => {
  let store: SessionStore;

  beforeEach(() => {
    store = new SessionStore({ sessionId: 'default' });
  });

  it('新实例的 meta.requestCount = 0，list 空', () => {
    expect(store.meta().requestCount).toBe(0);
    expect(store.list()).toEqual([]);
  });

  it('add() 返回带 uuid 的 request，list 长度 +1', () => {
    const r = store.add(sampleReq());
    expect(r.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(store.list()).toHaveLength(1);
    expect(store.meta().requestCount).toBe(1);
  });

  it('getById() 能取回详情', () => {
    const r = store.add(sampleReq({ url: 'https://y.com/', host: 'y.com', path: '/' }));
    const got = store.getById(r.id);
    expect(got?.host).toBe('y.com');
  });

  it('list() 支持按 tabId 过滤', () => {
    store.add(sampleReq({ tabId: 1 }));
    store.add(sampleReq({ tabId: 2 }));
    expect(store.list({ tabId: 2 })).toHaveLength(1);
    expect(store.list({ tabId: 2 })[0].tabId).toBe(2);
  });

  it('list() 支持 urlContains 过滤 + limit/offset', () => {
    store.add(sampleReq({ url: 'https://x.com/a' }));
    store.add(sampleReq({ url: 'https://x.com/b' }));
    store.add(sampleReq({ url: 'https://x.com/c' }));
    expect(store.list({ urlContains: '/b' })).toHaveLength(1);
    expect(store.list({ limit: 2, offset: 1 })).toHaveLength(2);
  });

  it('clear() 清空所有请求，requestCount 归零', () => {
    store.add(sampleReq());
    store.add(sampleReq());
    store.clear();
    expect(store.list()).toEqual([]);
    expect(store.meta().requestCount).toBe(0);
  });

  it('on("request.captured") 收到新增事件', () => {
    const listener = vi.fn();
    store.on('request.captured', listener);
    const r = store.add(sampleReq());
    expect(listener).toHaveBeenCalledWith(r);
  });

  it('on("session.cleared") 收到 clear 事件', () => {
    const listener = vi.fn();
    store.on('session.cleared', listener);
    store.clear();
    expect(listener).toHaveBeenCalledOnce();
  });

  it('add() 自动解析 host 和 path（若未传）', () => {
    const r = store.add({ ...sampleReq({ url: 'https://foo.bar/x/y?z=1' }), host: '', path: '' });
    expect(r.host).toBe('foo.bar');
    expect(r.path).toBe('/x/y');
  });
});
