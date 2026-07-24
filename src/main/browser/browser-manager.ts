import { BrowserWindow, WebContentsView } from 'electron';
import path from 'node:path';
import type { SessionManager } from '@main/services/session-manager';
import { CdpCapture } from './cdp-capture';
import type { BrowserBounds, SessionsSnapshot, TabInfo } from '@shared/types';
import { IPC, WS_EVENTS } from '@shared/constants';

interface ManagedView {
  sessionId: string;
  view: WebContentsView;
  capture: CdpCapture;
  url: string;
  title: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  isCapturing: boolean;
  /** 懒加载：视图首次可见时才真正 loadURL */
  loaded: boolean;
  pendingUrl?: string;
}

const HOOK_PRELOAD = path.join(__dirname, '..', 'preload', 'hooks.cjs');

/**
 * 每个会话拥有一个独立 WebContentsView：
 * - 由 SessionManager 的 SESSIONS_CHANGED 驱动，reconcile 保证视图集合与会话集合一致；
 * - 激活会话的视图可见，其余隐藏；切换会话即切换页面（各自保留导航历史）；
 * - 视图抓包写入其所属会话；导航/抓包等操作作用于「当前激活会话的视图」。
 */
export class BrowserManager {
  private views = new Map<string, ManagedView>();
  private activeSessionId = '';
  private bounds: BrowserBounds = { x: 0, y: 0, width: 0, height: 0 };
  private hidden = false;
  private readonly onSessionsChanged = (snap: SessionsSnapshot): void => this.reconcile(snap);

  constructor(
    private readonly mainWindow: BrowserWindow,
    private readonly manager: SessionManager,
  ) {
    this.manager.on(WS_EVENTS.SESSIONS_CHANGED, this.onSessionsChanged);
    this.reconcile(this.manager.snapshot());
  }

  // ---- 会话 → 视图 同步 ----

  private reconcile(snap: SessionsSnapshot): void {
    const desired = new Set(snap.sessions.map((s) => s.id));

    for (const s of snap.sessions) {
      if (!this.views.has(s.id)) this.createView(s.id, s.lastUrl);
    }
    for (const sid of [...this.views.keys()]) {
      if (!desired.has(sid)) this.destroyView(sid);
    }

    this.activeSessionId = snap.activeSessionId;
    for (const [sid, mv] of this.views) {
      const visible = sid === this.activeSessionId && !this.hidden;
      try {
        mv.view.setVisible(visible);
      } catch {
        // ignore
      }
      if (visible) this.showAndLoad(mv);
    }
    const active = this.views.get(this.activeSessionId);
    if (active) this.emit(active);
  }

  private createView(sessionId: string, lastUrl?: string): ManagedView {
    const view = new WebContentsView({
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        preload: HOOK_PRELOAD,
        additionalArguments: [`--clawflow-tab-id=${Date.now()}`],
      },
    });
    const mv: ManagedView = {
      sessionId,
      view,
      capture: new CdpCapture(
        view.webContents,
        { add: (input) => this.manager.addToSession(input.sessionId, input) },
        { tabId: view.webContents.id, sessionId },
      ),
      url: lastUrl ?? '',
      title: '',
      loading: false,
      canGoBack: false,
      canGoForward: false,
      isCapturing: false,
      loaded: false,
      pendingUrl: lastUrl && /^https?:\/\//i.test(lastUrl) ? lastUrl : undefined,
    };
    this.bindEvents(mv);
    this.views.set(sessionId, mv);
    this.mainWindow.contentView.addChildView(view);
    this.applyBoundsTo(mv);
    return mv;
  }

  private destroyView(sessionId: string): void {
    const mv = this.views.get(sessionId);
    if (!mv) return;
    void mv.capture.detach();
    try {
      this.mainWindow.contentView.removeChildView(mv.view);
      mv.view.webContents.close();
    } catch {
      // ignore
    }
    this.views.delete(sessionId);
  }

  /** 让视图可见并（首次）加载其待加载 URL */
  private showAndLoad(mv: ManagedView): void {
    this.applyBoundsTo(mv);
    if (mv.loaded) return;
    mv.loaded = true;
    if (mv.pendingUrl) {
      mv.url = mv.pendingUrl;
      mv.loading = true;
      void mv.view.webContents.loadURL(mv.pendingUrl).catch(() => undefined);
    }
  }

  private active(): ManagedView | undefined {
    return this.views.get(this.activeSessionId);
  }

  // ---- 供 IPC 调用：作用于当前激活会话的视图 ----

  list(): TabInfo[] {
    return Array.from(this.views.values()).map((mv) => this.toInfo(mv));
  }

  activeInfo(): TabInfo | null {
    const mv = this.active();
    return mv ? this.toInfo(mv) : null;
  }

  navigate(url: string): boolean {
    const mv = this.active();
    if (!mv) return false;
    mv.url = url;
    mv.loaded = true;
    void mv.view.webContents.loadURL(url).catch(() => undefined);
    return true;
  }

  goBack(): boolean {
    const mv = this.active();
    if (!mv || !mv.view.webContents.navigationHistory.canGoBack()) return false;
    mv.view.webContents.navigationHistory.goBack();
    return true;
  }

  goForward(): boolean {
    const mv = this.active();
    if (!mv || !mv.view.webContents.navigationHistory.canGoForward()) return false;
    mv.view.webContents.navigationHistory.goForward();
    return true;
  }

  reload(): boolean {
    const mv = this.active();
    if (!mv) return false;
    mv.view.webContents.reload();
    return true;
  }

  async openDevTools(): Promise<boolean> {
    const mv = this.active();
    if (!mv) return false;
    mv.view.webContents.openDevTools({ mode: 'detach' });
    return true;
  }

  async clearStorage(): Promise<boolean> {
    const mv = this.active();
    if (!mv) return false;
    await mv.view.webContents.session.clearStorageData();
    return true;
  }

  async startCapture(): Promise<boolean> {
    const mv = this.active();
    if (!mv) return false;
    if (mv.isCapturing) return true;
    try {
      await mv.capture.attach();
    } catch {
      return false;
    }
    mv.isCapturing = true;
    this.broadcast(IPC.CAPTURE_STATUS, { tabId: mv.view.webContents.id, isCapturing: true });
    this.emit(mv);
    return true;
  }

  async stopCapture(): Promise<boolean> {
    const mv = this.active();
    if (!mv) return false;
    if (!mv.isCapturing) return true;
    await mv.capture.detach();
    mv.isCapturing = false;
    this.broadcast(IPC.CAPTURE_STATUS, { tabId: mv.view.webContents.id, isCapturing: false });
    this.emit(mv);
    return true;
  }

  setBounds(b: BrowserBounds): void {
    this.bounds = { ...b };
    this.hidden = false;
    for (const [sid, mv] of this.views) {
      const active = sid === this.activeSessionId;
      try {
        mv.view.setVisible(active);
      } catch {
        // ignore
      }
      if (active) this.showAndLoad(mv);
    }
  }

  hideAll(): void {
    this.hidden = true;
    for (const mv of this.views.values()) {
      try {
        mv.view.setVisible(false);
      } catch {
        mv.view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
      }
    }
  }

  destroyAll(): void {
    this.manager.off(WS_EVENTS.SESSIONS_CHANGED, this.onSessionsChanged);
    for (const sid of [...this.views.keys()]) this.destroyView(sid);
  }

  private applyBoundsTo(mv: ManagedView): void {
    if (this.hidden) return;
    const { x, y, width, height } = this.bounds;
    if (width <= 0 || height <= 0) return;
    try {
      mv.view.setBounds({ x, y, width, height });
    } catch {
      // ignore
    }
  }

  private bindEvents(mv: ManagedView): void {
    const wc = mv.view.webContents;
    wc.on('did-start-loading', () => {
      mv.loading = true;
      this.emit(mv);
    });
    wc.on('did-stop-loading', () => {
      mv.loading = false;
      mv.url = wc.getURL();
      mv.canGoBack = wc.navigationHistory.canGoBack();
      mv.canGoForward = wc.navigationHistory.canGoForward();
      // 记录该会话最后浏览的页面 URL，供持久化恢复
      this.manager.setSessionUrl(mv.sessionId, mv.url);
      this.emit(mv);
    });
    wc.on('page-title-updated', (_e, title) => {
      mv.title = title;
      this.emit(mv);
    });
    wc.setWindowOpenHandler(({ url }) => {
      // 弹窗/新窗口链接在当前视图内打开，保持会话隔离
      mv.url = url;
      mv.loaded = true;
      void wc.loadURL(url).catch(() => undefined);
      return { action: 'deny' };
    });
    wc.on('will-navigate', () => {
      mv.url = wc.getURL();
      this.emit(mv);
    });
    wc.on('will-redirect', () => {
      mv.url = wc.getURL();
      this.emit(mv);
    });
  }

  private toInfo(mv: ManagedView): TabInfo {
    return {
      id: mv.view.webContents.id,
      title: mv.title,
      url: mv.url,
      isLoading: mv.loading,
      canGoBack: mv.canGoBack,
      canGoForward: mv.canGoForward,
      isCapturing: mv.isCapturing,
      isActive: mv.sessionId === this.activeSessionId,
    };
  }

  private emit(mv: ManagedView): void {
    this.broadcast(IPC.TAB_UPDATED, this.toInfo(mv));
  }

  private broadcast(channel: string, payload: unknown): void {
    if (this.mainWindow.isDestroyed()) return;
    this.mainWindow.webContents.send(channel, payload);
  }
}
