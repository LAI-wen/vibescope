export type RiskLevel = "low" | "medium" | "high";
export type SessionStatus = "pending" | "analyzing" | "done" | "error";
export type FeatureStatus = "todo" | "in_progress" | "shipped";
export type ErrorStatus = "open" | "fixed" | "ignored";

export type ProjectStandards = {
  promptSummary: string;   // ~500 tokens, injected into hook prompt
  fullDoc: string;         // full markdown, for Settings UI + Claude Code
  generatedAt: string;     // ISO date string
  detectedStack: string[]; // e.g. ["React", "TypeScript", "Electron"]
};

export type Project = {
  id: string;
  name: string;
  repoPath?: string;
  repoUrl?: string;
  defaultBranch: string;
  claudeMdPath?: string;
  stackDetected: boolean;       // false = standards not yet generated
  standards?: ProjectStandards; // populated after generation
  createdAt: string;
};

export type Feature = {
  id: string;
  projectId: string;
  name: string;
  status: FeatureStatus;
  createdAt: string;
  shippedAt?: string;
};

export type MyTask = {
  id: string;
  text: string;
  done: boolean;
  fromAI: boolean;
};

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
  projectId: string;
  projectDir?: string;
  featureId?: string;
  featureGuess?: string;
  branch?: string;
  title: string;
  commitHash?: string;
  commitMessage?: string;
  prompt?: string;
  aiResponse?: string;
  summary: string;
  changedFiles: ChangedFile[];
  risks: RiskItem[];
  nextSteps: NextStep[];
  myNote?: string;
  myTasks?: MyTask[];
  viewedAt?: string;
  status: SessionStatus;
  createdAt: string;
  analysisNote?: string;
  tool?: string;
  durationSecs?: number;
  turns?: number;
};

export type ErrorItem = {
  id: string;
  projectId: string;
  raw: string;
  translation?: string;
  suggestion?: string;
  relatedFiles?: string[];
  status: ErrorStatus;
  createdAt: string;
  fixedAt?: string;
};

export type AppView =
  | "session-detail"
  | "feature-board"
  | "error-radar"
  | "settings";
