#!/bin/bash
# Nudges the running app to do its scheduled housekeeping: daily backup,
# weekly summary email, Flocknote sync. Previously these only happened when
# somebody signed in. Each job has its own "has enough time passed?" guard,
# so running this daily is safe.
#
# Driven by ~/Library/LaunchAgents/church.cron.plist

cd "$(dirname "$0")/.." || exit 1

SECRET=$(grep '^CRON_SECRET=' .env.local 2>/dev/null | cut -d= -f2-)
if [ -z "$SECRET" ]; then
  echo "$(date '+%Y-%m-%d %H:%M:%S')  CRON_SECRET missing from .env.local — skipping"
  exit 1
fi

RESPONSE=$(curl -s -m 120 -w '\n%{http_code}' -X POST \
  -H "x-cron-key: $SECRET" \
  http://localhost:3000/api/cron/run)

CODE=$(echo "$RESPONSE" | tail -1)
BODY=$(echo "$RESPONSE" | sed '$d')

echo "$(date '+%Y-%m-%d %H:%M:%S')  HTTP $CODE  $BODY"
[ "$CODE" = "200" ] || exit 1
