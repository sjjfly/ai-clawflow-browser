import { useSessionStore } from '../../stores/sessionStore';

export function RequestList() {
  const requests = useSessionStore((s) => s.requests);
  return (
    <div className="w-[420px] border-l border-slate-800 bg-slate-950 overflow-y-auto text-sm text-slate-200">
      <div className="px-3 py-2 text-xs text-slate-500 border-b border-slate-800">
        请求列表（{requests.length}）
      </div>
      <table className="w-full">
        <thead className="text-xs text-slate-500 sticky top-0 bg-slate-950">
          <tr>
            <th className="text-left px-2 py-1 font-normal">Method</th>
            <th className="text-left px-2 py-1 font-normal">Status</th>
            <th className="text-left px-2 py-1 font-normal">URL</th>
          </tr>
        </thead>
        <tbody>
          {requests.map((r) => (
            <tr key={r.id} className="hover:bg-slate-800/60 border-b border-slate-900">
              <td className="px-2 py-1 text-emerald-400 font-mono text-xs">{r.method}</td>
              <td className="px-2 py-1 font-mono text-xs">{r.statusCode ?? '-'}</td>
              <td className="px-2 py-1 truncate max-w-[280px]" title={r.url}>
                {r.url}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
