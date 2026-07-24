import { useMemo, useState } from 'react';
import { useSessionStore, selectActiveRequests } from '../../stores/sessionStore';
import { useUiStore } from '../../stores/uiStore';
import {
  auditSession,
  categoryLabel,
  whereLabel,
  formatBytes,
  type SensitiveCategory,
  type HostStat,
} from '../../services/audit';

const CATEGORY_COLOR: Record<SensitiveCategory, string> = {
  auth: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
  token: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  session: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  password: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  sign: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  secret: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/40 dark:text-fuchsia-300',
  apikey: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  id: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
};

const STATUS_BAR: Record<string, string> = {
  '2xx': 'bg-emerald-500',
  '3xx': 'bg-sky-500',
  '4xx': 'bg-amber-500',
  '5xx': 'bg-red-500',
  其他: 'bg-slate-400',
};

function statusColor(code?: number): string {
  if (code === undefined) return STATUS_BAR['其他'];
  if (code < 300) return STATUS_BAR['2xx'];
  if (code < 400) return STATUS_BAR['3xx'];
  if (code < 500) return STATUS_BAR['4xx'];
  return STATUS_BAR['5xx'];
}

function Section({ title, extra, children }: { title: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="border-b border-slate-200 dark:border-slate-800">
      <div className="px-3 py-1.5 flex items-center gap-2 bg-slate-50 dark:bg-slate-900/60">
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tracking-wide">
          {title}
        </span>
        {extra}
      </div>
      <div className="p-3">{children}</div>
    </div>
  );
}

export function AuditView() {
  const requests = useSessionStore(selectActiveRequests);
  const setSelected = useSessionStore((s) => s.setSelectedRequest);
  const setRightTab = useUiStore((s) => s.setRightTab);

  const report = useMemo(() => auditSession(requests), [requests]);
  const [openHost, setOpenHost] = useState<string | null>(null);

  const jump = (id: string) => {
    setSelected(id);
    setRightTab('detail');
  };

  if (report.total === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-slate-400 dark:text-slate-600 p-6 text-center">
        当前会话暂无抓包请求。开始抓包后，这里汇总域名/接口分布、敏感字段与请求时间线。
      </div>
    );
  }

  const maxHostCount = Math.max(...report.hosts.map((h) => h.count), 1);

  return (
    <div className="flex-1 overflow-auto text-xs text-slate-700 dark:text-slate-200">
      {/* 概览 */}
      <Section title="概览">
        <div className="grid grid-cols-2 gap-2">
          <Stat label="请求数" value={String(report.total)} />
          <Stat label="域名数" value={String(report.hostCount)} />
          <Stat label="响应总量" value={formatBytes(report.totalBytes)} />
          <Stat label="时间跨度" value={`${(report.spanMs / 1000).toFixed(2)} s`} />
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {report.methods.map((m) => (
            <span key={m.method} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px]">
              {m.method} {m.count}
            </span>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {report.statusGroups.map((s) => (
            <span
              key={s.group}
              className={`px-1.5 py-0.5 rounded text-[11px] text-white font-mono ${STATUS_BAR[s.group]}`}
            >
              {s.group} {s.count}
            </span>
          ))}
        </div>
      </Section>

      {/* 域名聚合 */}
      <Section title="域名 / 接口" extra={<span className="text-[10px] text-slate-400">点击展开接口</span>}>
        <div className="space-y-1.5">
          {report.hosts.map((h) => (
            <HostRow
              key={h.host}
              host={h}
              widthPct={(h.count / maxHostCount) * 100}
              open={openHost === h.host}
              onToggle={() => setOpenHost((cur) => (cur === h.host ? null : h.host))}
            />
          ))}
        </div>
      </Section>

      {/* 敏感字段 */}
      <Section
        title="敏感字段"
        extra={<span className="text-[10px] text-slate-400">{report.sensitive.length} 处</span>}
      >
        {report.sensitive.length === 0 ? (
          <div className="text-slate-400 dark:text-slate-600 py-1">未识别到明显的敏感字段。</div>
        ) : (
          <div className="space-y-1">
            {report.sensitive.map((h, i) => (
              <button
                key={i}
                onClick={() => jump(h.requestId)}
                className="w-full flex items-center gap-1.5 text-left px-1.5 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span className={`px-1.5 py-0.5 rounded text-[10px] shrink-0 ${CATEGORY_COLOR[h.category]}`}>
                  {categoryLabel(h.category)}
                </span>
                <span className="text-[10px] text-slate-400 shrink-0">#{h.index}</span>
                <span className="text-[11px] text-slate-400 shrink-0">{whereLabel(h.where)}</span>
                <span className="font-mono text-[11px] truncate">{h.key}</span>
                <span className="ml-auto font-mono text-[11px] text-slate-400 shrink-0">{h.sample}</span>
              </button>
            ))}
          </div>
        )}
      </Section>

      {/* 时间线 */}
      <Section title="时间线">
        <div className="space-y-0.5">
          {report.timeline.map((t) => {
            const span = report.spanMs || 1;
            const left = (t.offsetMs / span) * 100;
            const width = Math.max((t.elapsedMs / span) * 100, 1.5);
            return (
              <button
                key={t.requestId}
                onClick={() => jump(t.requestId)}
                title={`#${t.index} ${t.method} ${t.host}${t.path}\n+${t.offsetMs}ms · 耗时 ${t.elapsedMs}ms · ${t.statusCode ?? '-'}`}
                className="w-full group flex items-center gap-1 h-4 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
              >
                <span className="w-6 text-[9px] text-slate-400 shrink-0 text-right">#{t.index}</span>
                <span className="relative flex-1 h-2 rounded bg-slate-100 dark:bg-slate-800/60 overflow-hidden">
                  <span
                    className={`absolute top-0 h-full rounded ${statusColor(t.statusCode)}`}
                    style={{ left: `${left}%`, width: `${width}%`, minWidth: 2 }}
                  />
                </span>
              </button>
            );
          })}
        </div>
      </Section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded bg-slate-50 dark:bg-slate-900/60 px-2 py-1.5">
      <div className="text-[10px] text-slate-400 dark:text-slate-500">{label}</div>
      <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">{value}</div>
    </div>
  );
}

function HostRow({
  host,
  widthPct,
  open,
  onToggle,
}: {
  host: HostStat;
  widthPct: number;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="rounded border border-slate-200 dark:border-slate-800">
      <button onClick={onToggle} className="w-full text-left px-2 py-1.5">
        <div className="flex items-center gap-2">
          <span className="text-slate-400 text-[10px]">{open ? '▾' : '▸'}</span>
          <span className="truncate flex-1 text-slate-700 dark:text-slate-200">{host.host}</span>
          <span className="text-[11px] text-slate-400 shrink-0">
            {host.count} 次 · {formatBytes(host.bytes)}
          </span>
        </div>
        <div className="mt-1 h-1 rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div className="h-full bg-blue-500/70 rounded" style={{ width: `${widthPct}%` }} />
        </div>
      </button>
      {open && (
        <div className="px-2 pb-2 space-y-0.5">
          {host.paths.map((p) => (
            <div key={`${p.method} ${p.path}`} className="flex items-center gap-2 text-[11px]">
              <span className="font-mono text-emerald-600 dark:text-emerald-400 w-12 shrink-0">{p.method}</span>
              <span className="truncate flex-1 text-slate-600 dark:text-slate-300">{p.path}</span>
              {p.count > 1 && <span className="text-slate-400 shrink-0">×{p.count}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
