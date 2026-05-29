export {};

declare global {
  interface Window {
    electronAPI?: {
      notifyOS: (title: string, body: string) => Promise<void>;
      pickFolder: () => Promise<string | null>;
      getPort: () => Promise<number>;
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
      }) => void;
      onNavigate: (cb: (sessionId: string) => void) => () => void;
      setUnreadCount: (count: number) => void;
    };
  }
}
