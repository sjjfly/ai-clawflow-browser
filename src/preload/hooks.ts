import { ipcRenderer, webFrame } from 'electron';
import { IPC } from '@shared/constants';

const tabIdArg = process.argv.find((a) => a.startsWith('--clawflow-tab-id='));
const tabId = tabIdArg ? tabIdArg.split('=')[1] : 'unknown';

const BRIDGE_KEY = '__clawflow_hook_bridge__';

window.addEventListener('message', (ev) => {
  if (!ev.data || ev.data[BRIDGE_KEY] !== true) return;
  const payload = ev.data.payload as Record<string, unknown>;
  ipcRenderer.send(IPC.TAB_HOOK_REPORT, { ...payload, tabId });
});

const PAGE_HOOK_SCRIPT = `(() => {
  if (window.__CLAWFLOW_HOOKED__) return;
  window.__CLAWFLOW_HOOKED__ = true;
  const BRIDGE_KEY = ${JSON.stringify(BRIDGE_KEY)};
  function emit(payload) {
    try {
      window.postMessage({ [BRIDGE_KEY]: true, payload: Object.assign({ ts: Date.now() }, payload) }, '*');
    } catch (e) { /* noop */ }
  }
  const _fetch = window.fetch;
  if (typeof _fetch === 'function') {
    window.fetch = function(input, init) {
      const start = Date.now();
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const method = (init && init.method) || (typeof input === 'object' && input.method) || 'GET';
      const reqBody = init && init.body ? String(init.body).slice(0, 65536) : undefined;
      return _fetch.apply(this, arguments).then((res) => {
        try { emit({ type: 'fetch', url, method, input: reqBody, meta: { status: res.status, elapsed_ms: Date.now() - start } }); } catch (_) {}
        return res;
      });
    };
  }
  const _open = XMLHttpRequest.prototype.open;
  const _send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function(method, url) {
    this.__cf_method = method; this.__cf_url = url; this.__cf_start = Date.now();
    return _open.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function(body) {
    const self = this;
    this.addEventListener('loadend', function() {
      try { emit({ type: 'xhr', url: self.__cf_url, method: self.__cf_method, input: body ? String(body).slice(0, 65536) : undefined, meta: { status: self.status, elapsed_ms: Date.now() - (self.__cf_start || Date.now()) } }); } catch (_) {}
    });
    return _send.apply(this, arguments);
  };
})();`;

void webFrame.executeJavaScript(PAGE_HOOK_SCRIPT).catch(() => undefined);
document.addEventListener('readystatechange', () => {
  if (document.readyState === 'complete') {
    void webFrame.executeJavaScript(PAGE_HOOK_SCRIPT).catch(() => undefined);
  }
});
