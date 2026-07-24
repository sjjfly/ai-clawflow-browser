import { create } from 'zustand';

export interface ChatMessageUI {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  /** assistant 消息为错误提示时置真 */
  error?: boolean;
}

interface ChatState {
  /** 每个会话独立的对话记录，按 sessionId 分桶 */
  messagesBySession: Record<string, ChatMessageUI[]>;
  /** 每个会话是否正在等待 LLM 回复 */
  loadingBySession: Record<string, boolean>;

  append: (sessionId: string, msg: ChatMessageUI) => void;
  setLoading: (sessionId: string, loading: boolean) => void;
  clear: (sessionId: string) => void;
}

export const useChatStore = create<ChatState>((set) => ({
  messagesBySession: {},
  loadingBySession: {},

  append: (sessionId, msg) =>
    set((s) => ({
      messagesBySession: {
        ...s.messagesBySession,
        [sessionId]: [...(s.messagesBySession[sessionId] ?? []), msg],
      },
    })),

  setLoading: (sessionId, loading) =>
    set((s) => ({
      loadingBySession: { ...s.loadingBySession, [sessionId]: loading },
    })),

  clear: (sessionId) =>
    set((s) => ({
      messagesBySession: { ...s.messagesBySession, [sessionId]: [] },
    })),
}));

// 稳定空引用，避免选择器每次返回新数组导致 useSyncExternalStore 无限循环
const EMPTY_MESSAGES: ChatMessageUI[] = [];

export function selectChatMessages(sessionId: string | null) {
  return (s: ChatState): ChatMessageUI[] =>
    sessionId ? s.messagesBySession[sessionId] ?? EMPTY_MESSAGES : EMPTY_MESSAGES;
}

export function selectChatLoading(sessionId: string | null) {
  return (s: ChatState): boolean => (sessionId ? Boolean(s.loadingBySession[sessionId]) : false);
}
