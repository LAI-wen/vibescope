#!/bin/bash
# Install path: add to ~/.claude/settings.json PostToolUse → Bash matcher
[ "$CLAUDE_TOOL_NAME" = "Bash" ] || exit 0
echo "$CLAUDE_TOOL_INPUT" | grep -q "git commit" || exit 0

PROJECT_DIR=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$PROJECT_DIR" && bash ~/.vibescope/hooks/post-commit.sh &
