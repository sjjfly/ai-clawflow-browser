import { useCallback, useEffect, useRef } from 'react';
import { ipc } from '../services/ipc';
import { useUiStore } from '../stores/uiStore';

export function WebViewFrame() {
  const ref = useRef<HTMLDivElement>(null);
  const isResizing = useUiStore((s) => s.isResizing);
  const wasResizingRef = useRef(isResizing);

  const report = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    // 拖动分隔条期间原生视图已隐藏，跳过上报，避免被重新显示导致丢失鼠标事件
    if (useUiStore.getState().isResizing) return;
    const r = el.getBoundingClientRect();
    void ipc().setBounds({
      x: Math.round(r.left),
      y: Math.round(r.top),
      width: Math.round(r.width),
      height: Math.round(r.height),
    });
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    window.addEventListener('resize', report);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', report);
    };
  }, [report]);

  // 拖动结束时重新上报一次 bounds，让原生视图以新尺寸重新显示
  useEffect(() => {
    const was = wasResizingRef.current;
    wasResizingRef.current = isResizing;
    if (was && !isResizing) report();
  }, [isResizing, report]);

  return <div ref={ref} className="flex-1 bg-slate-100 dark:bg-slate-950" />;
}
