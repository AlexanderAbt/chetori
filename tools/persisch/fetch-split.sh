#!/bin/bash
# Lädt Sammel-Aufnahmen und zerschneidet sie:  tools/persisch/fetch-split.sh <batch-id> <url> [<batch-id> <url> ...]
cd "$(dirname "$0")/../.."
mkdir -p tools/persisch/raw
while [ $# -ge 2 ]; do
  id="$1"; url="$2"; shift 2
  curl -s -o "tools/persisch/raw/$id.mp3" "$url" || { echo "✗ $id Download"; continue; }
  out=$(npx tsx tools/persisch/split-batch.mjs "$id" "tools/persisch/raw/$id.mp3" 2>&1)
  if echo "$out" | grep -q "gespeichert"; then echo "✓ $id"; else echo "✗ $id $(echo "$out" | head -1 | cut -c1-300)"; fi
done
