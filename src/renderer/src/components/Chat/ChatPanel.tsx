import { useEffect, useRef, useState } from 'react';
import type { ChatTurn } from '@shared/types';
import { useSessionStore, selectActiveRequests } from '../../stores/sessionStore';
import {
  useChatStore,
  selectChatMessages,
  selectChatLoading,
  type ChatMessageUI,
} from '../../stores/chatStore';

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function ChatPanel() {
  const activeSessionId = useSessionStore((s) => s.activeSessionId);
  const selectedRequestId = useSessionStore((s) => s.selectedRequestId);
  const requests = useSessionStore(selectActiveRequests);

  const messages = useChatStore(selectChatMessages(activeSessionId));
  const loading = useChatStore(selectChatLoading(activeSessionId));
  const append = useChatStore((s) => s.append);
  const setLoading = useChatStore((s) => s.setLoading);
  const clear = useChatStore((s) => s.clear);

  const [input, setInput] = useState('');
  const [attachSelected, setAttachSelected] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  const send = async () => {
    const text = input.trim();
    if (!text || !activeSessionId || loading) return;

    const history: ChatTurn[] = messages
      .filter((m) => !m.error)
      .map((m) => ({ role: m.role, content: m.content }));
    history.push({ role: 'user', content: text });

    append(activeSessionId, { id: newId(), role: 'user', content: text });
    setInput('');
    setLoading(activeSessionId, true);

    const detailIds = attachSelected && selectedRequestId ? [selectedRequestId] : undefined;
    try {
      const res = await window.clawflowBrowser.ipc.aiChat({
        sessionId: activeSessionId,
        messages: history,
        detailIds,
      });
      append(activeSessionId, {
        id: newId(),
        role: 'assistant',
        content: res.ok ? res.content ?? '(空回复)' : res.error ?? '请求失败',
        error: !res.ok,
      });
    } catch (e) {
      append(activeSessionId, {
        id: newId(),
        role: 'assistant',
        content: e instanceof Error ? e.message : String(e),
        error: true,
      });
    } finally {
      setLoading(activeSessionId, false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter 发送，Shift+Enter 换行
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-200 dark:border-slate-800">
        <span className="text-[11px] text-slate-400 dark:text-slate-500">
          基于当前会话 {requests.length} 条请求
        </span>
        <button
          onClick={() => activeSessionId && clear(activeSessionId)}
          className="text-[11px] px-2 py-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          title="清空对话"
        >
          清空对话
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-auto p-3 space-y-3">
        {messages.length === 0 && !loading && (
          <div className="text-xs text-slate-400 dark:text-slate-500 leading-relaxed">
            基于当前会话的全部抓包请求提问，例如：
            <ul className="mt-2 space-y-1 list-disc list-inside">
              <li>这些接口里哪个负责登录/鉴权？</li>
              <li>找出携带签名或加密参数的请求并分析</li>
              <li>#3 的 sign 字段可能怎么生成？</li>
              <li>梳理这批请求的调用顺序与依赖</li>
            </ul>
          </div>
        )}
        {messages.map((m) => (
          <ChatBubble key={m.id} msg={m} />
        ))}
        {loading && (
          <div className="text-xs text-slate-400 dark:text-slate-500 animate-pulse">AI 正在分析…</div>
        )}
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800 p-2 space-y-2">
        <label className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 select-none">
          <input
            type="checkbox"
            checked={attachSelected}
            onChange={(e) => setAttachSelected(e.target.checked)}
          />
          附带列表中选中请求的完整明细
          {selectedRequestId ? (
            <span className="text-emerald-600 dark:text-emerald-400">（已选中 1 条）</span>
          ) : (
            <span className="text-slate-400">（未选中）</span>
          )}
        </label>
        <div className="flex items-end gap-2">
          <textarea
            className="flex-1 resize-none h-16 px-2.5 py-1.5 text-sm rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            placeholder="向 AI 提问（Enter 发送 / Shift+Enter 换行）"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <button
            onClick={() => void send()}
            disabled={loading || !input.trim()}
            className="h-9 px-4 rounded-md text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50"
          >
            发送
          </button>
        </div>
      </div>
    </div>
  );
}

function ChatBubble({ msg }: { msg: ChatMessageUI }) {
  if (msg.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-lg rounded-br-sm bg-blue-600 text-white text-sm px-3 py-2 whitespace-pre-wrap break-words">
          {msg.content}
        </div>
      </div>
    );
  }
  return (
    <div className="flex justify-start">
      <div
        className={`max-w-[92%] rounded-lg rounded-bl-sm text-sm px-3 py-2 whitespace-pre-wrap break-words leading-relaxed ${
          msg.error
            ? 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300'
            : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
        }`}
      >
        {msg.content}
      </div>
    </div>
  );
}
