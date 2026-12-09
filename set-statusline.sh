#!/bin/bash
# set-statusline.sh simple|full: drop or restore statusLine in settings.json
set -euo pipefail
f=${SETTINGS:-$HOME/.claude/settings.json}
case $1 in
  simple) filter='del(.statusLine)' ;;
  full) filter='.statusLine = {type: "command", command: "bash /home/san/.claude/statusline-archive/full.sh", refreshInterval: 1}' ;;
  *) exit 2 ;;
esac
tmp=$(mktemp "$f.XXXXXX")
trap 'rm -f "$tmp"' EXIT
jq "$filter" "$f" > "$tmp"
mv "$tmp" "$f"
