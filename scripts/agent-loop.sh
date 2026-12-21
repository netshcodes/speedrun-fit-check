#!/usr/bin/env bash
set -euo pipefail

MAX_RETRIES=2

# Always start fresh on main
git checkout main && git pull origin main

# 1. Architect creates the next ticket
echo "▶ Architect: creating next ticket..."
ARCH_OUT=$(claude --agent architect -p "Create the next atomic GitHub issue for Speedrun Fit Check.")
ISSUE_NUM=$(echo "$ARCH_OUT" | grep -oE 'ISSUE_NUMBER=[0-9]+' | tail -n1 | cut -d= -f2)
ISSUE_TITLE=$(gh issue view "$ISSUE_NUM" --json title -q .title)

echo "▶ Ticket #$ISSUE_NUM: $ISSUE_TITLE"
git checkout -b "feat/issue-$ISSUE_NUM"

# 2. Implementer builds it (no git commits)
claude --agent implementer -p "Implement GitHub issue #$ISSUE_NUM. Read it via 'gh issue view $ISSUE_NUM'."

# 3. You (script) commit & open PR under your git identity
git add -A
git commit -m "$ISSUE_TITLE"
git push -u origin "feat/issue-$ISSUE_NUM"
PR_NUM=$(gh pr create --title "$ISSUE_TITLE" --body "Closes #$ISSUE_NUM" | grep -oE '[0-9]+$')

# 4. Review -> Fix loop (capped at MAX_RETRIES)
for i in $(seq 1 $MAX_RETRIES); do
  echo "▶ Reviewer (pass $i): checking PR #$PR_NUM..."
  REV_OUT=$(claude --agent reviewer -p "Review PR #$PR_NUM against issue #$ISSUE_NUM.")
  if echo "$REV_OUT" | grep -q "VERDICT=APPROVED"; then
    gh pr merge "$PR_NUM" --squash --delete-branch
    git checkout main && git pull origin main
    echo "✅ Merged PR #$PR_NUM and refreshed main."
    exit 0
  fi

  echo "▶ Changes requested. Re-running Implementer..."
  claude --agent implementer -p "Address all review comments on PR #$PR_NUM for issue #$ISSUE_NUM."
  git add -A && git commit -m "fix: address review feedback on #$ISSUE_NUM" && git push
done

echo "⚠️ PR #$PR_NUM needs manual look after $MAX_RETRIES review passes."
exit 1