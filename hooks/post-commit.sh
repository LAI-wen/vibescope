#!/bin/bash
set -e

PROJECT_DIR=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
COMMIT_HASH=$(git rev-parse HEAD)
COMMIT_MSG=$(git log -1 --pretty=%B)
DIFF=$(git diff HEAD~1 2>/dev/null || git show HEAD --stat)
FEATURE_LIST=$(cat ~/.vibescope/projects/current-features.json 2>/dev/null || echo "[]")

ANALYSIS=$(printf 'feature list: %s\ncommit message: %s\ndiff:\n%s\n\nOutput ONLY valid JSON:\n{"featureId":null,"summary":"string","changedFiles":[{"path":"string","changeType":"created|modified|deleted","riskLevel":"low|medium|high"}],"risks":[{"title":"string","severity":"low|medium|high","reason":"string"}],"nextSteps":[{"text":"string"}]}' \
  "$FEATURE_LIST" "$COMMIT_MSG" "$DIFF" | claude --print 2>/dev/null)

[ -z "$ANALYSIS" ] && exit 0

mkdir -p ~/.vibescope/queue
ESCAPED_MSG=$(echo "$COMMIT_MSG" | python3 -c "import json,sys; print(json.dumps(sys.stdin.read().strip()))")
cat > ~/.vibescope/queue/${COMMIT_HASH}.json << VIBESCOPE_END
{"commitHash":"$COMMIT_HASH","commitMessage":$ESCAPED_MSG,"projectDir":"$PROJECT_DIR","analysis":$ANALYSIS,"createdAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
VIBESCOPE_END
