import { create } from 'zustand';
import type { CapturedRequest } from '@shared/types';

interface State {
  requests: CapturedRequest[];
  addRequest: (r: CapturedRequest) => void;
  setRequests: (r: CapturedRequest[]) => void;
  clear: () => void;
}

export const useSessionStore = create<State>((set) => ({
  requests: [],
  addRequest: (r) => set((s) => ({ requests: [...s.requests, r] })),
  setRequests: (r) => set({ requests: r }),
  clear: () => set({ requests: [] }),
}));
