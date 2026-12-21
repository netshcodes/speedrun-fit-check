#!/usr/bin/env bash
set -euo pipefail

MAX_TICKETS=${1:-3}   # Run 3 tickets by default: ./scripts/agent-loop.sh 5
MAX_RETRIES=2

pause_for_human() {
  printf "\a\n🛑 ACTION NEEDED: %s\n" "$1" > /dev/tty
  read -rp "Fix the above, then press [Enter] to resume (or Ctrl+C to quit)... " < /dev/tty
}

wait_for_off_peak() {
  while true; do
    local dow hour
    dow=$(date -u +%u)   # 1=Mon ... 5=Fri, 6=Sat, 7=Sun (UTC)
    hour=$(date -u +%-H) # 0..23 (UTC)

    # Peak = Mon-Fri, 01:00-03:59 UTC or 06:00-09:59 UTC
    if (( dow <= 5 )) && { (( hour >= 1 && hour < 4 )) || (( hour >= 6 && hour < 10 )); }; then
      echo "⏳ DeepSeek peak hours ($(date -u +%H:%M) UTC). Sleeping 5 min until off-peak..."
      sleep 300
    else
      break
    fi
  done
}

run_agent() {
  wait_for_off_peak
  local agent="$1"
  local prompt="$2"
  local out
  out=$(claude --agent "$agent" -p "$prompt" --max-turns 35 --output-format text)
  echo "$out"

  if echo "$out" | grep -q "NEEDS_HUMAN:"; then
    local reason
    reason=$(echo "$out" | grep "NEEDS_HUMAN:" | tail -n1 | sed 's/.*NEEDS_HUMAN:[[:space:]]*//')
    pause_for_human "$reason"
    # Re-run the same step once you've resolved the blocker
    out=$(claude --agent "$agent" -p "$prompt" --max-turns 35 --output-format text)
    echo "$out"
  fi
}

for t in $(seq 1 "$MAX_TICKETS"); do
  git checkout main && git pull origin main

  echo "━━━ Ticket $t/$MAX_TICKETS: Architect ━━━"
  ARCH_OUT=$(run_agent architect "Create the next atomic GitHub issue for Speedrun Fit Check.")
  ISSUE_NUM=$(echo "$ARCH_OUT" | grep -oE 'ISSUE_NUMBER=[0-9]+' | tail -n1 | cut -d= -f2 || true)

  if [[ -z "$ISSUE_NUM" ]]; then
    pause_for_human "Architect didn't output ISSUE_NUMBER (maybe all milestones are done)."
    break
  fi

  ISSUE_TITLE=$(gh issue view "$ISSUE_NUM" --json title -q .title)
  echo "▶ Working on #$ISSUE_NUM: $ISSUE_TITLE"
  git checkout -b "feat/issue-$ISSUE_NUM"

  run_agent implementer "Implement GitHub issue #$ISSUE_NUM. Read it via 'gh issue view $ISSUE_NUM'."

  git add -A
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
      echo "✅ Merged PR #$PR_NUM."
      MERGED=true
      break
    fi

    echo "▶ Addressing review comments..."
    run_agent implementer "Address all review comments on PR #$PR_NUM for issue #$ISSUE_NUM."
    git add -A && git commit -m "fix: address review feedback on #$ISSUE_NUM" && git push
  done

  if [[ "$MERGED" == false ]]; then
    pause_for_human "PR #$PR_NUM failed review after $MAX_RETRIES passes. Merge or fix it manually."
    git checkout main && git pull origin main
  fi
done