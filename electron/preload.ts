import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("electronAPI", {
  // Existing
  notifyOS: (title: string, body: string) =>
    ipcRenderer.invoke("notify-os", { title, body }),
  pickFolder: (): Promise<string | null> =>
    ipcRenderer.invoke("pick-folder"),

  // New: get the port the queue server is listening on
  getPort: (): Promise<number> =>
    ipcRenderer.invoke("vs-get-port"),

  // New: send analysis-complete payload to main process for native notification
  notifyAnalysisComplete: (payload: {
    sessionId: string;
    projectName: string;
    highRiskFiles: string[];
    summary: string;
    failed: boolean;
    failureReason?: string;
    notifyHighRisk: boolean;
    notifyAll: boolean;
    notifyFailures: boolean;
  }): void => ipcRenderer.send("vs-analysis-complete", payload),

  // New: register callback for "navigate to session" from notification click
  onNavigate: (cb: (sessionId: string) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, data: { sessionId: string }) => cb(data.sessionId);
    ipcRenderer.on("vs-navigate", handler);
    return () => ipcRenderer.removeListener("vs-navigate", handler);
  },

  // New: update unread badge on tray/dock
  setUnreadCount: (count: number): void =>
    ipcRenderer.send("vs-unread-count", count),
});
