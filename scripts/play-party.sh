#!/usr/bin/env bash
# Plays one party through a deployed site, the way the Party Builder does: over its Functions to the real simulator.
# Usage: scripts/play-party.sh https://<deployment>.pages.dev
set -euo pipefail

site="${1:?usage: $0 <site-url>}"
site="${site%/}"
body="$(mktemp)"
trap 'rm -f "$body"' EXIT

# Prints the HTTP status; the answer is left in $body. A sleeping simulator takes up to three minutes to wake.
call() { curl -sS -o "$body" -w '%{http_code}' --max-time 200 "$@" || true; }
fail() {
  echo "::error::$*"
  head -c 2000 "$body" || true
  echo
  exit 1
}

for attempt in 1 2 3 4 5; do
  status="$(call "$site/api/party/monsters?q=goblin&limit=5")"
  if [ "$status" = 200 ] && jq -e '.items | length > 0' "$body" >/dev/null; then break; fi
  [ "$attempt" = 5 ] && fail "The monster list answered $status."
  echo "The monster list answered $status; asking again."
  sleep "${RETRY_SECONDS:-15}"
done
echo "Monster list: $(jq -r '[.items[].name] | join(", ")' "$body")"

status="$(call "$site/api/party/spells?class=wizard&level=5")"
[ "$status" = 200 ] || fail "The spell list answered $status."
jq -e '.class == "wizard" and .allowed.prepared > 0 and (.standard.prepared | length > 0) and (.spells | length > 0)' \
  "$body" >/dev/null || fail "The spell list has an answer the page cannot show."
echo "Spell list: $(jq -r '"\(.spells | length) spells for a level \(.level) \(.class)"' "$body")"

# One hero has chosen spells, two share a class, one has a role, and the fight is asked for by its difficulty.
fight='{
  "party": [
    {"type": "build", "level": 5, "name": "Ada", "role": "tank", "genome": {"classSlug": "fighter"}},
    {"type": "build", "level": 5, "name": "Bo", "genome": {"classSlug": "rogue"}},
    {"type": "build", "level": 4, "name": "Cy", "genome": {"classSlug": "rogue"}},
    {"type": "build", "level": 5, "name": "Di", "genome": {"classSlug": "wizard"},
      "spells": [{"cantrips": ["fire-bolt"], "prepared": ["fireball", "shield"]}]}
  ],
  "challenge": {"difficulty": "moderate", "percent": 0, "shape": "mixed"},
  "runs": 50,
  "seed": 7
}'
# A new deployment's address is not known everywhere at once: Cloudflare answers for a while with a page of its own.
for attempt in 1 2 3 4 5; do
  status="$(call -X POST -H 'Content-Type: application/json' -d "$fight" "$site/api/party/simulate")"
  if [ "$status" != 404 ] || ! grep -q 'Deployment Not Found' "$body" || [ "$attempt" = 5 ]; then break; fi
  echo "The new address is not known everywhere yet; asking again."
  sleep "${RETRY_SECONDS:-15}"
done
[ "$status" = 200 ] || fail "The fight answered $status."
jq -e '
  .runs == 50
  and (.winRate.point | type == "number")
  and ([.members[] | select(.hero != null)] | length == 4)
  and ([.members[] | select(.hero != null) | (.standingRate <= .survivalRate) and (.hero.fidelity.text | length > 0)] | all)
  and (.challenge.enemies | length > 0)
  and (.difficulty.xp > 0)
' "$body" >/dev/null || fail "The fight has an answer the page cannot show."
echo "Fight: $(jq -r '"\([.challenge.enemies[] | "\(.count) \(.name)"] | join(", ")), won \(.winRate.point * 100)% of \(.runs) fights"' "$body")"
