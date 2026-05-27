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
};

export const useAppStore = create<AppStore>((set) => ({
  currentView: "new-session",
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
}));
