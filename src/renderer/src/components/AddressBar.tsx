import { useState } from 'react';
import { ipc } from '../services/ipc';

interface Props {
  tabId: number | null;
  currentUrl: string;
  isCapturing: boolean;
}

export function AddressBar({ tabId, currentUrl, isCapturing }: Props) {
  const [url, setUrl] = useState(currentUrl);

  const go = async () => {
    if (!url.trim()) return;
    const target = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    if (tabId === null) {
      await ipc().newTab(target);
    } else {
      await ipc().navigate(tabId, target);
    }
  };

  const toggleCapture = async () => {
    if (tabId === null) return;
    if (isCapturing) await ipc().stopCapture(tabId);
    else await ipc().startCapture(tabId);
  };

  return (
    <div className="flex gap-2 p-2 bg-slate-900 border-b border-slate-800">
      <input
        className="flex-1 px-3 py-1 bg-slate-800 text-slate-100 border border-slate-700 rounded text-sm"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && go()}
        placeholder="https://example.com/"
      />
      <button
        className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-sm"
        onClick={go}
      >
        Go
      </button>
      <button
        className={`px-3 py-1 rounded text-sm ${isCapturing ? 'bg-red-600 hover:bg-red-500' : 'bg-emerald-600 hover:bg-emerald-500'} text-white disabled:opacity-50`}
        onClick={toggleCapture}
        disabled={tabId === null}
      >
        {isCapturing ? '停止抓包' : '开始抓包'}
      </button>
    </div>
  );
}
