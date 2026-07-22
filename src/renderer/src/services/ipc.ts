type IpcApi = Window['clawflowBrowser']['ipc'];

export const ipc = (): IpcApi => window.clawflowBrowser.ipc;
