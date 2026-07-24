import { useEffect, useState } from 'react';
import type { TabInfo } from '@shared/types';
import { WS_EVENTS } from '@shared/constants';
import { AddressBar } from './components/AddressBar';
import { WebViewFrame } from './components/WebViewFrame';
import { RightPanel } from './components/RightPanel/RightPanel';
import { SessionSidebar } from './components/SessionSidebar/SessionSidebar';
import { useSessionStore } from './stores/sessionStore';
import { connectSessionEvents } from './services/ws';
import { api } from './services/api';
import { ipc } from './services/ipc';

type Theme = 'dark' | 'light';

function initialTheme(): Theme {
  const saved = localStorage.getItem('clawflow-theme');
  return saved === 'light' ? 'light' : 'dark';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabInfo | null>(null);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const addRequest = useSessionStore((s) => s.addRequest);
  const clearSession = useSessionStore((s) => s.clearSession);
  const applySnapshot = useSessionStore((s) => s.applySnapshot);
  const activeSessionId = useSessionStore((s) => s.activeSessionId);
  const setRequestsForSession = useSessionStore((s) => s.setRequestsForSession);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('clawflow-theme', theme);
  }, [theme]);

  useEffect(() => {
    const ws = connectSessionEvents((m) => {
      if (m.type === WS_EVENTS.REQUEST_CAPTURED) addRequest(m.data);
      else if (m.type === WS_EVENTS.SESSION_CLEARED) clearSession(m.sessionId);
      else if (m.type === WS_EVENTS.SESSIONS_CHANGED) applySnapshot(m.data);
    });
    return () => ws.close();
  }, [addRequest, clearSession, applySnapshot]);

  // 会话切换/启动时拉取该会话已存在的请求（含持久化恢复的历史请求）；
  // WS 仅推送快照与增量，不回放历史，故需主动拉取一次
  useEffect(() => {
    if (!activeSessionId) return;
    let cancelled = false;
    api
      .listRequests({ sessionId: activeSessionId })
      .then((res) => {
        if (!cancelled) setRequestsForSession(activeSessionId, res.items);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeSessionId, setRequestsForSession]);

  useEffect(() => {
    const off1 = ipc().onTabUpdated((tab) => {
      setActiveTab((cur) => {
        if (tab.isActive) return tab; // 切换会话/激活视图 → 采用该视图
        return cur && cur.id === tab.id ? tab : cur; // 当前视图的普通更新
      });
    });
    const off2 = ipc().onCaptureStatus((s) => {
      setActiveTab((cur) => (cur && cur.id === s.tabId ? { ...cur, isCapturing: s.isCapturing } : cur));
    });
    ipc()
      .listTabs()
      .then((tabs) => {
        const act = tabs.find((t) => t.isActive) ?? tabs[0];
        if (act) setActiveTab(act);
      });
    return () => {
      off1();
      off2();
    };
  }, []);

  const version = window.clawflowBrowser.version;

  return (
    <div className="min-h-screen h-screen bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex overflow-hidden">
      <SessionSidebar
        activeCapturing={!!activeTab?.isCapturing}
        version={version}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />
      <div className="flex-1 flex flex-col overflow-hidden">
        <AddressBar
          tabId={activeTab?.id ?? null}
          currentUrl={activeTab?.url ?? ''}
          isCapturing={!!activeTab?.isCapturing}
          canGoBack={!!activeTab?.canGoBack}
          canGoForward={!!activeTab?.canGoForward}
          isLoading={!!activeTab?.isLoading}
        />
        <div className="flex-1 flex overflow-hidden">
          <WebViewFrame />
          <RightPanel />
        </div>
      </div>
    </div>
  );
}
