import { create } from "zustand";
import type { AppView } from "../types/index";

type AppStore = {
  currentView: AppView;
  activeProjectId: string | null;
  selectedSessionId: string | null;

  setCurrentView: (view: AppView) => void;
  setActiveProjectId: (id: string | null) => void;
  setSelectedSessionId: (id: string | null) => void;
  navigateTo: (view: AppView, ids?: { sessionId?: string }) => void;

  // UI layout state
  sidebarCollapsed: boolean;
  rightCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  setRightCollapsed: (v: boolean) => void;

  // Theme state
  theme: "dark" | "light";
  density: "compact" | "regular" | "comfy";
  accent: string;
  setTheme: (v: "dark" | "light") => void;
  setDensity: (v: "compact" | "regular" | "comfy") => void;
  setAccent: (v: string) => void;

  // Toast notification
  toast: { title: string; body: string; sessionId: string | null } | null;
  setToast: (toast: { title: string; body: string; sessionId: string | null } | null) => void;

  // Delete confirmation
  pendingDeleteId: string | null;
  setPendingDeleteId: (id: string | null) => void;
};

export const useAppStore = create<AppStore>((set) => ({
  currentView: "session-detail" as AppView,
  activeProjectId: null,
  selectedSessionId: null,

  setCurrentView: (view) => set({ currentView: view }),
  setActiveProjectId: (id) => set({ activeProjectId: id }),
  setSelectedSessionId: (id) => set({ selectedSessionId: id }),

  navigateTo: (view, ids = {}) =>
    set({
      currentView: view,
      ...('sessionId' in ids ? { selectedSessionId: ids.sessionId ?? null } : {}),
    }),

  // UI layout state
  sidebarCollapsed: false,
  rightCollapsed: false,
  setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
  setRightCollapsed: (v) => set({ rightCollapsed: v }),

  // Theme state
  theme: (() => { const v = localStorage.getItem("vs-theme"); return (v === "dark" || v === "light") ? v : "dark"; })(),
  density: (() => { const v = localStorage.getItem("vs-density"); return (v === "compact" || v === "regular" || v === "comfy") ? v : "regular"; })(),
  accent: localStorage.getItem("vs-accent") ?? "#5e6ad2",
  setTheme: (v) => {
    localStorage.setItem("vs-theme", v);
    set({ theme: v });
  },
  setDensity: (v) => {
    localStorage.setItem("vs-density", v);
    set({ density: v });
  },
  setAccent: (v) => {
    localStorage.setItem("vs-accent", v);
    set({ accent: v });
  },

  // Toast notification
  toast: null,
  setToast: (toast) => set({ toast }),

  // Delete confirmation
  pendingDeleteId: null,
  setPendingDeleteId: (id) => set({ pendingDeleteId: id }),
}));
