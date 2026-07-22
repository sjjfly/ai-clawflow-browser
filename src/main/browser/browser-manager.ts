import { BrowserWindow, WebContentsView } from 'electron';
import path from 'node:path';
import type { SessionStore } from '@main/services/session-store';
import { CdpCapture } from './cdp-capture';
import type { BrowserBounds, TabInfo } from '@shared/types';
import { IPC, DEFAULT_SESSION_ID } from '@shared/constants';

interface ManagedTab {
  id: number;
  view: WebContentsView;
  capture: CdpCapture;
  url: string;
  title: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  isCapturing: boolean;
}

const HOOK_PRELOAD = path.join(__dirname, '..', 'preload', 'hooks.cjs');

export class BrowserManager {
  private tabs = new Map<number, ManagedTab>();
  private activeTabId: number | null = null;
  private bounds: BrowserBounds = { x: 0, y: 0, width: 0, height: 0 };
  private hidden = false;

  constructor(
    private readonly mainWindow: BrowserWindow,
    private readonly store: SessionStore,
  ) {}

  list(): TabInfo[] {
    return Array.from(this.tabs.values()).map((t) => this.toInfo(t));
  }

  newTab(url: string): TabInfo {
    const view = new WebContentsView({
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        preload: HOOK_PRELOAD,
        additionalArguments: [`--clawflow-tab-id=${Date.now()}`],
      },
    });
    const id = view.webContents.id;
    const tab: ManagedTab = {
      id,
      view,
      capture: new CdpCapture(view.webContents, this.store, { tabId: id, sessionId: DEFAULT_SESSION_ID }),
      url,
      title: url,
      loading: true,
      canGoBack: false,
      canGoForward: false,
      isCapturing: false,
    };
    this.bindEvents(tab);
    this.tabs.set(id, tab);
    this.mainWindow.contentView.addChildView(view);
    this.applyBoundsTo(tab);
    this.setActive(id);

    void view.webContents.loadURL(url).catch(() => undefined);
    return this.toInfo(tab);
  }

  closeTab(id: number): boolean {
    const tab = this.tabs.get(id);
    if (!tab) return false;
    void tab.capture.detach();
    try {
      this.mainWindow.contentView.removeChildView(tab.view);
      tab.view.webContents.close();
    } catch {
      // ignore
    }
    this.tabs.delete(id);
    if (this.activeTabId === id) {
      const next = this.tabs.keys().next();
      this.activeTabId = next.done ? null : next.value;
      if (this.activeTabId !== null) this.setActive(this.activeTabId);
    }
    this.broadcast(IPC.TAB_CLOSED, { id });
    return true;
  }

  navigate(id: number, url: string): boolean {
    const tab = this.tabs.get(id);
    if (!tab) return false;
    tab.url = url;
    void tab.view.webContents.loadURL(url);
    return true;
  }

  goBack(id: number): boolean {
    const tab = this.tabs.get(id);
    if (!tab || !tab.view.webContents.navigationHistory.canGoBack()) return false;
    tab.view.webContents.navigationHistory.goBack();
    return true;
  }

  goForward(id: number): boolean {
    const tab = this.tabs.get(id);
    if (!tab || !tab.view.webContents.navigationHistory.canGoForward()) return false;
    tab.view.webContents.navigationHistory.goForward();
    return true;
  }

  reload(id: number): boolean {
    const tab = this.tabs.get(id);
    if (!tab) return false;
    tab.view.webContents.reload();
    return true;
  }

  setBounds(b: BrowserBounds): void {
    this.bounds = { ...b };
    this.hidden = false;
    for (const tab of this.tabs.values()) this.applyBoundsTo(tab);
  }

  hideAll(): void {
    this.hidden = true;
    for (const tab of this.tabs.values()) {
      try {
        tab.view.setVisible(false);
      } catch {
        tab.view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
      }
    }
  }

  setActive(id: number): boolean {
    if (!this.tabs.has(id)) return false;
    this.activeTabId = id;
    for (const [tid, tab] of this.tabs) {
      const visible = tid === id && !this.hidden;
      try {
        tab.view.setVisible(visible);
      } catch {
        if (visible) this.applyBoundsTo(tab);
        else tab.view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
      }
    }
    return true;
  }

  async openDevTools(id: number): Promise<boolean> {
    const tab = this.tabs.get(id);
    if (!tab) return false;
    tab.view.webContents.openDevTools({ mode: 'detach' });
    return true;
  }

  async clearStorage(id: number): Promise<boolean> {
    const tab = this.tabs.get(id);
    if (!tab) return false;
    await tab.view.webContents.session.clearStorageData();
    return true;
  }

  async startCapture(id: number): Promise<boolean> {
    const tab = this.tabs.get(id);
    if (!tab) return false;
    if (tab.isCapturing) return true;
    try {
      await tab.capture.attach();
    } catch {
      return false;
    }
    tab.isCapturing = true;
    this.broadcast(IPC.CAPTURE_STATUS, { tabId: id, isCapturing: true });
    this.emit(tab);
    return true;
  }

  async stopCapture(id: number): Promise<boolean> {
    const tab = this.tabs.get(id);
    if (!tab) return false;
    if (!tab.isCapturing) return true;
    await tab.capture.detach();
    tab.isCapturing = false;
    this.broadcast(IPC.CAPTURE_STATUS, { tabId: id, isCapturing: false });
    this.emit(tab);
    return true;
  }

  destroyAll(): void {
    for (const tab of this.tabs.values()) {
      void tab.capture.detach();
      try {
        this.mainWindow.contentView.removeChildView(tab.view);
        tab.view.webContents.close();
      } catch {
        // ignore
      }
    }
    this.tabs.clear();
    this.activeTabId = null;
  }

  resolveSessionId(_tabId: number): string {
    return DEFAULT_SESSION_ID;
  }

  private applyBoundsTo(tab: ManagedTab): void {
    if (this.hidden) return;
    const { x, y, width, height } = this.bounds;
    if (width <= 0 || height <= 0) return;
    try {
      tab.view.setBounds({ x, y, width, height });
    } catch {
      // ignore
    }
  }

  private bindEvents(tab: ManagedTab): void {
    const wc = tab.view.webContents;
    wc.on('did-start-loading', () => { tab.loading = true; this.emit(tab); });
    wc.on('did-stop-loading', () => {
      tab.loading = false;
      tab.url = wc.getURL();
      tab.canGoBack = wc.navigationHistory.canGoBack();
      tab.canGoForward = wc.navigationHistory.canGoForward();
      this.emit(tab);
    });
    wc.on('page-title-updated', (_e, title) => { tab.title = title; this.emit(tab); });
    wc.setWindowOpenHandler(({ url }) => {
      this.newTab(url);
      return { action: 'deny' };
    });
    wc.on('will-navigate', () => { tab.url = wc.getURL(); this.emit(tab); });
    wc.on('will-redirect', () => { tab.url = wc.getURL(); this.emit(tab); });
  }

  private toInfo(t: ManagedTab): TabInfo {
    return {
      id: t.id,
      title: t.title,
      url: t.url,
      isLoading: t.loading,
      canGoBack: t.canGoBack,
      canGoForward: t.canGoForward,
      isCapturing: t.isCapturing,
      isActive: this.activeTabId === t.id,
    };
  }

  private emit(tab: ManagedTab): void {
    this.broadcast(IPC.TAB_UPDATED, this.toInfo(tab));
  }

  private broadcast(channel: string, payload: unknown): void {
    if (this.mainWindow.isDestroyed()) return;
    this.mainWindow.webContents.send(channel, payload);
  }
}
