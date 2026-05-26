export type RiskLevel = "low" | "medium" | "high";
export type SessionStatus = "analyzing" | "done" | "error";

export type ChangedFile = {
  path: string;
  changeType: "created" | "modified" | "deleted";
  riskLevel: RiskLevel;
};

export type RiskItem = {
  title: string;
  severity: RiskLevel;
  reason: string;
};

export type NextStep = {
  id: string;
  text: string;
  done: boolean;
};

export type AnalysisResult = {
  summary: string;
  changedFiles: ChangedFile[];
  risks: RiskItem[];
  nextSteps: NextStep[];
};

export type Session = {
  id: string;
  title: string;
  prompt: string;
  aiResponse: string;
  diff: string;
  status: SessionStatus;
  result?: AnalysisResult;
  createdAt: string;
};

export type AppView = "new-session" | "session-detail";
