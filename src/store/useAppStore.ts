import { create } from "zustand";
import type { AppView } from "../types/index";

type AppStore = {
  currentView: AppView;
  activeProjectId: string | null;
  selectedSessionId: string | null;
  selectedFeatureId: string | null;
  selectedErrorId: string | null;

  setCurrentView: (view: AppView) => void;
  setActiveProjectId: (id: string | null) => void;
  setSelectedSessionId: (id: string | null) => void;
  setSelectedFeatureId: (id: string | null) => void;
  setSelectedErrorId: (id: string | null) => void;
  navigateTo: (
    view: AppView,
    ids?: { sessionId?: string; featureId?: string; errorId?: string }
  ) => void;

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
  selectedFeatureId: null,
  selectedErrorId: null,

  setCurrentView: (view) => set({ currentView: view }),
  setActiveProjectId: (id) => set({ activeProjectId: id }),
  setSelectedSessionId: (id) => set({ selectedSessionId: id }),
  setSelectedFeatureId: (id) => set({ selectedFeatureId: id }),
  setSelectedErrorId: (id) => set({ selectedErrorId: id }),

  navigateTo: (view, ids = {}) =>
    set({
      currentView: view,
      ...(ids.sessionId !== undefined && { selectedSessionId: ids.sessionId }),
      ...(ids.featureId !== undefined && { selectedFeatureId: ids.featureId }),
      ...(ids.errorId !== undefined && { selectedErrorId: ids.errorId }),
    }),

  // UI layout state
  sidebarCollapsed: false,
  rightCollapsed: false,
  setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
  setRightCollapsed: (v) => set({ rightCollapsed: v }),

  // Theme state
  theme: (localStorage.getItem("vs-theme") as "dark" | "light") ?? "dark",
  density: "regular",
  accent: "#5e6ad2",
  setTheme: (v) => {
    localStorage.setItem("vs-theme", v);
    set({ theme: v });
  },
  setDensity: (v) => set({ density: v }),
  setAccent: (v) => set({ accent: v }),

  // Toast notification
  toast: null,
  setToast: (toast) => set({ toast }),

  // Delete confirmation
  pendingDeleteId: null,
  setPendingDeleteId: (id) => set({ pendingDeleteId: id }),
}));
