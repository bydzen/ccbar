# ccbar

Rules for anyone changing this repo, person or AI agent.

## What this is

A Claude Code plugin that switches the status bar with `/ccbar simple` and `/ccbar full`.

## Where things are

| What | Where |
|---|---|
| Simple bar, the `/ccbar` command | `hooks/register.tsx` |
| Full bar, a status line script | `full.sh` |
| Adds or removes `statusLine` in Claude Code's settings | `set-statusline.sh` |
| Tests | `hooks/register.test.tsx` |
| Plugin and marketplace details | `.claude-plugin/` |

## Rules

- Keep colors, icons and color thresholds the same in `full.sh` and `hooks/register.tsx`.
- Read Claude Code's settings from `CLAUDE_CONFIG_DIR` when it is set, otherwise `~/.claude`.
- In `set-statusline.sh`, change only `statusLine` and leave every other setting alone.
- Use only `bash`, `jq`, `awk` and `git` in the scripts. `gsettings` is optional.
- No personal paths or secrets in the repo. Notes for your own machine go in `CLAUDE.local.md`, which git ignores.
- Run `claude plugin test` and `claude plugin validate .` before committing.
- Update `README.md` when a command, requirement or figure changes.
