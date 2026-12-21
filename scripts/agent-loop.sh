#!/usr/bin/env bash
set -euo pipefail

MAX_TICKETS=${1:-12}   # Safety cap so it can never spin forever
MAX_RETRIES=2
LOG_FILE="agent-loop.log"

wait_for_off_peak() {
  while true; do
    local dow hour
    dow=$(date -u +%u)
    hour=$(date -u +%-H)
    if (( dow <= 5 )) && { (( hour >= 1 && hour < 4 )) || (( hour >= 6 && hour < 10 )); }; then
      echo "⏳ DeepSeek peak hours ($(date -u +%H:%M) UTC). Sleeping 5 min..." >&2
      sleep 300
    else
      break
    fi
  done
}

pause_for_human() {
  printf "\a\n🛑 ACTION NEEDED: %s\n" "$1" > /dev/tty
  # Optional macOS desktop notification (ignored on Linux/Windows)
  command -v osascript >/dev/null && osascript -e "display notification \"$1\" with title \"Speedrun Agent Loop\"" || true
  read -rp "Fix the above, then press [Enter] to resume (or Ctrl+C to quit)... " < /dev/tty
}

run_agent() {
  wait_for_off_peak
  local agent="$1"
  local prompt="$2"
  local max_turns=35
  if [[ "$agent" == "implementer" ]]; then
    max_turns=75
  fi
  local out

  out=$(claude --agent "$agent" -p "$prompt" --max-turns "$max_turns" --output-format text)
  echo "$out" >> "$LOG_FILE"

  if echo "$out" | grep -q "NEEDS_HUMAN:"; then
    local reason
    reason=$(echo "$out" | grep "NEEDS_HUMAN:" | tail -n1 | sed 's/.*NEEDS_HUMAN:[[:space:]]*//')
    pause_for_human "$reason"
    out=$(claude --agent "$agent" -p "$prompt" --max-turns "$max_turns" --output-format text)
    echo "$out" >> "$LOG_FILE"
  fi

  echo "$out"
}

for t in $(seq 1 "$MAX_TICKETS"); do
  git checkout main && git pull origin main

  echo "━━━ Run $t/$MAX_TICKETS: Architect ━━━"
  ARCH_OUT=$(run_agent architect "Create the next atomic GitHub issue for Speedrun Fit Check.")

  if echo "$ARCH_OUT" | grep -q "ALL_MILESTONES_COMPLETE"; then
    echo "🎉 All milestones in ARCHITECTURE.md are complete!"
    exit 0
  fi

  ISSUE_NUM=$(echo "$ARCH_OUT" | grep -oE 'ISSUE_NUMBER=[0-9]+' | tail -n1 | cut -d= -f2 || true)
  if [[ -z "$ISSUE_NUM" ]]; then
    pause_for_human "Architect didn't output ISSUE_NUMBER or ALL_MILESTONES_COMPLETE. Check $LOG_FILE."
    continue
  fi

  ISSUE_TITLE=$(gh issue view "$ISSUE_NUM" --json title -q .title)
  echo "▶ Ticket #$ISSUE_NUM: $ISSUE_TITLE"
  git checkout -b "feat/issue-$ISSUE_NUM"

  run_agent implementer "Implement GitHub issue #$ISSUE_NUM. Read it via 'gh issue view $ISSUE_NUM'." >/dev/null

  git add -A
  if git diff --cached --quiet; then
    pause_for_human "Implementer made no file changes for #$ISSUE_NUM. Check $LOG_FILE."
    git checkout main && git branch -D "feat/issue-$ISSUE_NUM"
    continue
  fi

  git commit -m "$ISSUE_TITLE"
  git push -u origin "feat/issue-$ISSUE_NUM"
  PR_NUM=$(gh pr create --title "$ISSUE_TITLE" --body "Closes #$ISSUE_NUM" | grep -oE '[0-9]+$')

  MERGED=false
  for i in $(seq 1 "$MAX_RETRIES"); do
    echo "▶ Reviewer (pass $i) on PR #$PR_NUM..."
    REV_OUT=$(run_agent reviewer "Review PR #$PR_NUM against issue #$ISSUE_NUM.")
    if echo "$REV_OUT" | grep -q "VERDICT=APPROVED"; then
      gh pr merge "$PR_NUM" --squash --delete-branch
      git checkout main && git pull origin main
      echo "✅ Merged PR #$PR_NUM and refreshed main."
      MERGED=true
      break
    fi

    echo "▶ Addressing review comments..."
    run_agent implementer "Address all review comments on PR #$PR_NUM for issue #$ISSUE_NUM." >/dev/null
    git add -A
    if ! git diff --cached --quiet; then
      git commit -m "fix: address review feedback on #$ISSUE_NUM" && git push
    fi
  done

  if [[ "$MERGED" == false ]]; then
    pause_for_human "PR #$PR_NUM failed review after $MAX_RETRIES passes. Merge or fix manually."
    git checkout main && git pull origin main
  fi

  sleep 5
done