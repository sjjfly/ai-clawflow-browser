import { useMemo, useState } from 'react';
import { useSessionStore, selectActiveRequests } from '../../stores/sessionStore';
import { useUiStore } from '../../stores/uiStore';
import { toJSON, toHAR } from '../../services/exporters';

export function RequestList() {
  const requests = useSessionStore(selectActiveRequests);
  const selectedId = useSessionStore((s) => s.selectedRequestId);
  const setSelected = useSessionStore((s) => s.setSelectedRequest);
  const activeSessionId = useSessionStore((s) => s.activeSessionId);
  const sessions = useSessionStore((s) => s.sessions);
  const setRightTab = useUiStore((s) => s.setRightTab);

  // 点击某条请求：选中并切到「请求详情」Tab
  const openDetail = (id: string) => {
    setSelected(id);
    setRightTab('detail');
  };

  const [query, setQuery] = useState('');
  const [method, setMethod] = useState('ALL');

  const activeName =
    sessions.find((s) => s.id === activeSessionId)?.name ?? 'session';

  const exportAs = async (kind: 'json' | 'har') => {
    if (requests.length === 0) return;
    const content = kind === 'json' ? toJSON(requests) : toHAR(requests);
    const safeName = activeName.replace(/[^\w.-]+/g, '_');
    const defaultPath =
      kind === 'json' ? `${safeName}.json` : `${safeName}.har`;
    await window.clawflowBrowser.ipc.saveFile(defaultPath, content);
  };

  const methods = useMemo(() => {
    const set = new Set<string>();
    for (const r of requests) set.add(r.method.toUpperCase());
    return ['ALL', ...Array.from(set).sort()];
  }, [requests]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return requests.filter((r) => {
      if (method !== 'ALL' && r.method.toUpperCase() !== method) return false;
      if (q && !r.url.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [requests, query, method]);

  return (
    <div className="flex-1 flex flex-col min-h-0 text-sm text-slate-700 dark:text-slate-200">
      <div className="px-2 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="过滤 URL…"
          className="flex-1 min-w-0 px-2 py-1 text-xs rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500"
        />
        <select
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          className="px-1.5 py-1 text-xs rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none"
        >
          {methods.map((m) => (
            <option key={m} value={m}>
              {m === 'ALL' ? '全部' : m}
            </option>
          ))}
        </select>
      </div>

      <div className="px-3 py-1.5 flex items-center border-b border-slate-200 dark:border-slate-800">
        <span className="text-xs text-slate-400 dark:text-slate-500">
          请求列表（{filtered.length}
          {filtered.length !== requests.length ? ` / ${requests.length}` : ''}）
        </span>
        <div className="ml-auto flex gap-1">
          <button
            onClick={() => exportAs('json')}
            disabled={requests.length === 0}
            className="text-[11px] px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            导出 JSON
          </button>
          <button
            onClick={() => exportAs('har')}
            disabled={requests.length === 0}
            className="text-[11px] px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            导出 HAR
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-full">
          <thead className="text-xs text-slate-400 dark:text-slate-500 sticky top-0 bg-white dark:bg-slate-950">
            <tr>
              <th className="text-left px-2 py-1 font-normal">Method</th>
              <th className="text-left px-2 py-1 font-normal">Status</th>
              <th className="text-left px-2 py-1 font-normal">URL</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr
                key={r.id}
                onClick={() => openDetail(r.id)}
                className={`cursor-pointer border-b border-slate-100 dark:border-slate-900 ${
                  selectedId === r.id
                    ? 'bg-blue-100 dark:bg-blue-900/40'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <td className="px-2 py-1 text-emerald-600 dark:text-emerald-400 font-mono text-xs">
                  {r.method}
                </td>
                <td
                  className={`px-2 py-1 font-mono text-xs ${
                    r.statusCode && r.statusCode >= 400 ? 'text-red-500' : ''
                  }`}
                >
                  {r.statusCode ?? '-'}
                </td>
                <td className="px-2 py-1 truncate max-w-[240px]" title={r.url}>
                  {r.url}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
