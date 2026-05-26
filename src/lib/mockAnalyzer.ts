import type { AnalysisResult } from "../types/session";

export async function mockAnalyzeSession(_data: {
  prompt: string;
  aiResponse: string;
  diff: string;
}): Promise<AnalysisResult> {
  await new Promise((r) => setTimeout(r, 1400));

  return {
    summary:
      "新增雙欄 Layout Block，支援巢狀拖曳功能。修改了全域的 drag/drop handler 以允許 column 內的子元件互相移動，同時加入防止 layout block 拖入自身的遞迴保護邏輯。BaseBlock 抽象層同步更新以支援新的 container 型別。",
    changedFiles: [
      {
        path: "src/components/LayoutBlock.jsx",
        changeType: "created",
        riskLevel: "medium",
      },
      {
        path: "src/App.jsx",
        changeType: "modified",
        riskLevel: "high",
      },
      {
        path: "src/components/BaseBlock.jsx",
        changeType: "modified",
        riskLevel: "low",
      },
      {
        path: "src/styles.css",
        changeType: "modified",
        riskLevel: "low",
      },
    ],
    risks: [
      {
        title: "可能發生 infinite nesting",
        severity: "high",
        reason:
          "若 layout block 可拖入自己的 column，資料結構會產生遞迴，導致 render loop 並崩潰。需要在 drop handler 中明確檢查 block ID。",
      },
      {
        title: "drag/drop state 同步問題",
        severity: "medium",
        reason:
          "多個 column 共享 global drag handler，快速連續拖曳可能導致 state 不一致，特別是在 React StrictMode 下。",
      },
    ],
    nextSteps: [
      {
        id: "1",
        text: "測試 layout block 無法拖入自身的 column（recursion guard）",
        done: false,
      },
      {
        id: "2",
        text: "測試 Timer block 能從 column 拖回 top-level canvas",
        done: false,
      },
      { id: "3", text: "補上 empty column placeholder UI", done: false },
      { id: "4", text: "加入 column resize handle", done: false },
      { id: "5", text: "補上 mobile RWD 樣式", done: false },
      { id: "6", text: "commit 目前版本並建立 feature branch", done: false },
    ],
  };
}
