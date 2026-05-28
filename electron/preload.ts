import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("electronAPI", {
  notifyOS: (title: string, body: string) =>
    ipcRenderer.invoke("notify-os", { title, body }),
  pickFolder: (): Promise<string | null> =>
    ipcRenderer.invoke("pick-folder"),
});
