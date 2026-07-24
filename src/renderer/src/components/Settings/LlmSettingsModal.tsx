import { useEffect, useState } from 'react';
import type { LlmConfig } from '@shared/types';

interface Props {
  open: boolean;
  onClose: () => void;
}

const EMPTY: LlmConfig = { baseUrl: '', apiKey: '', model: '' };

export function LlmSettingsModal({ open, onClose }: Props) {
  const [cfg, setCfg] = useState<LlmConfig>(EMPTY);
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTestMsg(null);
    setSaved(false);
    window.clawflowBrowser.ipc.aiGetConfig().then(setCfg).catch(() => {});
  }, [open]);

  if (!open) return null;

  const update = (patch: Partial<LlmConfig>) => {
    setCfg((c) => ({ ...c, ...patch }));
    setSaved(false);
  };

  const save = async () => {
    const next = await window.clawflowBrowser.ipc.aiSetConfig(cfg);
    setCfg(next);
    setSaved(true);
  };

  const test = async () => {
    setTesting(true);
    setTestMsg(null);
    try {
      const res = await window.clawflowBrowser.ipc.aiTestConfig(cfg);
      setTestMsg(
        res.ok
          ? { ok: true, text: `连接成功：${res.content ?? ''}`.trim() }
          : { ok: false, text: res.error ?? '连接失败' },
      );
    } finally {
      setTesting(false);
    }
  };

  const field =
    'w-full px-2.5 py-1.5 text-sm rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500';
  const labelCls = 'block text-xs text-slate-500 dark:text-slate-400 mb-1';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="w-[460px] rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">LLM 设置</h2>
          <button
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center rounded text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            ✕
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div>
            <label className={labelCls}>Base URL（OpenAI 兼容，通常以 /v1 结尾）</label>
            <input
              className={field}
              value={cfg.baseUrl}
              onChange={(e) => update({ baseUrl: e.target.value })}
              placeholder="https://api.openai.com/v1"
            />
          </div>
          <div>
            <label className={labelCls}>API Key</label>
            <input
              className={field}
              type="password"
              value={cfg.apiKey}
              onChange={(e) => update({ apiKey: e.target.value })}
              placeholder="sk-..."
            />
          </div>
          <div>
            <label className={labelCls}>Model</label>
            <input
              className={field}
              value={cfg.model}
              onChange={(e) => update({ model: e.target.value })}
              placeholder="gpt-4o-mini"
            />
          </div>

          {testMsg && (
            <div
              className={`text-xs rounded p-2 whitespace-pre-wrap break-all ${
                testMsg.ok
                  ? 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-900/20'
                  : 'text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-900/20'
              }`}
            >
              {testMsg.text}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 px-4 py-3 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={test}
            disabled={testing}
            className="text-xs px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            {testing ? '测试中…' : '测试连接'}
          </button>
          <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
            {saved ? '已保存' : ''}
          </span>
          <button
            onClick={save}
            className="ml-auto text-xs px-4 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium"
          >
            保存
          </button>
        </div>
      </div>
    </div>
  );
}
