import { useEffect, useState } from 'react';
import type { TabInfo } from '@shared/types';
import { AddressBar } from './components/AddressBar';
import { WebViewFrame } from './components/WebViewFrame';
import { RequestList } from './components/RequestList/RequestList';
import { useSessionStore } from './stores/sessionStore';
import { connectSessionEvents } from './services/ws';
import { ipc } from './services/ipc';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabInfo | null>(null);
  const addRequest = useSessionStore((s) => s.addRequest);
  const clear = useSessionStore((s) => s.clear);

  useEffect(() => {
    const ws = connectSessionEvents((m) => {
      if (m.type === 'request.captured') addRequest(m.data);
      if (m.type === 'session.cleared') clear();
    });
    return () => ws.close();
  }, [addRequest, clear]);

  useEffect(() => {
    const off1 = ipc().onTabUpdated((tab) => {
      if (activeTab === null || tab.id === activeTab.id) setActiveTab(tab);
    });
    const off2 = ipc().onCaptureStatus((s) => {
      setActiveTab((cur) => (cur && cur.id === s.tabId ? { ...cur, isCapturing: s.isCapturing } : cur));
    });
    ipc()
      .listTabs()
      .then((tabs) => {
        if (tabs.length > 0 && !activeTab) setActiveTab(tabs[0]);
      });
    return () => {
      off1();
      off2();
    };
  }, [activeTab]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <AddressBar
        tabId={activeTab?.id ?? null}
        currentUrl={activeTab?.url ?? ''}
        isCapturing={!!activeTab?.isCapturing}
      />
      <div className="flex-1 flex overflow-hidden">
        <WebViewFrame />
        <RequestList />
      </div>
    </div>
  );
}
