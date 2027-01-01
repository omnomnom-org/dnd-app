#!/usr/bin/env bash
# Keeps the page's copy of the simulator's standard characters, which standard-builds.spec.ts compares with CLASSES.
# Usage: scripts/sync-standard-builds.sh [commit]   takes a new copy, of the simulator's main or of that commit
#        scripts/sync-standard-builds.sh --check    says whether the copy is still equal to the simulator's main
# STANDARD_BUILDS_URL: read the file from there instead, for example file:///path/to/standard-builds.json
set -euo pipefail

cd "$(dirname "$0")/.."
repo=omnomnom-org/dnd-app-sim
copy=src/app/core/party/standard-builds.json
from=src/app/core/party/standard-builds.commit
new="$(mktemp)"
trap 'rm -f "$new"' EXIT

fail() {
  echo "::error::$*"
  exit 1
}

# The simulator's file at a commit or a branch, into $new.
fetch() {
  local url="${STANDARD_BUILDS_URL:-https://raw.githubusercontent.com/$repo/$1/docs/api/standard-builds.json}"
  curl -sSfL --max-time 60 -o "$new" "$url" || fail "Could not read $url"
}

if [ "${1:-}" = --check ]; then
  fetch main
  cmp -s "$new" "$copy" ||
    fail "$copy is not the simulator's main: run scripts/sync-standard-builds.sh, then the tests."
  echo "$copy is equal to the simulator's main."
else
  commit="${1:-$(git ls-remote "https://github.com/$repo" refs/heads/main | cut -f1)}"
  [[ "$commit" =~ ^[0-9a-f]{40}$ ]] || fail "Not a full commit id: '$commit'"
  fetch "$commit"
  cp "$new" "$copy"
  echo "$commit" >"$from"
  echo "$copy is the simulator's at $commit."
fi
