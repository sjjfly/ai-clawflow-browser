import { useEffect, useState } from 'react';
import type { SessionSummary } from '@shared/types';
import { useSessionStore } from '../../stores/sessionStore';
import { api } from '../../services/api';
import { LlmSettingsModal } from '../Settings/LlmSettingsModal';

interface Props {
  /** 激活会话是否正在抓包（由 App 依据当前 Tab 抓包状态传入） */
  activeCapturing: boolean;
  version: string;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export function SessionSidebar({ activeCapturing, version, theme, onToggleTheme }: Props) {
  const sessions = useSessionStore((s) => s.sessions);
  const activeSessionId = useSessionStore((s) => s.activeSessionId);
  const requestsBySession = useSessionStore((s) => s.requestsBySession);
  const applySnapshot = useSessionStore((s) => s.applySnapshot);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [persist, setPersist] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const canDelete = sessions.length > 1;

  useEffect(() => {
    window.clawflowBrowser.ipc.getPersist().then(setPersist).catch(() => {});
  }, []);

  const togglePersist = async () => {
    const next = !persist;
    setPersist(next);
    await window.clawflowBrowser.ipc.setPersist(next);
  };

  const createSession = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { snapshot } = await api.createSession({});
      applySnapshot(snapshot);
    } finally {
      setBusy(false);
    }
  };

  const activate = async (id: string) => {
    if (id === activeSessionId) return;
    const { snapshot } = await api.activateSession(id);
    applySnapshot(snapshot);
  };

  const remove = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!canDelete) return;
    const { snapshot } = await api.deleteSession(id);
    applySnapshot(snapshot);
  };

  const beginRename = (e: React.MouseEvent, s: SessionSummary) => {
    e.stopPropagation();
    setEditingId(s.id);
    setEditValue(s.name);
  };

  const commitRename = async (s: SessionSummary) => {
    const name = editValue.trim();
    setEditingId(null);
    if (name && name !== s.name) {
      const { snapshot } = await api.renameSession(s.id, name);
      applySnapshot(snapshot);
    }
  };

  return (
    <div className="w-[180px] shrink-0 flex flex-col bg-slate-100 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 select-none">
      <div className="px-3 py-2 flex items-center justify-between text-[11px] font-semibold tracking-widest text-slate-400 dark:text-slate-500">
        <span>SESSIONS</span>
        <span className="min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px]">
          {sessions.length}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-2 space-y-1">
        {sessions.map((s) => {
          const active = s.id === activeSessionId;
          const count = Math.max(requestsBySession[s.id]?.length ?? 0, s.requestCount);
          const capturing = active && activeCapturing;
          return (
            <div
              key={s.id}
              onClick={() => activate(s.id)}
              onDoubleClick={(e) => beginRename(e, s)}
              title="单击切换 · 双击重命名"
              className={`group relative px-2.5 py-2 rounded-md cursor-pointer border ${
                active
                  ? 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 shadow-sm'
                  : 'border-transparent hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-center justify-between">
                {editingId === s.id ? (
                  <input
                    autoFocus
                    value={editValue}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setEditValue(e.target.value)}
                    onBlur={() => commitRename(s)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename(s);
                      else if (e.key === 'Escape') setEditingId(null);
                    }}
                    className="w-full text-[13px] px-1 py-0.5 rounded bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 border border-blue-500 focus:outline-none"
                  />
                ) : (
                  <span className="text-[13px] text-slate-800 dark:text-slate-100 truncate pr-4">
                    {s.name}
                  </span>
                )}
                {canDelete && editingId !== s.id && (
                  <button
                    title="删除会话"
                    onClick={(e) => remove(e, s.id)}
                    className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 dark:text-slate-500 dark:hover:text-red-400 text-xs leading-none absolute right-2 top-2"
                  >
                    ✕
                  </button>
                )}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-500">
                <span
                  className={`inline-block w-1.5 h-1.5 rounded-full ${
                    capturing ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400 dark:bg-slate-600'
                  }`}
                />
                <span>{capturing ? '抓包中' : '已停止'}</span>
                <span>· {count} reqs</span>
              </div>
              {s.host && (
                <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-600 truncate">
                  {s.host}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="p-2">
        <button
          onClick={createSession}
          disabled={busy}
          className="w-full py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-[13px] font-medium"
        >
          + 新建会话
        </button>
      </div>

      <label className="px-3 py-1.5 flex items-center justify-between cursor-pointer text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
        <span title="开启后退出应用会保留会话与请求，下次启动自动恢复">保留会话</span>
        <span
          onClick={togglePersist}
          className={`relative inline-block w-8 h-4 rounded-full transition-colors ${
            persist ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
          }`}
        >
          <span
            className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${
              persist ? 'left-4' : 'left-0.5'
            }`}
          />
        </span>
      </label>

      <div className="px-3 py-2 flex items-center gap-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
        <button
          onClick={onToggleTheme}
          title="切换主题"
          className="flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200"
        >
          {theme === 'dark' ? '☀️ 亮色' : '🌙 暗色'}
        </button>
        <button
          onClick={() => setSettingsOpen(true)}
          title="LLM 设置"
          className="hover:text-slate-800 dark:hover:text-slate-200"
        >
          ⚙️ 设置
        </button>
        <span className="ml-auto">v{version}</span>
      </div>

      <LlmSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
