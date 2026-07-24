import { useEffect, useState } from 'react';
import { ipc } from '../services/ipc';
import { api } from '../services/api';
import { useSessionStore } from '../stores/sessionStore';
import { useUiStore } from '../stores/uiStore';

interface Props {
  tabId: number | null;
  currentUrl: string;
  isCapturing: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
}

const iconProps = {
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const IconBack = () => (
  <svg {...iconProps}>
    <path d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
  </svg>
);
const IconForward = () => (
  <svg {...iconProps}>
    <path d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
  </svg>
);
const IconReload = () => (
  <svg {...iconProps}>
    <path d="M20 11.5A8 8 0 1 0 18 17m2 4v-4h-4" />
  </svg>
);
const IconStop = () => (
  <svg {...iconProps}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

export function AddressBar({
  tabId,
  currentUrl,
  isCapturing,
  canGoBack,
  canGoForward,
  isLoading,
}: Props) {
  const [url, setUrl] = useState(currentUrl);
  const activeSessionId = useSessionStore((s) => s.activeSessionId);
  const clearSession = useSessionStore((s) => s.clearSession);
  const rightTab = useUiStore((s) => s.rightTab);
  const panelCollapsed = useUiStore((s) => s.panelCollapsed);
  const openTab = useUiStore((s) => s.openTab);
  const aiActive = rightTab === 'ai' && !panelCollapsed;

  useEffect(() => {
    setUrl(currentUrl);
  }, [currentUrl]);

  const go = async () => {
    if (!url.trim()) return;
    const target = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    await ipc().navigate(target);
  };

  const toggleCapture = async () => {
    if (isCapturing) await ipc().stopCapture();
    else await ipc().startCapture();
  };

  const clearPackets = async () => {
    await api.clearSession(activeSessionId ?? undefined);
    if (activeSessionId) clearSession(activeSessionId);
  };

  const navBtn =
    'w-9 h-9 flex items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:hover:bg-transparent transition-colors';

  // 统一的动作按钮基础风格（Go / 开始抓包 / 清空 共用，仅颜色区分语义）
  const actionBtn =
    'h-9 px-4 rounded-md text-sm font-medium transition-colors disabled:opacity-50';

  return (
    <div className="flex items-center gap-1 p-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
      <button
        className={navBtn}
        title="后退"
        onClick={() => ipc().goBack()}
        disabled={!canGoBack}
      >
        <IconBack />
      </button>
      <button
        className={navBtn}
        title="前进"
        onClick={() => ipc().goForward()}
        disabled={!canGoForward}
      >
        <IconForward />
      </button>
      <button
        className={navBtn}
        title={isLoading ? '停止' : '刷新'}
        onClick={() => ipc().reload()}
      >
        {isLoading ? <IconStop /> : <IconReload />}
      </button>

      <input
        className="flex-1 mx-1 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md text-sm placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500 dark:focus:border-slate-500"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && go()}
        placeholder="Enter URL..."
      />
      <button className={`${actionBtn} bg-blue-600 hover:bg-blue-500 text-white`} onClick={go}>
        Go
      </button>
      <button
        className={`${actionBtn} text-white ${isCapturing ? 'bg-red-600 hover:bg-red-500' : 'bg-emerald-600 hover:bg-emerald-500'}`}
        onClick={toggleCapture}
        disabled={tabId === null}
      >
        {isCapturing ? '停止抓包' : '开始抓包'}
      </button>
      <button
        className={`${actionBtn} border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700`}
        title="清空当前会话的抓包请求"
        onClick={clearPackets}
      >
        清空
      </button>
      <button
        className={`${actionBtn} border ${
          aiActive
            ? 'border-violet-500 bg-violet-600 text-white hover:bg-violet-500'
            : 'border-violet-400 text-violet-600 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-900/30'
        }`}
        title="基于当前会话的抓包做 AI 对话分析"
        onClick={() => openTab('ai')}
      >
        AI 对话
      </button>
    </div>
  );
}
