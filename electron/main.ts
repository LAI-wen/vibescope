import { app, BrowserWindow, Tray, Menu, Notification, ipcMain, shell, dialog, nativeImage } from "electron";
import path from "path";
import { startManagedServer } from "./server";

let tray: Tray | null = null;
let mainWindow: BrowserWindow | null = null;
let serverPort = 3333;

function createTray() {
  const iconPath = path.join(__dirname, "../../public/tray-icon.png");
  const icon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip("VibeScope");
  updateTrayMenu();
  tray.on("click", toggleWindow);
}

function updateTrayMenu(unreadCount = 0) {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    { label: "Open VibeScope", click: showWindow },
    { type: "separator" },
    ...(unreadCount > 0
      ? [{ label: `${unreadCount} unread session${unreadCount === 1 ? "" : "s"}`, enabled: false }, { type: "separator" as const }]
      : []),
    { label: "Quit", click: () => { app.quit(); } },
  ]);
  tray.setContextMenu(menu);
}

function showWindow() {
  if (!mainWindow) return;
  mainWindow.show();
  mainWindow.focus();
}

function toggleWindow() {
  if (!mainWindow) return;
  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    showWindow();
  }
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    titleBarStyle: "hiddenInset",
    backgroundColor: "#08090a",
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
    show: false,
  });

  const rendererUrl = process.env["ELECTRON_RENDERER_URL"];
  if (rendererUrl) {
    win.loadURL(rendererUrl);
  } else {
    win.loadFile(path.join(__dirname, "../renderer/index.html"));
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  win.once("ready-to-show", () => win.show());

  // Hide instead of quit — app lives in tray
  win.on("close", (e) => {
    if (!(app as typeof app & { isQuitting?: boolean }).isQuitting) {
      e.preventDefault();
      win.hide();
    }
  });

  return win;
}

app.whenReady().then(async () => {
  // Hide from Dock — we live in the menu bar
  if (process.platform === "darwin") app.dock?.hide();

  // Launch at login in production only
  if (app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: true, name: "VibeScope" });
  }

  // Start server and discover available port
  serverPort = await startManagedServer();

  // Renderer asks for the server port
  ipcMain.handle("vs-get-port", () => serverPort);

  // Renderer sends analysis-complete payload → fire native notification
  ipcMain.on("vs-analysis-complete", (_event, payload: {
    sessionId: string;
    projectName: string;
    highRiskFiles: string[];
    summary: string;
    failed: boolean;
    failureReason?: string;
    notifyHighRisk: boolean;
    notifyAll: boolean;
    notifyFailures: boolean;
  }) => {
    if (!Notification.isSupported()) return;
    let title = "";
    let body = "";
    if (payload.failed && payload.notifyFailures) {
      title = `Analysis failed — ${payload.projectName}`;
      body = payload.failureReason ?? "Check that Claude is available";
    } else if (!payload.failed && payload.highRiskFiles.length > 0 && payload.notifyHighRisk) {
      const count = payload.highRiskFiles.length;
      title = `⚠ ${payload.projectName} — ${count} high-risk file${count === 1 ? "" : "s"}`;
      body = payload.highRiskFiles.slice(0, 3).join(", ") + " changed — tap to review";
    } else if (!payload.failed && payload.notifyAll) {
      title = `${payload.projectName} analyzed`;
      body = payload.summary.split(".")[0].slice(0, 80);
    }
    if (!title) return;
    const n = new Notification({ title, body, subtitle: "VibeScope" });
    n.on("click", () => {
      showWindow();
      mainWindow?.webContents.send("vs-navigate", { sessionId: payload.sessionId });
    });
    n.show();
  });

  // Renderer updates unread badge count
  ipcMain.on("vs-unread-count", (_event, count: number) => {
    updateTrayMenu(count);
    if (process.platform === "darwin") app.dock?.setBadge(count > 0 ? String(count) : "");
  });

  // Legacy: renderer-triggered OS notification (backward compat)
  ipcMain.handle("notify-os", (_event, { title, body }: { title: string; body: string }) => {
    if (Notification.isSupported()) new Notification({ title, body, subtitle: "VibeScope" }).show();
  });

  ipcMain.handle("pick-folder", async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showOpenDialog(win!, { properties: ["openDirectory"] });
    return result.canceled ? null : result.filePaths[0];
  });

  createTray();
  mainWindow = createWindow();

  app.on("activate", () => {
    if (mainWindow) showWindow();
  });
});

app.on("before-quit", () => {
  (app as typeof app & { isQuitting: boolean }).isQuitting = true;
});

app.on("window-all-closed", () => {
  // Do nothing — app lives in tray
});
