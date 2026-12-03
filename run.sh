#!/usr/bin/env bash
# Start everything on localhost. Stop with Ctrl+C.
cd "$(dirname "$0")"
unset VIRTUAL_ENV
supabase start -x realtime,storage-api,imgproxy,studio,postgres-meta,edge-runtime,logflare,vector,mailpit,supavisor > /dev/null 2>&1 || true
trap 'kill 0' EXIT
(cd api && uv run uvicorn main:app --port 8000) &
(cd web && npm run dev) &
wait
