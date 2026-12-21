#!/bin/bash
# set-statusline.sh simple|full: drop or restore statusLine in settings.json
set -euo pipefail
f=${SETTINGS:-${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json}
dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
case ${1:-} in
  simple) filter='del(.statusLine)' ;;
  full) filter='.statusLine = {type: "command", command: ("bash " + ($script | @sh)), refreshInterval: 1}' ;;
  *) echo 'usage: set-statusline.sh simple|full' >&2; exit 2 ;;
esac
# no settings yet: start from an empty object
[[ -s $f ]] || { mkdir -p "$(dirname "$f")"; echo '{}' > "$f"; }
tmp=$(mktemp "$f.XXXXXX")
trap 'rm -f "$tmp"' EXIT
jq --arg script "$dir/full.sh" "$filter" "$f" > "$tmp"
mv "$tmp" "$f"
