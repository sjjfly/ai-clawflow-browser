import type {
  CapturedRequest,
  SessionMeta,
  SessionSummary,
  SessionsSnapshot,
} from '@shared/types';

const base = () => window.clawflowBrowser.apiBaseUrl;

const json = (r: Response) => r.json();

export const api = {
  async health(): Promise<{ status: string; version: string }> {
    return fetch(`${base()}/health`).then(json);
  },
  async session(): Promise<SessionMeta> {
    return fetch(`${base()}/session`).then(json);
  },
  /** 清空指定（默认激活）会话的抓包请求 */
  async clearSession(sessionId?: string): Promise<{ deleted: number }> {
    const q = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
    return fetch(`${base()}/session/requests${q}`, { method: 'DELETE' }).then(json);
  },
  async listRequests(
    params: Record<string, string | number> = {},
  ): Promise<{ total: number; items: CapturedRequest[] }> {
    const q = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
    return fetch(`${base()}/requests?${q}`).then(json);
  },
  async getRequest(id: string): Promise<CapturedRequest> {
    return fetch(`${base()}/requests/${id}`).then(json);
  },

  // ---- 多会话 ----
  async listSessions(): Promise<SessionsSnapshot> {
    return fetch(`${base()}/sessions`).then(json);
  },
  async createSession(
    body: { name?: string; url?: string } = {},
  ): Promise<{ session: SessionSummary; snapshot: SessionsSnapshot }> {
    return fetch(`${base()}/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }).then(json);
  },
  async activateSession(
    id: string,
  ): Promise<{ session: SessionSummary; snapshot: SessionsSnapshot }> {
    return fetch(`${base()}/sessions/${id}/activate`, { method: 'POST' }).then(json);
  },
  async renameSession(
    id: string,
    name: string,
  ): Promise<{ session: SessionSummary; snapshot: SessionsSnapshot }> {
    return fetch(`${base()}/sessions/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name }),
    }).then(json);
  },
  async deleteSession(id: string): Promise<{ deleted: boolean; snapshot: SessionsSnapshot }> {
    return fetch(`${base()}/sessions/${id}`, { method: 'DELETE' }).then(json);
  },
};
