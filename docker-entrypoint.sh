#!/bin/sh
set -eu

WORKFLOW_DIR="${N8N_WORKFLOW_IMPORT_DIR:-/workflows/linkedin}"
WORKFLOW_HASH_FILE="${N8N_WORKFLOW_IMPORT_HASH_FILE:-/home/node/.n8n/.linkedin-workflows.sha256}"

echo "Starting n8n so its database migrations can complete..."
n8n start &
N8N_PID=$!

attempt=0
until wget -q -O /dev/null http://127.0.0.1:5678/healthz; do
  if ! kill -0 "$N8N_PID" 2>/dev/null; then
    wait "$N8N_PID"
    exit 1
  fi
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 120 ]; then
    echo "Timed out waiting for n8n to become healthy"
    kill "$N8N_PID" 2>/dev/null || true
    exit 1
  fi
  sleep 1
done

node /migrations/ensure-data-tables.js

if [ -d "$WORKFLOW_DIR" ]; then
  WORKFLOW_HASH="$(find "$WORKFLOW_DIR" -maxdepth 1 -type f -name '*.json' -exec sha256sum {} \; | sort | sha256sum | awk '{print $1}')"
  STORED_WORKFLOW_HASH=""
  if [ -f "$WORKFLOW_HASH_FILE" ]; then
    STORED_WORKFLOW_HASH="$(cat "$WORKFLOW_HASH_FILE")"
  fi

  if [ "$WORKFLOW_HASH" != "$STORED_WORKFLOW_HASH" ]; then
    echo "Importing workflows from $WORKFLOW_DIR..."
    n8n import:workflow --separate --input="$WORKFLOW_DIR"
    printf '%s\n' "$WORKFLOW_HASH" > "$WORKFLOW_HASH_FILE"
  else
    echo "Workflow files unchanged; skipping import."
  fi
else
  echo "Workflow directory not found: $WORKFLOW_DIR"
fi

wait "$N8N_PID"
