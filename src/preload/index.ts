import { contextBridge } from 'electron';

contextBridge.exposeInMainWorld('clawflowBrowser', {
  version: '0.1.0-scaffold',
});

declare global {
  interface Window {
    clawflowBrowser: { version: string };
  }
}
