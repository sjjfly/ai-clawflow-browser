import { create } from 'zustand';

export type RightTab = 'list' | 'detail' | 'correlation' | 'audit' | 'ai';

interface UiState {
  /** 右侧统一面板宽度（px），可拖动调整 */
  panelWidth: number;
  /** 右侧面板是否折叠（折叠后只留一条展开轨） */
  panelCollapsed: boolean;
  /** 右侧面板当前激活的 Tab */
  rightTab: RightTab;
  /** 是否正在拖动分隔条：拖动期间隐藏原生视图并暂停 bounds 上报 */
  isResizing: boolean;

  setPanelWidth: (w: number) => void;
  setPanelCollapsed: (b: boolean) => void;
  togglePanel: () => void;
  setRightTab: (t: RightTab) => void;
  /** 打开面板并切到指定 Tab（供地址栏「AI 对话」等入口调用） */
  openTab: (t: RightTab) => void;
  setResizing: (b: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  panelWidth: 460,
  panelCollapsed: false,
  rightTab: 'list',
  isResizing: false,

  setPanelWidth: (w) => set({ panelWidth: w }),
  setPanelCollapsed: (b) => set({ panelCollapsed: b }),
  togglePanel: () => set((s) => ({ panelCollapsed: !s.panelCollapsed })),
  setRightTab: (t) => set({ rightTab: t }),
  openTab: (t) => set({ rightTab: t, panelCollapsed: false }),
  setResizing: (b) => set({ isResizing: b }),
}));
