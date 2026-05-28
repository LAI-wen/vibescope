interface ElectronAPI {
  notifyOS: (title: string, body: string) => Promise<void>;
  pickFolder: () => Promise<string | null>;
}

declare interface Window {
  electronAPI?: ElectronAPI;
}
