import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import type { CapturedRequest, SessionMeta } from '@shared/types';
import { WS_EVENTS, DEFAULT_SESSION_ID } from '@shared/constants';

export interface ListFilter {
  tabId?: number;
  source?: 'cdp' | 'hook';
  method?: string;
  host?: string;
  urlContains?: string;
  limit?: number;
  offset?: number;
}

export type SessionStoreEvent =
  | typeof WS_EVENTS.REQUEST_CAPTURED
  | typeof WS_EVENTS.REQUEST_UPDATED
  | typeof WS_EVENTS.SESSION_CLEARED;

export interface SessionStoreOptions {
  sessionId?: string;
}

export class SessionStore extends EventEmitter {
  private requests: CapturedRequest[] = [];
  private readonly sessionId: string;
  private readonly startedAt: string;

  constructor(opts: SessionStoreOptions = {}) {
    super();
    this.sessionId = opts.sessionId ?? DEFAULT_SESSION_ID;
    this.startedAt = new Date().toISOString();
  }

  meta(): SessionMeta {
    return {
      id: this.sessionId,
      startedAt: this.startedAt,
      requestCount: this.requests.length,
    };
  }

  add(input: Omit<CapturedRequest, 'id'>): CapturedRequest {
    const { host, path } = this.parseUrl(input.url, input.host, input.path);
    const req: CapturedRequest = {
      ...input,
      id: randomUUID(),
      host,
      path,
    };
    this.requests.push(req);
    this.emit(WS_EVENTS.REQUEST_CAPTURED, req);
    return req;
  }

  getById(id: string): CapturedRequest | undefined {
    return this.requests.find((r) => r.id === id);
  }

  /** 批量载入历史请求（保留原始 id，不触发事件），用于持久化恢复 */
  hydrate(requests: CapturedRequest[]): void {
    this.requests = requests.slice();
  }

  list(filter: ListFilter = {}): CapturedRequest[] {
    let out = this.requests;
    if (filter.tabId !== undefined) out = out.filter((r) => r.tabId === filter.tabId);
    if (filter.source) out = out.filter((r) => r.source === filter.source);
    if (filter.method) out = out.filter((r) => r.method.toUpperCase() === filter.method!.toUpperCase());
    if (filter.host) out = out.filter((r) => r.host === filter.host);
    if (filter.urlContains) {
      const q = filter.urlContains.toLowerCase();
      out = out.filter((r) => r.url.toLowerCase().includes(q));
    }
    const offset = filter.offset ?? 0;
    const limit = filter.limit ?? out.length;
    return out.slice(offset, offset + limit);
  }

  clear(): void {
    this.requests = [];
    this.emit(WS_EVENTS.SESSION_CLEARED);
  }

  private parseUrl(url: string, host?: string, path?: string): { host: string; path: string } {
    if (host && path) return { host, path };
    try {
      const u = new URL(url);
      return { host: u.host, path: u.pathname };
    } catch {
      return { host: host ?? '', path: path ?? '' };
    }
  }
}
