import type { WebContents } from 'electron';
import type { CapturedRequest } from '@shared/types';

/** 抓包写入目标：SessionStore 或 SessionManager 适配器均可满足 */
export interface RequestSink {
  add(input: Omit<CapturedRequest, 'id'>): CapturedRequest;
}

interface PendingRequest {
  requestId: string;
  method: string;
  url: string;
  requestHeaders: Record<string, string>;
  requestBody?: string;
  startedAt: number;
  statusCode?: number;
  responseHeaders?: Record<string, string>;
  mimeType?: string;
  responseSize?: number;
  fromCache?: boolean;
}

const SKIP_PROTOCOLS = ['data:', 'chrome:', 'chrome-extension:', 'devtools:', 'about:'];

function shouldSkip(url: string): boolean {
  if (!url) return true;
  return SKIP_PROTOCOLS.some((p) => url.startsWith(p));
}

function safeStringifyBody(post: any): string | undefined {
  if (!post) return undefined;
  try {
    if (post.postData) return String(post.postData);
    if (Array.isArray(post.postDataEntries)) {
      return post.postDataEntries.map((e: any) => Buffer.from(e.bytes ?? '', 'base64').toString('utf-8')).join('');
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export interface CdpCaptureCtx {
  tabId: number;
  sessionId: string;
  tabTitle?: string;
}

export class CdpCapture {
  private pending = new Map<string, PendingRequest>();
  private attached = false;
  private listener?: (_: unknown, method: string, params: any) => void;

  constructor(
    private readonly wc: WebContents,
    private readonly store: RequestSink,
    private ctx: CdpCaptureCtx,
  ) {}

  isAttached(): boolean {
    return this.attached;
  }

  updateCtx(patch: Partial<CdpCaptureCtx>): void {
    this.ctx = { ...this.ctx, ...patch };
  }

  async attach(): Promise<void> {
    if (this.attached) return;
    this.wc.debugger.attach('1.3');
    this.attached = true;
    await this.wc.debugger.sendCommand('Network.enable', {
      maxResourceBufferSize: 50 * 1024 * 1024,
      maxTotalBufferSize: 200 * 1024 * 1024,
    });
    this.listener = (_e, method, params) => {
      this.handleEvent(method, params).catch(() => undefined);
    };
    this.wc.debugger.on('message', this.listener);
  }

  async detach(): Promise<void> {
    if (!this.attached) return;
    try {
      this.wc.debugger.removeAllListeners('message');
      this.wc.debugger.detach();
    } catch {
      // ignore
    }
    this.attached = false;
    this.pending.clear();
  }

  private async handleEvent(method: string, params: any): Promise<void> {
    switch (method) {
      case 'Network.requestWillBeSent': {
        const url: string = params.request?.url ?? '';
        if (shouldSkip(url)) return;
        this.pending.set(params.requestId, {
          requestId: params.requestId,
          method: params.request?.method ?? 'GET',
          url,
          requestHeaders: params.request?.headers ?? {},
          requestBody: safeStringifyBody(params.request),
          startedAt: Date.now(),
        });
        return;
      }
      case 'Network.responseReceived': {
        const p = this.pending.get(params.requestId);
        if (!p) return;
        p.statusCode = params.response?.status;
        p.responseHeaders = params.response?.headers ?? {};
        p.mimeType = params.response?.mimeType;
        p.responseSize = params.response?.encodedDataLength;
        p.fromCache = !!params.response?.fromDiskCache;
        return;
      }
      case 'Network.loadingFinished': {
        const p = this.pending.get(params.requestId);
        if (!p) return;
        let body: string | undefined;
        try {
          const encodedLen = params.encodedDataLength ?? p.responseSize ?? 0;
          if (encodedLen > 2 * 1024 * 1024) {
            body = `[BINARY ${encodedLen} bytes truncated]`;
          } else {
            const result = (await this.wc.debugger.sendCommand('Network.getResponseBody', {
              requestId: params.requestId,
            })) as { body?: string; base64Encoded?: boolean };
            body = result?.base64Encoded ? `base64:${result.body}` : result?.body;
            if (body && body.length > 1024 * 1024) {
              body = `${body.slice(0, 1024 * 1024)}\n...[truncated]`;
            }
          }
        } catch {
          body = undefined;
        }
        const elapsed = Date.now() - p.startedAt;

        const payload: Omit<CapturedRequest, 'id'> = {
          sessionId: this.ctx.sessionId,
          tabId: this.ctx.tabId,
          tabTitle: this.ctx.tabTitle,
          source: 'cdp',
          method: p.method,
          url: p.url,
          host: '',
          path: '',
          requestHeaders: p.requestHeaders,
          requestBody: p.requestBody,
          statusCode: p.statusCode,
          mimeType: p.mimeType,
          responseHeaders: p.responseHeaders,
          responseBody: body,
          responseSize: p.responseSize,
          elapsedMs: elapsed,
          requestIdExternal: p.requestId,
          startedAt: new Date(p.startedAt).toISOString(),
          extra: { fromCache: p.fromCache },
        };
        this.store.add(payload);
        this.pending.delete(params.requestId);
        return;
      }
      case 'Network.loadingFailed': {
        this.pending.delete(params.requestId);
        return;
      }
      default:
        return;
    }
  }
}
