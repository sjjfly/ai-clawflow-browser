import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { SessionStore, type ListFilter } from './session-store';
import { WS_EVENTS, DEFAULT_SESSION_ID } from '@shared/constants';
import type { SessionPersistence, PersistedState } from './session-persistence';
import type {
  CapturedRequest,
  SessionMeta,
  SessionSummary,
  SessionsSnapshot,
} from '@shared/types';

interface SessionRecord {
  id: string;
  name: string;
  store: SessionStore;
  createdAt: string;
  targetUrl?: string;
  /** 该会话最后浏览的页面 URL */
  lastUrl?: string;
}

export interface CreateSessionInput {
  name?: string;
  url?: string;
}

export interface SessionManagerOptions {
  persistence?: SessionPersistence;
}

/**
 * 管理多个独立会话（每个会话一份 SessionStore），维护当前激活会话。
 * 抓包写入当前激活会话；会话结构变化时广播 SESSIONS_CHANGED 快照，
 * 单条请求 / 清空则透传底层 store 的 REQUEST_CAPTURED / SESSION_CLEARED（附带 sessionId）。
 */
export class SessionManager extends EventEmitter {
  private records = new Map<string, SessionRecord>();
  private order: string[] = [];
  private activeId!: string;
  private seq = 1;
  private readonly persistence?: SessionPersistence;
  private persistEnabled = false;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(opts: SessionManagerOptions = {}) {
    super();
    this.persistence = opts.persistence;
    this.persistEnabled = this.persistence?.isEnabled() ?? false;

    const restored = this.persistence?.loadState();
    if (restored && restored.sessions.length > 0) {
      this.hydrateFrom(restored);
    } else {
      // 首个会话固定用 DEFAULT_SESSION_ID，兼容既有单会话语义
      this.createRecord({ name: '会话 1' }, DEFAULT_SESSION_ID);
      this.activeId = DEFAULT_SESSION_ID;
    }
  }

  // ---- 会话生命周期 ----

  listSummaries(): SessionSummary[] {
    return this.order.map((id) => this.toSummary(this.records.get(id)!));
  }

  snapshot(): SessionsSnapshot {
    return { sessions: this.listSummaries(), activeSessionId: this.activeId };
  }

  activeSessionId(): string {
    return this.activeId;
  }

  activeSummary(): SessionSummary {
    return this.toSummary(this.records.get(this.activeId)!);
  }

  activeMeta(): SessionMeta {
    return this.records.get(this.activeId)!.store.meta();
  }

  createSession(input: CreateSessionInput = {}): SessionSummary {
    const rec = this.createRecord(input);
    this.activeId = rec.id;
    this.emitChanged();
    return this.toSummary(rec);
  }

  activateSession(id: string): SessionSummary | null {
    if (!this.records.has(id) || id === this.activeId) {
      return this.records.has(id) ? this.toSummary(this.records.get(id)!) : null;
    }
    this.activeId = id;
    this.emitChanged();
    return this.toSummary(this.records.get(id)!);
  }

  renameSession(id: string, name: string): SessionSummary | null {
    const rec = this.records.get(id);
    if (!rec) return null;
    rec.name = name.trim() || rec.name;
    this.emitChanged();
    return this.toSummary(rec);
  }

  deleteSession(id: string): { deleted: boolean } {
    const rec = this.records.get(id);
    if (!rec) return { deleted: false };
    this.detachRecord(rec);
    this.records.delete(id);
    this.order = this.order.filter((x) => x !== id);

    // 始终保证至少有一个会话；删掉激活会话时切到相邻会话
    if (this.records.size === 0) {
      const fresh = this.createRecord({ name: `会话 ${this.seq}` });
      this.activeId = fresh.id;
    } else if (this.activeId === id) {
      this.activeId = this.order[this.order.length - 1];
    }
    this.emitChanged();
    return { deleted: true };
  }

  // ---- 请求存储 ----

  /** 抓包入口：写入当前激活会话，并强制把 sessionId 归属到激活会话 */
  addToActive(input: Omit<CapturedRequest, 'id'>): CapturedRequest {
    const rec = this.records.get(this.activeId)!;
    return rec.store.add({ ...input, sessionId: this.activeId });
  }

  /** 抓包入口（每会话独立视图）：写入指定会话；会话不存在时回退到激活会话 */
  addToSession(sessionId: string, input: Omit<CapturedRequest, 'id'>): CapturedRequest {
    const rec = this.records.get(sessionId) ?? this.records.get(this.activeId)!;
    return rec.store.add({ ...input, sessionId: rec.id });
  }

  /** 记录指定会话正在浏览的页面 URL（用于持久化恢复时自动重开） */
  setSessionUrl(sessionId: string, url: string): void {
    if (!/^https?:\/\//i.test(url)) return;
    const rec = this.records.get(sessionId);
    if (!rec || rec.lastUrl === url) return;
    rec.lastUrl = url;
    this.scheduleSave();
  }

  /** 记录当前激活会话正在浏览的页面 URL */
  setActiveUrl(url: string): void {
    this.setSessionUrl(this.activeId, url);
  }

  /** 当前激活会话最后浏览的 URL */
  activeLastUrl(): string | undefined {
    return this.records.get(this.activeId)?.lastUrl;
  }

  list(filter: ListFilter = {}, sessionId?: string): CapturedRequest[] {
    const rec = this.records.get(sessionId ?? this.activeId);
    return rec ? rec.store.list(filter) : [];
  }

  getById(reqId: string, sessionId?: string): CapturedRequest | undefined {
    if (sessionId) return this.records.get(sessionId)?.store.getById(reqId);
    for (const rec of this.records.values()) {
      const found = rec.store.getById(reqId);
      if (found) return found;
    }
    return undefined;
  }

  /** 清空指定（默认激活）会话的请求，返回被删数量 */
  clear(sessionId?: string): number {
    const rec = this.records.get(sessionId ?? this.activeId);
    if (!rec) return 0;
    const before = rec.store.list().length;
    rec.store.clear();
    return before;
  }

  destroy(): void {
    this.flushSave();
    for (const rec of this.records.values()) this.detachRecord(rec);
    this.records.clear();
    this.order = [];
    this.removeAllListeners();
  }

  // ---- 内部 ----

  private createRecord(
    input: CreateSessionInput,
    forcedId?: string,
    createdAt?: string,
  ): SessionRecord {
    const id = forcedId ?? randomUUID();
    const index = this.seq++;
    const store = new SessionStore({ sessionId: id });
    const rec: SessionRecord = {
      id,
      name: input.name?.trim() || `会话 ${index}`,
      store,
      createdAt: createdAt ?? new Date().toISOString(),
      targetUrl: input.url,
    };
    // 透传底层 store 事件（附带 sessionId），并触发持久化
    rec.store.on(WS_EVENTS.REQUEST_CAPTURED, (r: CapturedRequest) => {
      this.emit(WS_EVENTS.REQUEST_CAPTURED, r);
      this.scheduleSave();
    });
    rec.store.on(WS_EVENTS.SESSION_CLEARED, () => {
      this.emit(WS_EVENTS.SESSION_CLEARED, { sessionId: id });
      this.scheduleSave();
    });
    this.records.set(id, rec);
    this.order.push(id);
    return rec;
  }

  private hydrateFrom(state: PersistedState): void {
    for (const s of state.sessions) {
      const rec = this.createRecord({ name: s.name, url: s.targetUrl }, s.id, s.createdAt);
      rec.lastUrl = s.lastUrl;
      rec.store.hydrate(s.requests ?? []);
    }
    this.activeId = this.records.has(state.activeSessionId)
      ? state.activeSessionId
      : this.order[0];
  }

  // ---- 持久化 ----

  isPersistEnabled(): boolean {
    return this.persistEnabled;
  }

  /** 运行时切换持久化开关；开启时立即快照当前状态 */
  setPersistEnabled(enabled: boolean): boolean {
    if (!this.persistence) return false;
    this.persistence.setEnabled(enabled);
    this.persistEnabled = enabled;
    if (enabled) this.flushSave();
    return enabled;
  }

  private serialize(): PersistedState {
    return {
      activeSessionId: this.activeId,
      sessions: this.order.map((id) => {
        const rec = this.records.get(id)!;
        return {
          id: rec.id,
          name: rec.name,
          createdAt: rec.createdAt,
          targetUrl: rec.targetUrl,
          lastUrl: rec.lastUrl,
          requests: rec.store.list(),
        };
      }),
    };
  }

  private scheduleSave(): void {
    if (!this.persistEnabled || !this.persistence) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.persistence?.saveState(this.serialize());
    }, 400);
  }

  private flushSave(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (this.persistEnabled && this.persistence) {
      this.persistence.saveState(this.serialize());
    }
  }

  private detachRecord(rec: SessionRecord): void {
    rec.store.removeAllListeners();
    rec.store.clear();
  }

  private emitChanged(): void {
    this.emit(WS_EVENTS.SESSIONS_CHANGED, this.snapshot());
    this.scheduleSave();
  }

  private toSummary(rec: SessionRecord): SessionSummary {
    const requests = rec.store.list();
    const host =
      requests.length > 0
        ? requests[requests.length - 1].host
        : rec.targetUrl
          ? safeHost(rec.targetUrl)
          : undefined;
    return {
      id: rec.id,
      name: rec.name,
      startedAt: rec.createdAt,
      requestCount: requests.length,
      isActive: rec.id === this.activeId,
      host: host || undefined,
      targetUrl: rec.targetUrl,
      lastUrl: rec.lastUrl,
    };
  }
}

function safeHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}
