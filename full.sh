#!/bin/bash
# Status line, 2 rows.
# 1: folder, git, model (effort), fast/thinking tags.
# 2: ctx, cost, cache timer + hit ratio, 5h/7d usage + reset.
input=$(cat)
now=$(date +%s)
# palette: brighter colors on dark, darker ones on light (CCBAR_THEME=dark|light, else the desktop setting)
scheme=$CCBAR_THEME
[[ $scheme == dark || $scheme == light ]] || scheme=$(gsettings get org.gnome.desktop.interface color-scheme 2>/dev/null)
if [[ $scheme == *dark* ]]; then
  BLUE='38;5;75' GREEN='38;5;114' CYAN='38;5;80' PURPLE='38;5;141' YELLOW='38;5;179' RED='38;5;203' ORANGE='38;5;209'
  EFFORT='38;5;73' GREY='38;5;248' LINE='38;5;241'
else
  BLUE='38;5;25' GREEN='38;5;29' CYAN='38;5;31' PURPLE='38;5;97' YELLOW='38;5;136' RED='38;5;160' ORANGE='38;5;166'
  EFFORT='2;38;5;31' GREY=2 LINE=2
fi
# nerd font icons
I_DIR=$'\xef\x81\xbb' I_HOME=$'\xef\x80\x95' I_BRANCH=$'\xee\x9c\xa5'
I_STAGED=$'\xef\x81\x95' I_MOD=$'\xef\x81\x80' I_UNTR=$'\xef\x81\x99'
I_AHEAD=$'\xef\x81\xa2' I_BEHIND=$'\xef\x81\xa3' I_CLEAN=$'\xef\x80\x8c'
I_MODEL=$'\xf3\xb0\x9a\xa9' I_EFFORT=$'\xef\x83\xa7' I_CTX=$'\xf3\xb0\x8d\x9b'
I_COST=$'\xef\x85\x95' I_CACHE=$'\xef\x87\x80'
I_5H=$'\xf3\xb0\x94\x9f' I_7D=$'\xef\x81\xb3' I_RESET=$'\xef\x80\x9e'
I_SESSION=$'\xef\x81\xb5' I_FAST=$'\xf3\xb1\x90\x8b' I_THINK=$'\xf3\xb0\xa7\x91' I_WARN=$'\xef\x81\xb1'
j() { echo "$input" | jq -r "$1 // empty"; }

cwd=$(j '.workspace.current_dir // .cwd')
dir=${cwd##*/}
[[ $cwd == "$HOME" ]] && dir=home
[[ -z $dir ]] && dir=/

model=$(j '.model.display_name')
effort=$(j '.effort.level')
ctx=$(j '.context_window.used_percentage')
cost=$(j '.cost.total_cost_usd')
r5=$(j '.rate_limits.five_hour.used_percentage')
r5at=$(j '.rate_limits.five_hour.resets_at')
r7=$(j '.rate_limits.seven_day.used_percentage')
r7at=$(j '.rate_limits.seven_day.resets_at')
cexp=$(j '.prompt_cache.expires_at')
ctxsize=$(j '.context_window.context_window_size')
ctxused=$(echo "$input" | jq -r '(.context_window.current_usage // empty) | (.input_tokens + .cache_creation_input_tokens + .cache_read_input_tokens)')
fast=$(j '.fast_mode')
thinking=$(j '.thinking.enabled')
hit=$(j '.prompt_cache.hit_ratio')
modelid=$(j '.model.id'); modelid=${modelid%%\[*}

# defaults before the first API response (new or cold session)
ctx=${ctx:-0} cost=${cost:-0}
[[ -n $ctxsize ]] && ctxused=${ctxused:-0}
# 5h/7d are account-wide: remember the last values and reuse them until fresh ones arrive
lim=$HOME/.cache/claude-statusline/limits
if [[ -n $r5$r7 ]]; then
  mkdir -p "${lim%/*}" && printf '%s %s %s %s\n' "${r5:--}" "${r5at:--}" "${r7:--}" "${r7at:--}" >"$lim"
elif [[ -r $lim ]]; then
  read -r r5 r5at r7 r7at <"$lim"
  for v in r5 r5at r7 r7at; do [[ ${!v} == - ]] && printf -v "$v" ''; done
  # window already reset: usage is back to 0
  [[ -n $r5at ]] && (( r5at <= now )) && r5=0 r5at=
  [[ -n $r7at ]] && (( r7at <= now )) && r7=0 r7at=
fi

# auto-compact limit (not in the status line input): saved by hooks/register.tsx, else from settings
acwin=
[[ -r ${lim%/*}/limit-$modelid ]] && read -r acwin <"${lim%/*}/limit-$modelid"
[[ $acwin =~ ^[0-9]+$ ]] || acwin=$(jq -r --arg m "$modelid" 'if .autoCompactEnabled == false then empty else (.modelSettings[$m].autoCompactWindow // empty) end' "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/settings.json" 2>/dev/null)
[[ -n $acwin && -n $ctxsize ]] && (( acwin < ctxsize )) && ctxsize=$acwin && autoc=1

# color a percentage: green <50, yellow <80, red otherwise
pct() {
  local v=${1%.*} c=$GREEN
  (( v >= 50 )) && c=$YELLOW
  (( v >= 80 )) && c=$RED
  printf '\e[%sm%s%%\e[0m' "$c" "$v"
}
# seconds -> 1d2h / 3h05m / 12m
dur() {
  local s=$1
  (( s < 0 )) && s=0
  if (( s >= 86400 )); then printf '%dd%dh' $((s/86400)) $((s%86400/3600))
  elif (( s >= 3600 )); then printf '%dh%02dm' $((s/3600)) $((s%3600/60))
  else printf '%dm' $((s/60)); fi
}
# 55077 -> 55k, 1000000 -> 1M
tok() {
  local n=$1
  if (( n >= 1000000 )); then awk -v n="$n" 'BEGIN{v=n/1000000; printf (v==int(v)?"%d":"%.1f")"M", v}'
  elif (( n >= 1000 )); then printf '%dk' $((n/1000))
  else printf '%d' "$n"; fi
}
sep=$' \e['$LINE$'m│\e[0m '

icon=$I_DIR; [[ $dir == home ]] && icon=$I_HOME
printf '\e[1;'$BLUE'm%s %s\e[0m' "$icon" "$dir"

# git: only inside a repo
if git -C "$cwd" --no-optional-locks rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  branch=$(git -C "$cwd" --no-optional-locks symbolic-ref --short HEAD 2>/dev/null || git -C "$cwd" --no-optional-locks rev-parse --short HEAD 2>/dev/null)
  st=$(git -C "$cwd" --no-optional-locks status --porcelain=v1 -b 2>/dev/null)
  staged=$(echo "$st" | grep -c '^[MADRC]')
  modified=$(echo "$st" | grep -c '^.[MD]')
  untracked=$(echo "$st" | grep -c '^??')
  ahead=$(echo "$st" | head -1 | grep -o 'ahead [0-9]*' | cut -d' ' -f2)
  behind=$(echo "$st" | head -1 | grep -o 'behind [0-9]*' | cut -d' ' -f2)
  printf ' \e['$PURPLE'm%s %s\e[0m' "$I_BRANCH" "$branch"
  (( staged ))    && printf ' \e['$GREEN'm%s %s\e[0m' "$I_STAGED" "$staged"
  (( modified ))  && printf ' \e['$YELLOW'm%s %s\e[0m' "$I_MOD" "$modified"
  (( untracked )) && printf ' \e['$CYAN'm%s %s\e[0m' "$I_UNTR" "$untracked"
  [[ -n $ahead ]]  && printf ' \e['$GREEN'm%s %s\e[0m' "$I_AHEAD" "$ahead"
  [[ -n $behind ]] && printf ' \e['$RED'm%s %s\e[0m' "$I_BEHIND" "$behind"
  (( staged + modified + untracked == 0 )) && printf ' \e['$GREEN'm%s\e[0m' "$I_CLEAN"
fi

[[ -n $model ]] && printf '%s\e['$CYAN'm%s %s\e[0m' "$sep" "$I_MODEL" "$model"
[[ -n $effort ]] && printf ' \e['$EFFORT'm%s %s\e[0m' "$I_EFFORT" "$effort"
[[ $fast == true ]] && printf ' \e['$ORANGE'm%s fast\e[0m' "$I_FAST"
[[ $thinking == true ]] && printf ' \e['$PURPLE'm%s think\e[0m' "$I_THINK"
printf '\n'

# row 2; first item has no leading separator
first=1
s() { if (( first )); then first=0; else printf '%s' "$sep"; fi; }
if [[ -n $ctx ]]; then
  s; printf '\e['$BLUE'm%s\e[0m %s' "$I_CTX" "$(pct "$ctx")"
  [[ -n $ctxused && -n $ctxsize ]] && printf ' \e['$GREY'm%s/%s\e[0m' "$(tok "$ctxused")" "$(tok "$ctxsize")"
  [[ -n $autoc ]] && printf ' \e['$EFFORT'm\e[0m'
fi
[[ -n $cost ]] && { s; printf '\e['$YELLOW'm%s %.2f\e[0m' "$I_COST" "$cost"; }

# prompt cache countdown
# (expired = cold, no expiry yet = dash)
s
left=$(( ${cexp:-0} - now ))
if (( left > 0 )); then printf '\e['$ORANGE'm%s\e[0m \e['$GREEN'm%s\e[0m' "$I_CACHE" "$(dur "$left")"
elif [[ -n $cexp ]]; then printf '\e['$ORANGE'm%s\e[0m \e['$RED'mcold\e[0m' "$I_CACHE"
else printf '\e['$ORANGE'm%s\e[0m \e['$GREY'm–\e[0m' "$I_CACHE"; fi
(( left > 0 )) && [[ -n $hit ]] && printf ' \e['$GREY'mhit %s%%\e[0m' "$(awk -v h="$hit" 'BEGIN{printf "%d", h*100}')"

[[ -n $r5 ]] && { s; printf '\e['$PURPLE'm%s 5h\e[0m %s' "$I_5H" "$(pct "$r5")"; [[ -n $r5at ]] && printf ' \e['$GREY'm%s %s\e[0m' "$I_RESET" "$(dur $((r5at - now)))"; }
[[ -n $r7 ]] && { s; printf '\e['$PURPLE'm%s 7d\e[0m %s' "$I_7D" "$(pct "$r7")"; [[ -n $r7at ]] && printf ' \e['$GREY'm%s %s\e[0m' "$I_RESET" "$(dur $((r7at - now)))"; }
(( first )) || printf '\n'
