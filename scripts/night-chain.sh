#!/usr/bin/env bash
# Autonomous overnight chain: waits for current bulk-import to finish, then runs
# pipeline, expands import to all observed BSL species, runs pipeline again,
# writes a summary file.
#
# Run with: nohup bash scripts/night-chain.sh > /tmp/night-chain.log 2>&1 &

set -euo pipefail

cd "$(dirname "$0")/.."
APP=$(pwd)
LOG=/tmp/night-chain.log
SUMMARY=/tmp/morning-summary.txt

log() { echo "[$(date -Iseconds)] $*"; }

log "=== night-chain start ==="
log "App dir: $APP"

# Phase 1 skipped — original import was killed by its own timeout, but it left
# 326 stubs in the vault. Proceed straight to building the DB with those.
log "Phase 1 skipped — original import already killed; proceeding with current vault state"

# Phase 2 — first pipeline build with whatever stubs we have so far
log ""
log "Phase 2: npm run pipeline (initial)"
npm run pipeline 2>&1 | tail -8
log ""
log "Initial stats:"
npm run stats 2>&1 | head -30

# Phase 3 — expanded import (env vars set inline; script reads them)
log ""
log "Phase 3: expanded bulk-import (LIMIT_PLANTS=2000, LIMIT_FUNGI=500)"
LIMIT_PLANTS=2000 LIMIT_FUNGI=500 node scripts/bulk-import-inat.mjs 2>&1 | tail -20

# Phase 4 — final pipeline build
log ""
log "Phase 4: npm run pipeline (final)"
npm run pipeline 2>&1 | tail -8

# Final summary
log ""
log "=== morning summary ==="
{
  echo "=== Plant App — Morning Summary ==="
  echo "Generated: $(date -Iseconds)"
  echo ""
  npm run stats 2>&1
  echo ""
  echo "=== Vault folder counts ==="
  for d in Arbres Arbustes Plantes Champignons Fougeres-Mousses; do
    full="$HOME/Documents/obsidian-vault/Plantes-Bas-St-Laurent/$d"
    if [ -d "$full" ]; then
      count=$(find "$full" -name '*.md' -not -name '_*' | wc -l)
      echo "  $d: $count"
    fi
  done
  echo ""
  echo "=== App ready to view ==="
  echo "  cd /home/rene/1688/plant-app"
  echo "  npm run dev"
  echo "  → http://localhost:5173"
} > "$SUMMARY"

log "Summary written to $SUMMARY"
log "=== night-chain done ==="
cat "$SUMMARY"
