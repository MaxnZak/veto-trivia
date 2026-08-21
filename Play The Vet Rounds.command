#!/bin/bash
# ============================================================
#  The Vet Rounds — double-click this file to play.
#  Starts a small local web server in this folder and opens
#  the game in your browser. Closing the Terminal window (or
#  pressing Ctrl-C) stops the server again.
# ============================================================

# Always work from the folder this script lives in, so the whole
# project can be moved or renamed without breaking anything.
cd "$(dirname "$0")" || exit 1

if [ ! -f "index.html" ]; then
  echo "❌  Can't find index.html next to this script."
  echo "    Keep 'Play The Vet Rounds.command' inside the game folder."
  echo
  read -n 1 -s -r -p "Press any key to close…"
  exit 1
fi

PY=$(command -v python3)

# No python3? The game runs fine straight from the file system,
# so just open it directly.
if [ -z "$PY" ]; then
  echo "🐾  Opening The Vet Rounds…"
  open "index.html"
  exit 0
fi

# Remember our server outside the project folder, keyed by folder path.
HASH=$(printf '%s' "$PWD" | md5 -q 2>/dev/null || printf '%s' "$PWD" | cksum | cut -d' ' -f1)
PIDFILE="/tmp/the-vet-rounds-$HASH.pid"

# If a previous run was closed in a way that skipped the cleanup, its server
# may still be holding the port. Shut that one down instead of stacking up
# a new server on the next port every time.
if [ -f "$PIDFILE" ]; then
  OLD=$(cat "$PIDFILE" 2>/dev/null)
  if [ -n "$OLD" ] && ps -p "$OLD" -o command= 2>/dev/null | grep -qE "http\.server|serve\.py"; then
    echo "🧹  Cleaning up a server left running from last time…"
    kill "$OLD" 2>/dev/null
    sleep 1
  fi
  rm -f "$PIDFILE"
fi

# Take the first free port from 4173 upwards, in case something else has it.
PORT=4173
while lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; do
  PORT=$((PORT + 1))
  if [ "$PORT" -gt 4200 ]; then
    echo "❌  No free port between 4173 and 4200."
    read -n 1 -s -r -p "Press any key to close…"
    exit 1
  fi
done

# tools/serve.py is http.server plus one route, so "✎ Fix this card" can save
# your corrections into data/corrections.json. Without it the game still runs,
# but corrections stay inside the browser.
if [ -f "tools/serve.py" ]; then
  "$PY" tools/serve.py "$PORT" &
else
  "$PY" -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
fi
SERVER_PID=$!
echo "$SERVER_PID" > "$PIDFILE"

cleanup() {
  trap - INT TERM HUP EXIT
  echo
  echo "👋  Stopping the server. See you next game."
  kill "$SERVER_PID" 2>/dev/null
  rm -f "$PIDFILE"
  exit 0
}
# HUP matters: that is what closing the Terminal window sends.
trap cleanup INT TERM HUP EXIT

# Give the server a moment to accept connections before opening the browser.
for _ in $(seq 1 40); do
  curl -s -o /dev/null "http://127.0.0.1:$PORT/" && break
  sleep 0.1
done

open "http://localhost:$PORT"

echo
echo "🐾  The Vet Rounds is running at  http://localhost:$PORT"
echo
echo "    Leave this Terminal window open while you play."
echo "    Close it (or press Ctrl-C) when you're done."
echo "    Corrections you make with ✎ Fix this card appear below as they save."
echo

wait "$SERVER_PID"
