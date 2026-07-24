import { useUiStore, type RightTab } from '../../stores/uiStore';
import { useSessionStore, selectActiveRequests } from '../../stores/sessionStore';
import { RequestList } from '../RequestList/RequestList';
import { RequestDetailPanel } from '../RequestDetail/RequestDrawer';
import { ChatPanel } from '../Chat/ChatPanel';
import { CorrelationView } from '../Correlation/CorrelationView';
import { AuditView } from '../Audit/AuditView';

const TABS: { id: RightTab; label: string }[] = [
  { id: 'list', label: '请求列表' },
  { id: 'detail', label: '请求详情' },
  { id: 'correlation', label: '关联' },
  { id: 'audit', label: '审计' },
  { id: 'ai', label: 'AI 对话' },
];

export function RightPanel() {
  const width = useUiStore((s) => s.panelWidth);
  const collapsed = useUiStore((s) => s.panelCollapsed);
  const rightTab = useUiStore((s) => s.rightTab);
  const setRightTab = useUiStore((s) => s.setRightTab);
  const togglePanel = useUiStore((s) => s.togglePanel);
  const setPanelWidth = useUiStore((s) => s.setPanelWidth);
  const setResizing = useUiStore((s) => s.setResizing);

  const requestCount = useSessionStore(selectActiveRequests).length;

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = useUiStore.getState().panelWidth;
    setResizing(true);
    // 拖动前隐藏原生视图，确保鼠标划过网页区域时 renderer 仍能收到 mousemove
    void window.clawflowBrowser.ipc.hideAll();
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (ev: MouseEvent) => {
      const min = 320;
      const max = Math.max(min, window.innerWidth - 480);
      const next = startWidth + (startX - ev.clientX);
      setPanelWidth(Math.min(Math.max(next, min), max));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      setResizing(false);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // 折叠态：只留一条竖向轨，点击可展开
  if (collapsed) {
    return (
      <div className="shrink-0 w-9 flex flex-col items-center border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <button
          onClick={togglePanel}
          title="展开面板"
          className="w-full py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          «
        </button>
        <div className="mt-2 flex flex-col gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setRightTab(t.id);
                togglePanel();
              }}
              title={t.label}
              className="[writing-mode:vertical-rl] text-[11px] text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 py-1"
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative shrink-0 flex flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
      style={{ width }}
    >
      {/* 左侧拖动分隔条 */}
      <div
        onMouseDown={startResize}
        title="拖动调整宽度"
        className="absolute left-0 top-0 h-full w-1.5 -ml-0.5 cursor-col-resize z-20 hover:bg-blue-400/50 active:bg-blue-500/60"
      />

      {/* Tab 头 */}
      <div className="flex items-center border-b border-slate-200 dark:border-slate-800 pr-1">
        <div className="flex text-xs flex-1 min-w-0 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setRightTab(t.id)}
              className={`px-2.5 py-2 whitespace-nowrap ${
                rightTab === t.id
                  ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-500 font-medium'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
              {t.id === 'list' && requestCount > 0 && (
                <span className="ml-1 text-[10px] text-slate-400">{requestCount}</span>
              )}
            </button>
          ))}
        </div>
        <button
          onClick={togglePanel}
          title="折叠面板"
          className="ml-1 shrink-0 w-6 h-6 flex items-center justify-center rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          »
        </button>
      </div>

      {/* 内容区：保持三块常驻挂载以保留各自状态，用显隐切换 */}
      <div className="flex-1 flex min-h-0">
        <div className={rightTab === 'list' ? 'flex flex-1 min-h-0' : 'hidden'}>
          <RequestList />
        </div>
        <div className={rightTab === 'detail' ? 'flex flex-1 min-h-0' : 'hidden'}>
          <RequestDetailPanel />
        </div>
        <div className={rightTab === 'correlation' ? 'flex flex-1 min-h-0' : 'hidden'}>
          <CorrelationView />
        </div>
        <div className={rightTab === 'audit' ? 'flex flex-1 min-h-0' : 'hidden'}>
          <AuditView />
        </div>
        <div className={rightTab === 'ai' ? 'flex flex-1 min-h-0' : 'hidden'}>
          <ChatPanel />
        </div>
      </div>
    </div>
  );
}
