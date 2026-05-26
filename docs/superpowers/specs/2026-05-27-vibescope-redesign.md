# VibeScope Redesign Spec

## 一句話定位

給使用 Claude Code 開發的人，自動記錄每次 AI coding session，整理成可視化的進度儀表板。

## 目標使用者

使用 Claude Code / Cursor 開發 side project 的獨立開發者與學生。
核心價值：讓「AI 幫我改了什麼」從混亂變成可追蹤。

---

## 資料模型

### Project
```ts
type Project = {
  id: string
  name: string
  repoUrl?: string          // github.com/user/repo
  defaultBranch: string     // "main"
  claudeMdPath?: string     // 讀取 CLAUDE.md 的本地路徑
  createdAt: string
}
```

### Feature
```ts
type Feature = {
  id: string
  projectId: string
  name: string
  status: "todo" | "in_progress" | "shipped"
  createdAt: string
}
```

### Session
```ts
type Session = {
  id: string
  projectId: string
  featureId?: string          // AI 自動或手動歸類
  commitHash: string
  commitMessage: string       // 也作為 session title
  summary: string             // claude --print 產生
  changedFiles: ChangedFile[]
  risks: RiskItem[]
  nextSteps: NextStep[]
  status: "analyzing" | "done" | "error"
  createdAt: string
  // 注意：不存 raw diff，diff 留在 git
}
```

### ErrorItem
```ts
type ErrorItem = {
  id: string
  projectId: string
  raw: string               // 原始 error message
  translation?: string      // claude --print 翻譯成人話
  suggestion?: string       // 修法建議
  relatedFiles?: string[]
  status: "open" | "fixed" | "ignored"
  createdAt: string
  fixedAt?: string
}
```

### ChangedFile / RiskItem / NextStep
（延續現有型別，不變）

---

## 系統架構

### 資料儲存
- **IndexedDB**（取代 localStorage，容量大、不會爆）
- 使用 `idb` 套件包裝
- 所有資料存本機，不上 cloud

### Claude Code 自動捕捉
兩個 hook，互補覆蓋：

**Hook 1：`PostToolUse`（~/.claude/settings.json）**
```json
{
  "hooks": {
    "PostToolUse": [{
      "matcher": "Bash",
      "hooks": [{
        "type": "command",
        "command": "~/.vibescope/hooks/post-tool-use.sh"
      }]
    }]
  }
}
```
腳本偵測 `git commit` 指令 → 背景執行分析 → 寫入 queue。

**Hook 2：`.git/hooks/post-commit`（每個專案）**
```bash
#!/bin/bash
~/.vibescope/hooks/post-commit.sh &
```
一鍵安裝指令從 Settings > Hook Setup 複製。

### Hook 腳本流程
```bash
#!/bin/bash
# post-commit.sh
PROJECT_DIR=$(git rev-parse --show-toplevel)
COMMIT_HASH=$(git rev-parse HEAD)
COMMIT_MSG=$(git log -1 --pretty=%B)
DIFF=$(git diff HEAD~1 2>/dev/null || git show HEAD)
FEATURE_LIST=$(cat ~/.vibescope/projects/current-features.json 2>/dev/null || echo "[]")

# claude --print 分析（非同步，不 block）
ANALYSIS=$(echo "
專案 feature 清單: $FEATURE_LIST

剛才的 commit:
message: $COMMIT_MSG
diff: $DIFF

請輸出 JSON：
{
  featureId: string | null,  // 歸類到哪個 feature（用 feature name 對應）
  summary: string,
  changedFiles: [{path, changeType, riskLevel}],
  risks: [{title, severity, reason}],
  nextSteps: [{id, text, done: false}]
}
只輸出 JSON。" | claude --print 2>/dev/null)

# 寫入 queue
QUEUE_FILE=~/.vibescope/queue/${COMMIT_HASH}.json
echo "{
  \"commitHash\": \"$COMMIT_HASH\",
  \"commitMessage\": \"$COMMIT_MSG\",
  \"projectDir\": \"$PROJECT_DIR\",
  \"analysis\": $ANALYSIS,
  \"createdAt\": \"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"
}" > "$QUEUE_FILE"
```

### VibeScope 讀取 Queue
- App 啟動時掃 `~/.vibescope/queue/`
- 讀取新 JSON → 寫入 IndexedDB → 刪除 queue 檔
- 透過一個輕量 Node server（隨 `npm run dev` 一起啟動，`concurrently`）提供 `/api/queue` endpoint

---

## 頁面與功能

### Layout（三欄固定）
```
Left Sidebar 220px | Main Content flex-1 | Right Panel 280px
```

**Left Sidebar**
- Logo + 狀態指示燈（hook 是否 active）
- Project 切換下拉選單
- `+ New session`（手動建立，保留）
- Session 列表：commit message / 時間 / feature tag / 狀態
- 底部導航：Features / Error Radar / Settings

**Right Panel**
- Session Detail 時：Next Steps checklist
- Feature Board 時：Velocity stats + Recent Activity
- Error Radar 時：Error stats（Open / Fixed / Avg time to fix / Most-touched files）
- Settings 時：Tips（hook 說明 + 隱私說明）

---

### 頁面 1：Session Detail（預設）

點擊 session 後顯示。

**Header**
- Commit message（大標題，Syne font）
- Commit hash（可點擊 → GitHub）/ 時間 / Feature tag

**Cards Grid（2欄）**
- Summary（跨全欄，有 teal glow）
- Changed Files（左欄）
- Risk Radar（右欄）
- Next Steps（跨全欄）

Changed Files：顯示 new/mod/del icon + 路徑 + 風險 badge
Risk Radar：左邊框顏色對應風險等級，人話解釋
Next Steps：右側 panel，有 progress bar，勾選動畫

---

### 頁面 2：Feature Board

Kanban，三欄：**Todo / In Progress / Shipped**

**Feature Card 顯示**
- Feature 名稱
- Session 數量（圓圈頭像堆疊）
- 最後活動時間
- 進度條（session 數量推算）

**右側 Panel**
- 整體進度百分比
- In Progress：X features / Y sessions
- Velocity（最近 7 天）：N sessions / M features shipped
- Recent Activity：最近 5 個 sessions

**操作**
- `+ Add feature` 按鈕
- 卡片拖拉換欄位（drag-and-drop）
- 點擊 feature → 展開看所有關聯 sessions

---

### 頁面 3：Error Radar

**頂部：Paste 區域**
- 大文字框 + `Translate` 按鈕
- 說明文字：「Stays on this machine. Goes to Claude Haiku for translation only.」

**中間：Error 列表 + 詳情**
- 左側：Open / Fixed / All tabs + error cards
- 右側：選中 error 的詳情
  - 原始 error（monospace）
  - IN PLAIN ENGLISH 翻譯
  - 相關檔案
  - 建議修法
  - Mark as Fixed 按鈕

**右側 Panel**
- Open 數量
- Fixed this week
- Avg time to fix
- Most-touched files

---

### 頁面 4：Settings

**Tab 1：Project**
- Project name
- GitHub repository URL（選填）
- Default branch
- CLAUDE.md 唯讀預覽（"Read-only preview · used to give AI sessions context"）+ Open file 連結

**Tab 2：Hook Setup**
- Hook 安裝狀態（已安裝 / 未安裝，自動偵測）
- PostToolUse hook 安裝指令（一鍵複製）
- git post-commit hook 安裝指令（一鍵複製）
- Queue 路徑顯示（`~/.vibescope/queue/`）

---

## 視覺規格

**顏色**
- 背景：`#090909`
- 卡片：`rgba(255,255,255,0.03)` + `border: rgba(255,255,255,0.07)`
- 主色：Electric Teal `#00e5cc`（CTA、active state、logo、glow）
- 風險：`#ef4444`（high）/ `#f59e0b`（medium）/ `#10b981`（low）
- 文字：`#e8e8e8`（主）/ `#71717a`（次）/ `#3f3f46`（placeholder）

**字型**
- 品牌 / 標題：Syne（Google Fonts）
- 程式碼 / 路徑：JetBrains Mono（Google Fonts）
- 內文：Plus Jakarta Sans（Google Fonts）

**質感**
- Scan-line overlay（`#root::before`，已實作）
- Hairline borders（1px）
- Framer Motion stagger reveals on data load
- Teal glow on Summary card（`box-shadow: 0 0 30px -10px rgba(0,229,204,0.15)`）

---

## 不在這版範圍

- Session Replay Timeline（移出 roadmap）
- Project Memory 獨立功能（直接用 CLAUDE.md 取代）
- Team Collaboration
- Mobile App
- Architecture Graph

---

## Phase 分工

### Phase 1a — 基礎架構（先做）
- 換 IndexedDB（idb）
- 本地 queue server（concurrently + express）
- PostToolUse hook 腳本
- post-commit hook 腳本
- App 啟動時讀取 queue

### Phase 1b — 核心 UI 重做
- 三欄 layout
- 新 Session Detail（含右側 Next Steps panel）
- Feature Board（Kanban）
- Settings 頁（含 CLAUDE.md 預覽 + Hook Setup tab）

### Phase 2 — Error Radar
- Paste 介面
- `claude --print` 翻譯
- Open / Fixed 追蹤
- Stats panel
