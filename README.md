# ccbar

A status bar mod for Claude Code, with colors for light and dark mode.

`/bar full`

![Full status bar in dark mode](assets/full-dark.png)

`/bar simple`

![Simple status bar in dark mode](assets/simple-dark.png)

| Command | Shows |
|---|---|
| `/bar simple` | Context, cache timer, and 5h/7d usage beside the mode hint |
| `/bar full` | Two rows: folder, git, model and effort, then context, cost, cache, and 5h/7d usage with reset times |

## Install

```
/plugin install ccbar --marketplace bydzen/ccbar
```

Restart Claude Code, then run `/bar simple` or `/bar full`.

## Requirements

- `bash`, `jq` and `awk`; `git` for the branch figures
- A [Nerd Font](https://www.nerdfonts.com/) in your terminal
- GNOME for automatic dark colors (read with `gsettings`). Elsewhere the light colors are used.

## Good to know

- Both commands change `statusLine` in `~/.claude/settings.json`. If you have your own status line, back it up first: `/bar` replaces or removes it.
- `/bar full` saves the path of the installed `full.sh`. Run it again after updating the plugin.
- Before uninstalling, run `/bar simple` to remove that setting.

## Links

- Rules for anyone changing this repo, people and AI agents: [AGENTS.md](AGENTS.md)
- License: [MIT](LICENSE)
