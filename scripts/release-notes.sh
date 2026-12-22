#!/usr/bin/env bash
# Usage: scripts/release-notes.sh <tag>
# Prints Markdown release notes: Conventional Commits between the previous tag and <tag>, grouped by type.
set -euo pipefail
TAG="${1:?usage: release-notes.sh <tag>}"
PREV="$(git describe --tags --abbrev=0 "$TAG^" 2>/dev/null || true)"
RANGE="${PREV:+$PREV..}$TAG"

section() { # title, regex of types
  local out
  out="$(git log "$RANGE" --no-merges -E --grep="^($2)(\([^)]+\))?!?: " --pretty='format:%s (%h)' \
    | sed -E 's/^[a-z]+(\(([^)]+)\))?!?: /\1 /; s/^\(([^)]+)\) /**\1:** /; s/^ //' || true)"
  [ -n "$out" ] && printf '### %s\n\n%s\n\n' "$1" "$(printf '%s\n' "$out" | sed 's/^/- /')"
  return 0
}

echo "## What's changed"
echo
BREAK="$(git log "$RANGE" --no-merges -E --grep='^[a-z]+(\([^)]+\))?!: |BREAKING CHANGE' --pretty='format:- %s (%h)' || true)"
[ -n "$BREAK" ] && printf '### ⚠️ Breaking changes\n\n%s\n\n' "$BREAK"
section "Features" "feat"
section "Fixes" "fix"
section "Performance" "perf"
section "Styling" "style"
section "Refactors" "refactor"
section "Build & CI" "build|ci"
section "Docs & chores" "docs|chore|test|revert"
[ -n "$PREV" ] && echo "**Full changelog:** https://github.com/${GITHUB_REPOSITORY:-ivanleopoldo/drawn}/compare/$PREV...$TAG"
exit 0
