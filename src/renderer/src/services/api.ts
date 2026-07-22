import type { CapturedRequest, SessionMeta } from '@shared/types';

const base = () => window.clawflowBrowser.apiBaseUrl;

export const api = {
  async health(): Promise<{ status: string; version: string }> {
    return fetch(`${base()}/health`).then((r) => r.json());
  },
  async session(): Promise<SessionMeta> {
    return fetch(`${base()}/session`).then((r) => r.json());
  },
  async clearSession(): Promise<{ deleted: number }> {
    return fetch(`${base()}/session/requests`, { method: 'DELETE' }).then((r) => r.json());
  },
  async listRequests(
    params: Record<string, string | number> = {},
  ): Promise<{ total: number; items: CapturedRequest[] }> {
    const q = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
    return fetch(`${base()}/requests?${q}`).then((r) => r.json());
  },
  async getRequest(id: string): Promise<CapturedRequest> {
    return fetch(`${base()}/requests/${id}`).then((r) => r.json());
  },
};
