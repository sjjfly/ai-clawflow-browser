import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { CapturedRequest } from '@shared/types';

export interface PersistedSession {
  id: string;
  name: string;
  createdAt: string;
  targetUrl?: string;
  /** 该会话最后浏览的页面 URL，用于启动时自动重开 */
  lastUrl?: string;
  requests: CapturedRequest[];
}

export interface PersistedState {
  activeSessionId: string;
  sessions: PersistedSession[];
}

/** 持久化适配器：SessionManager 只依赖这个最小接口，便于测试替换 */
export interface SessionPersistence {
  isEnabled(): boolean;
  setEnabled(enabled: boolean): void;
  loadState(): PersistedState | null;
  saveState(state: PersistedState): void;
}

interface PersistedFile {
  enabled: boolean;
  state?: PersistedState;
}

/**
 * 基于单个 JSON 文件的会话持久化（存放于 userData）。
 * 关闭持久化时会清空已存状态，避免残留过期数据。
 */
export class FileSessionPersistence implements SessionPersistence {
  constructor(private readonly filePath: string) {}

  private read(): PersistedFile {
    try {
      const raw = readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as PersistedFile;
      return { enabled: Boolean(parsed.enabled), state: parsed.state };
    } catch {
      return { enabled: false };
    }
  }

  private write(data: PersistedFile): void {
    try {
      mkdirSync(dirname(this.filePath), { recursive: true });
      writeFileSync(this.filePath, JSON.stringify(data), 'utf-8');
    } catch {
      // 持久化失败不应影响主流程
    }
  }

  isEnabled(): boolean {
    return this.read().enabled;
  }

  setEnabled(enabled: boolean): void {
    const cur = this.read();
    this.write({ enabled, state: enabled ? cur.state : undefined });
  }

  loadState(): PersistedState | null {
    const cur = this.read();
    return cur.enabled && cur.state ? cur.state : null;
  }

  saveState(state: PersistedState): void {
    if (!this.read().enabled) return;
    this.write({ enabled: true, state });
  }
}
