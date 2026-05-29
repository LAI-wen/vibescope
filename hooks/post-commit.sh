#!/bin/bash
set -e

# Require python3
if ! command -v python3 > /dev/null 2>&1; then
  echo "VibeScope: python3 not found — skipping session capture" >&2
  exit 0
fi

PROJECT_DIR=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
COMMIT_HASH=$(git rev-parse HEAD)
COMMIT_MSG=$(git log -1 --pretty=%B)
BRANCH=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")
DIFF=$(git diff HEAD~1 2>/dev/null || git show HEAD --stat)
FEATURE_LIST=$(cat ~/.vibescope/projects/current-features.json 2>/dev/null || echo "[]")

# Optional Claude Code metadata (set by the tool when it triggers the commit)
VS_TOOL="${CLAUDE_TOOL:-}"
VS_DURATION="${CLAUDE_DURATION:-}"
VS_TURNS="${CLAUDE_TURNS:-}"

# Cap diff at 12 KB to stay well within env var limits
DIFF_CAPPED=$(printf '%s' "$DIFF" | head -c 12288)

RAW_ANALYSIS=$(printf 'You are analysing a git commit for a dev-tracking app.\n\nFeature list (JSON array of {id, name}): %s\nCommit message: %s\nDiff:\n%s\n\nTask:\n1. Write a 2-3 sentence summary of what changed and why.\n2. List every changed file with its changeType and riskLevel.\n3. List any risks.\n4. List concrete next steps.\n5. Feature assignment: if the commit clearly belongs to one of the features above, set featureId to that feature'"'"'s id. If it probably belongs to one but you are not fully confident, set featureId to null and featureGuess to that feature'"'"'s name. If no match, both null.\n\nOutput ONLY valid JSON (no markdown fences):\n{"featureId":null,"featureGuess":null,"summary":"string","changedFiles":[{"path":"string","changeType":"created|modified|deleted","riskLevel":"low|medium|high"}],"risks":[{"title":"string","severity":"low|medium|high","reason":"string"}],"nextSteps":[{"text":"string"}]}' \
  "$FEATURE_LIST" "$COMMIT_MSG" "$DIFF_CAPPED" | claude --print 2>/dev/null)

# Use Python for all JSON writing — avoids bash heredoc variable expansion bugs
# and the pipe+heredoc stdin conflict when parsing Claude's output.
_VS_HASH="$COMMIT_HASH" \
_VS_MSG="$COMMIT_MSG" \
_VS_DIR="$PROJECT_DIR" \
_VS_BRANCH="$BRANCH" \
_VS_RAW="$RAW_ANALYSIS" \
_VS_TOOL="$VS_TOOL" \
_VS_DURATION="$VS_DURATION" \
_VS_TURNS="$VS_TURNS" \
python3 <<'PY' || true
import os, json, datetime

hash_    = os.environ['_VS_HASH']
msg      = os.environ['_VS_MSG']
dir_     = os.environ['_VS_DIR']
branch   = os.environ.get('_VS_BRANCH', '') or None
raw      = os.environ.get('_VS_RAW', '').strip()
tool     = os.environ.get('_VS_TOOL', '').strip() or None
duration = os.environ.get('_VS_DURATION', '').strip()
turns    = os.environ.get('_VS_TURNS', '').strip()
created  = datetime.datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')
queue    = os.path.expanduser('~/.vibescope/queue')
log_path = os.path.expanduser('~/.vibescope/hook.log')
os.makedirs(queue, exist_ok=True)
out      = os.path.join(queue, hash_ + '.json')

def log_err(text):
    with open(log_path, 'a') as f:
        f.write(f'[{created}] {text}\n')

def write(data):
    with open(out, 'w') as f:
        json.dump(data, f)

def extract_json(s):
    decoder = json.JSONDecoder()
    for i, c in enumerate(s):
        if c == '{':
            try:
                obj, _ = decoder.raw_decode(s, i)
                return obj
            except json.JSONDecodeError:
                continue
    return None

base = {'commitHash': hash_, 'commitMessage': msg, 'projectDir': dir_, 'createdAt': created}
if branch:
    base['branch'] = branch
if tool:
    base['tool'] = tool
try:
    if duration:
        base['durationSecs'] = float(duration)
    if turns:
        base['turns'] = int(turns)
except (ValueError, TypeError) as e:
    log_err(f'Failed to parse session metadata (duration={duration!r} turns={turns!r}): {e}')

if not raw:
    write({**base, 'status': 'pending',
           'analysisNote': 'Claude was out of quota when this commit landed. Click Fill now after quota resets.'})
else:
    analysis = extract_json(raw)
    if analysis is None:
        log_err(f'JSON parse failed for {hash_[:7]}. raw[:300]={raw[:300]!r}')

    if analysis:
        write({**base, 'status': 'done', 'analysis': analysis})
    else:
        write({**base, 'status': 'pending', 'analysisNote': raw[:500]})
PY

# Always notify — runs regardless of which branch Python took
curl -s -X POST http://localhost:3333/notify --max-time 2 > /dev/null 2>&1 || true
