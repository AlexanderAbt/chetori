#!/bin/bash
# Lädt Sammel-Aufnahmen und zerschneidet sie:  tools/fetch-split.sh <batch-id> <url> [<batch-id> <url> ...]
cd "$(dirname "$0")/.."
mkdir -p tools/raw
while [ $# -ge 2 ]; do
  id="$1"; url="$2"; shift 2
  curl -s -o "tools/raw/$id.mp3" "$url" || { echo "✗ $id Download"; continue; }
  out=$(node tools/split-batch.mjs "$id" "tools/raw/$id.mp3" 2>&1)
  if echo "$out" | grep -q "gespeichert"; then echo "✓ $id"; else echo "✗ $id $(echo "$out" | head -1 | cut -c1-300)"; fi
done
