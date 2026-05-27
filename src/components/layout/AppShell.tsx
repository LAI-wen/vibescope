import { LeftSidebar } from "./LeftSidebar";
import { RightPanel } from "./RightPanel";
import { useAppStore } from "../../store/useAppStore";
import { NewSessionPage } from "../../pages/NewSessionPage";
import { SessionDetailPage } from "../../pages/SessionDetailPage";
import { FeatureBoardPage } from "../../pages/FeatureBoardPage";
import { ErrorRadarPage } from "../../pages/ErrorRadarPage";
import { SettingsPage } from "../../pages/SettingsPage";

export function AppShell() {
  const { currentView } = useAppStore();

  return (
    <div className="flex h-screen overflow-hidden">
      <LeftSidebar />
      <main className="flex-1 overflow-y-auto">
        {currentView === "new-session" && <NewSessionPage />}
        {currentView === "session-detail" && <SessionDetailPage />}
        {currentView === "feature-board" && <FeatureBoardPage />}
        {currentView === "error-radar" && <ErrorRadarPage />}
        {currentView === "settings" && <SettingsPage />}
      </main>
      <RightPanel />
    </div>
  );
}
