import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Session, AppView, AnalysisResult } from "../types/session";

type SessionStore = {
  sessions: Session[];
  currentView: AppView;
  selectedSessionId: string | null;

  addSession: (session: Session) => void;
  updateSession: (id: string, patch: Partial<Session>) => void;
  setCurrentView: (view: AppView) => void;
  setSelectedSessionId: (id: string | null) => void;
  setSessionResult: (id: string, result: AnalysisResult) => void;
  toggleNextStep: (sessionId: string, stepId: string) => void;
};

export const useSessionStore = create<SessionStore>()(
  persist(
    (set) => ({
      sessions: [],
      currentView: "new-session",
      selectedSessionId: null,

      addSession: (session) =>
        set((state) => ({ sessions: [session, ...state.sessions] })),

      updateSession: (id, patch) =>
        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === id ? { ...s, ...patch } : s
          ),
        })),

      setCurrentView: (view) => set({ currentView: view }),

      setSelectedSessionId: (id) => set({ selectedSessionId: id }),

      setSessionResult: (id, result) =>
        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === id ? { ...s, result, status: "done" } : s
          ),
        })),

      toggleNextStep: (sessionId, stepId) =>
        set((state) => ({
          sessions: state.sessions.map((s) => {
            if (s.id !== sessionId || !s.result) return s;
            return {
              ...s,
              result: {
                ...s.result,
                nextSteps: s.result.nextSteps.map((step) =>
                  step.id === stepId ? { ...step, done: !step.done } : step
                ),
              },
            };
          }),
        })),
    }),
    { name: "vibescope-sessions" }
  )
);
