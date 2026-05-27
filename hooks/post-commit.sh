#!/bin/bash
set -e

PROJECT_DIR=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
COMMIT_HASH=$(git rev-parse HEAD)
COMMIT_MSG=$(git log -1 --pretty=%B)
DIFF=$(git diff HEAD~1 2>/dev/null || git show HEAD --stat)
FEATURE_LIST=$(cat ~/.vibescope/projects/current-features.json 2>/dev/null || echo "[]")

RAW_ANALYSIS=$(printf 'You are analysing a git commit for a dev-tracking app.\n\nFeature list (JSON array of {id, name}): %s\nCommit message: %s\nDiff:\n%s\n\nTask:\n1. Write a 2-3 sentence summary of what changed and why.\n2. List every changed file with its changeType and riskLevel.\n3. List any risks.\n4. List concrete next steps.\n5. Feature assignment: if the commit clearly belongs to one of the features above, set featureId to that feature'"'"'s id. If it probably belongs to one but you are not fully confident, set featureId to null and featureGuess to that feature'"'"'s name. If no match, both null.\n\nOutput ONLY valid JSON (no markdown fences):\n{"featureId":null,"featureGuess":null,"summary":"string","changedFiles":[{"path":"string","changeType":"created|modified|deleted","riskLevel":"low|medium|high"}],"risks":[{"title":"string","severity":"low|medium|high","reason":"string"}],"nextSteps":[{"text":"string"}]}' \
  "$FEATURE_LIST" "$COMMIT_MSG" "$DIFF" | claude --print 2>/dev/null)

if [ -z "$RAW_ANALYSIS" ]; then
    mkdir -p ~/.vibescope/queue
    ESCAPED_MSG=$(echo "$COMMIT_MSG" | python3 -c "import json,sys; print(json.dumps(sys.stdin.read().strip()))")
    ESCAPED_NOTE=$(python3 -c "import json; print(json.dumps('Claude was out of quota when this commit landed. Click Fill now after quota resets.'))")
    cat > ~/.vibescope/queue/${COMMIT_HASH}.json << VIBESCOPE_END
{"commitHash":"$COMMIT_HASH","commitMessage":$ESCAPED_MSG,"projectDir":"$PROJECT_DIR","status":"pending","analysisNote":$ESCAPED_NOTE,"createdAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
VIBESCOPE_END
    curl -s -X POST http://localhost:3333/notify --max-time 2 > /dev/null 2>&1 || true
    exit 0
fi

# Try to strip markdown code fences and extract the JSON object
PARSED=$(echo "$RAW_ANALYSIS" | python3 - <<'PY'
import sys, re, json
text = sys.stdin.read().strip()
m = re.search(r'\{.*\}', text, re.DOTALL)
if m:
    try:
        obj = json.loads(m.group(0))
        print(json.dumps(obj), end='')
    except Exception:
        pass
PY
)

if [ -z "$PARSED" ]; then
  # Couldn't parse analysis (e.g. Claude error or non-JSON reply). Write a pending entry with a short note.
  mkdir -p ~/.vibescope/queue
  ESCAPED_MSG=$(echo "$COMMIT_MSG" | python3 -c "import json,sys; print(json.dumps(sys.stdin.read().strip()))")
  ESCAPED_NOTE=$(printf '%s' "$RAW_ANALYSIS" | python3 -c "import json,sys; print(json.dumps(sys.stdin.read().strip()[:1000]))")
  cat > ~/.vibescope/queue/${COMMIT_HASH}.json << VIBESCOPE_END
{"commitHash":"$COMMIT_HASH","commitMessage":$ESCAPED_MSG,"projectDir":"$PROJECT_DIR","status":"pending","analysisNote":$ESCAPED_NOTE,"createdAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
VIBESCOPE_END
  curl -s -X POST http://localhost:3333/notify --max-time 2 > /dev/null 2>&1 || true
  exit 0
fi

ANALYSIS=$PARSED

mkdir -p ~/.vibescope/queue
ESCAPED_MSG=$(echo "$COMMIT_MSG" | python3 -c "import json,sys; print(json.dumps(sys.stdin.read().strip()))")
cat > ~/.vibescope/queue/${COMMIT_HASH}.json << VIBESCOPE_END
{"commitHash":"$COMMIT_HASH","commitMessage":$ESCAPED_MSG,"projectDir":"$PROJECT_DIR","status":"done","analysis":$ANALYSIS,"createdAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
VIBESCOPE_END

# Notify queue server to drain immediately (best-effort)
curl -s -X POST http://localhost:3333/notify --max-time 2 > /dev/null 2>&1 || true
