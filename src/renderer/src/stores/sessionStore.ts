import { create } from 'zustand';
import type { CapturedRequest, SessionSummary, SessionsSnapshot } from '@shared/types';

interface State {
  sessions: SessionSummary[];
  activeSessionId: string | null;
  /** 每个会话独立的请求列表，按 sessionId 分桶 */
  requestsBySession: Record<string, CapturedRequest[]>;
  /** 当前选中查看详情的请求 id */
  selectedRequestId: string | null;

  applySnapshot: (snap: SessionsSnapshot) => void;
  setActiveSessionId: (id: string) => void;
  addRequest: (r: CapturedRequest) => void;
  setRequestsForSession: (sessionId: string, requests: CapturedRequest[]) => void;
  clearSession: (sessionId: string) => void;
  setSelectedRequest: (id: string | null) => void;
}

export const useSessionStore = create<State>((set) => ({
  sessions: [],
  activeSessionId: null,
  requestsBySession: {},
  selectedRequestId: null,

  applySnapshot: (snap) =>
    set((s) => {
      // 保留已有分桶，为新会话补空桶，移除已删除会话的桶
      const next: Record<string, CapturedRequest[]> = {};
      for (const sess of snap.sessions) {
        next[sess.id] = s.requestsBySession[sess.id] ?? [];
      }
      return {
        sessions: snap.sessions,
        activeSessionId: snap.activeSessionId,
        requestsBySession: next,
      };
    }),

  setActiveSessionId: (id) => set({ activeSessionId: id, selectedRequestId: null }),

  addRequest: (r) =>
    set((s) => {
      const bucket = s.requestsBySession[r.sessionId] ?? [];
      return {
        requestsBySession: { ...s.requestsBySession, [r.sessionId]: [...bucket, r] },
      };
    }),

  setRequestsForSession: (sessionId, requests) =>
    set((s) => ({
      requestsBySession: { ...s.requestsBySession, [sessionId]: requests },
    })),

  clearSession: (sessionId) =>
    set((s) => ({
      requestsBySession: { ...s.requestsBySession, [sessionId]: [] },
      selectedRequestId:
        s.activeSessionId === sessionId ? null : s.selectedRequestId,
    })),

  setSelectedRequest: (id) => set({ selectedRequestId: id }),
}));

// 稳定的空数组引用，避免选择器每次返回新数组导致 useSyncExternalStore 无限循环
const EMPTY_REQUESTS: CapturedRequest[] = [];

/** 当前激活会话的请求列表（供列表/计数使用） */
export function selectActiveRequests(s: State): CapturedRequest[] {
  if (!s.activeSessionId) return EMPTY_REQUESTS;
  return s.requestsBySession[s.activeSessionId] ?? EMPTY_REQUESTS;
}

/** 当前选中的请求对象（用于详情 Drawer） */
export function selectSelectedRequest(s: State): CapturedRequest | null {
  if (!s.selectedRequestId) return null;
  const list = s.activeSessionId ? s.requestsBySession[s.activeSessionId] : undefined;
  return list?.find((r) => r.id === s.selectedRequestId) ?? null;
}
