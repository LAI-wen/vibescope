import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("electronAPI", {
  notifyOS: (title: string, body: string) =>
    ipcRenderer.invoke("notify-os", { title, body }),
});
