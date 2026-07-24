import { useEffect, useMemo, useRef, useState } from 'react';
import type { CapturedRequest } from '@shared/types';
import { useSessionStore, selectActiveRequests } from '../../stores/sessionStore';
import { useUiStore } from '../../stores/uiStore';
import { analyzeCorrelations, locLabel, type Correlation } from '../../services/correlate';

const ROW_H = 40;
const GAP = 10;
const STRIDE = ROW_H + GAP;
const GUTTER = 104; // 右侧弧线区宽度

function short(v: string, max = 46): string {
  return v.length > max ? `${v.slice(0, max)}…` : v;
}

interface NodeItem {
  id: string;
  index: number;
  req: CapturedRequest;
}

export function CorrelationView() {
  const requests = useSessionStore(selectActiveRequests);
  const selectedId = useSessionStore((s) => s.selectedRequestId);
  const setSelected = useSessionStore((s) => s.setSelectedRequest);
  const setRightTab = useUiStore((s) => s.setRightTab);

  const edges = useMemo(() => analyzeCorrelations(requests), [requests]);

  // 参与关联的请求节点（按抓包顺序）
  const nodes = useMemo<NodeItem[]>(() => {
    const ids = new Set<string>();
    for (const e of edges) {
      ids.add(e.fromId);
      ids.add(e.toId);
    }
    return requests
      .map((req, index) => ({ id: req.id, index, req }))
      .filter((n) => ids.has(n.id));
  }, [edges, requests]);

  const posOf = useMemo(() => {
    const m = new Map<string, number>();
    nodes.forEach((n, i) => m.set(n.id, i));
    return m;
  }, [nodes]);

  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(420);
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const [hovered, setHovered] = useState<number | null>(null);

  const jump = (id: string) => {
    setSelected(id);
    setRightTab('detail');
  };

  if (requests.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-slate-400 dark:text-slate-600 p-6 text-center">
        当前会话暂无抓包请求。开始抓包后，这里会分析请求间的参数流转关联。
      </div>
    );
  }

  if (edges.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-slate-400 dark:text-slate-600 p-6 text-center">
        未发现明显的跨请求参数流转。
        <br />
        （分析 token / Set-Cookie / 响应字段 → 后续请求的 query / Cookie / Authorization / 请求体）
      </div>
    );
  }

  const graphH = nodes.length * STRIDE;
  const nodeRightX = Math.max(160, width - GUTTER);
  const yCenter = (pos: number) => pos * STRIDE + ROW_H / 2;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-400 dark:text-slate-500">
        发现 {edges.length} 条关联，涉及 {nodes.length} 个请求（值在前序响应产出、被后续请求带入）
      </div>

      {/* 弧线依赖图 */}
      <div ref={containerRef} className="relative overflow-auto p-2" style={{ maxHeight: '55%' }}>
        <div className="relative" style={{ height: graphH }}>
          <svg
            className="absolute inset-0 pointer-events-none"
            width={width}
            height={graphH}
          >
            <defs>
              <marker
                id="corr-arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M0,0 L10,5 L0,10 z" className="fill-blue-500" />
              </marker>
              <marker
                id="corr-arrow-hi"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M0,0 L10,5 L0,10 z" className="fill-amber-500" />
              </marker>
            </defs>
            {edges.map((e, i) => {
              const from = posOf.get(e.fromId);
              const to = posOf.get(e.toId);
              if (from === undefined || to === undefined) return null;
              const y1 = yCenter(from);
              const y2 = yCenter(to);
              const span = Math.abs(to - from);
              const bow = Math.min(GUTTER - 12, 20 + span * 14);
              const cx = nodeRightX + bow;
              const path = `M ${nodeRightX} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${nodeRightX} ${y2}`;
              const hi = hovered === i;
              return (
                <path
                  key={i}
                  d={path}
                  fill="none"
                  className={hi ? 'stroke-amber-500' : 'stroke-blue-400/60'}
                  strokeWidth={hi ? 2.2 : 1.3}
                  markerEnd={`url(#${hi ? 'corr-arrow-hi' : 'corr-arrow'})`}
                />
              );
            })}
          </svg>

          {nodes.map((n, pos) => {
            const active = selectedId === n.id;
            return (
              <button
                key={n.id}
                onClick={() => jump(n.id)}
                title={n.req.url}
                className={`absolute left-0 flex items-center gap-1.5 px-2 rounded border text-left text-xs transition-colors ${
                  active
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/30'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-400'
                }`}
                style={{ top: pos * STRIDE, height: ROW_H, width: nodeRightX - 4 }}
              >
                <span className="text-[10px] text-slate-400 shrink-0">#{n.index}</span>
                <span
                  className={`font-mono text-[10px] shrink-0 ${
                    n.req.statusCode && n.req.statusCode >= 400
                      ? 'text-red-500'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {n.req.method}
                </span>
                <span className="truncate text-slate-700 dark:text-slate-200">
                  {n.req.host}
                  {n.req.path}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 关联明细列表 */}
      <div className="flex-1 overflow-auto border-t border-slate-200 dark:border-slate-800">
        {edges.map((e, i) => (
          <EdgeRow
            key={i}
            edge={e}
            onHover={() => setHovered(i)}
            onLeave={() => setHovered((h) => (h === i ? null : h))}
            onJumpFrom={() => jump(e.fromId)}
            onJumpTo={() => jump(e.toId)}
            highlighted={hovered === i}
          />
        ))}
      </div>
    </div>
  );
}

function EdgeRow({
  edge,
  onHover,
  onLeave,
  onJumpFrom,
  onJumpTo,
  highlighted,
}: {
  edge: Correlation;
  onHover: () => void;
  onLeave: () => void;
  onJumpFrom: () => void;
  onJumpTo: () => void;
  highlighted: boolean;
}) {
  return (
    <div
      onMouseEnter={onHover}
      onMouseLeave={onLeave}
      className={`px-3 py-2 border-b border-slate-100 dark:border-slate-800/60 text-xs ${
        highlighted ? 'bg-amber-50 dark:bg-amber-900/20' : ''
      }`}
    >
      <div className="flex items-center gap-1.5 mb-1">
        <button
          onClick={onJumpFrom}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 shrink-0"
        >
          #{edge.fromIndex} {locLabel(edge.from)}
        </button>
        <span className="text-slate-400">→</span>
        <button
          onClick={onJumpTo}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 shrink-0"
        >
          #{edge.toIndex} {locLabel(edge.to)}
        </button>
      </div>
      <div
        className="font-mono text-[11px] text-violet-600 dark:text-violet-300 break-all"
        title={edge.value}
      >
        {short(edge.value)}
      </div>
    </div>
  );
}
