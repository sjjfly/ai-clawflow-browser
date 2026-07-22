import { describe, it, expect, beforeEach, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { CdpCapture } from '@main/browser/cdp-capture';
import { SessionStore } from '@main/services/session-store';

class FakeDebugger extends EventEmitter {
  attach = vi.fn();
  detach = vi.fn();
  sendCommand = vi.fn().mockResolvedValue({});
}

function fakeWc(dbg: FakeDebugger): any {
  return { debugger: dbg };
}

describe('CdpCapture', () => {
  let store: SessionStore;
  let dbg: FakeDebugger;
  let capture: CdpCapture;

  beforeEach(() => {
    store = new SessionStore();
    dbg = new FakeDebugger();
    capture = new CdpCapture(fakeWc(dbg), store, { tabId: 42, sessionId: 'default' });
  });

  it('attach() 调用 debugger.attach 并开启 Network', async () => {
    await capture.attach();
    expect(dbg.attach).toHaveBeenCalledWith('1.3');
    expect(dbg.sendCommand).toHaveBeenCalledWith('Network.enable', expect.any(Object));
  });

  it('完整 request lifecycle 后 sessionStore 增加一条', async () => {
    await capture.attach();
    dbg.emit('message', {}, 'Network.requestWillBeSent', {
      requestId: 'r1',
      request: { url: 'https://x.com/api', method: 'POST', headers: { 'x-test': '1' }, postData: 'hello' },
    });
    dbg.emit('message', {}, 'Network.responseReceived', {
      requestId: 'r1',
      response: { status: 200, headers: { 'content-type': 'application/json' }, mimeType: 'application/json', encodedDataLength: 123 },
    });
    dbg.sendCommand.mockResolvedValueOnce({ body: '{"ok":true}', base64Encoded: false });
    dbg.emit('message', {}, 'Network.loadingFinished', { requestId: 'r1' });

    await new Promise((r) => setTimeout(r, 20));

    const list = store.list();
    expect(list).toHaveLength(1);
    expect(list[0].method).toBe('POST');
    expect(list[0].url).toBe('https://x.com/api');
    expect(list[0].statusCode).toBe(200);
    expect(list[0].responseBody).toBe('{"ok":true}');
    expect(list[0].tabId).toBe(42);
    expect(list[0].sessionId).toBe('default');
    expect(list[0].requestIdExternal).toBe('r1');
  });

  it('data: chrome-extension: 等 URL 被跳过', async () => {
    await capture.attach();
    dbg.emit('message', {}, 'Network.requestWillBeSent', {
      requestId: 'r2',
      request: { url: 'data:text/html,hello', method: 'GET', headers: {} },
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(store.list()).toHaveLength(0);
  });

  it('detach() 调用 debugger.detach 并清空 pending', async () => {
    await capture.attach();
    await capture.detach();
    expect(dbg.detach).toHaveBeenCalled();
  });
});
