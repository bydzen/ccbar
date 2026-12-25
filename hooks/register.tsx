import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Hue, Part } from '../types'

// Figures after the mode hint; empty while the full bar is on.
const partsAtom = atom({ plugin: 'ccbar', key: 'parts' } as const, [] as Part[])
const darkAtom = atom({ plugin: 'ccbar', key: 'dark' } as const, false as boolean)
// Nerd Font glyphs, the same as the full bar's
const NF = { ctx: '\u{F035B}', cache: '\u{F1C0}', h5: '\u{F051F}', d7: '\u{F073}' } as const

// The full bar's 256-color palettes, as hex
const LIGHT: Record<Hue, string> = {
  blue: '#005faf', green: '#00875f', purple: '#875faf', yellow: '#af8700', red: '#d70000', orange: '#d75f00', gray: '#808080',
}
const DARK: Record<Hue, string> = {
  blue: '#5fafff', green: '#87d787', purple: '#af87ff', yellow: '#d7af5f', red: '#ff5f5f', orange: '#ff875f', gray: '#a8a8a8',
}
const DARK_LINE = '#626262'

// green <50, yellow <80, red otherwise
const level = (v: number): Hue => (v >= 80 ? 'red' : v >= 50 ? 'yellow' : 'green')

const dur = (ms: number): string => {
  const m = Math.max(0, Math.floor(ms / 60_000))
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m` : `${m}m`
}

// Token count like the full bar: 1.5M, 1M, 200k, 950
const tok = (n: number): string => {
  if (n >= 1_000_000) { const v = n / 1_000_000; return `${v === Math.floor(v) ? v : v.toFixed(1)}M` }
  return n >= 1000 ? `${Math.floor(n / 1000)}k` : `${Math.floor(n)}`
}

// CCBAR_THEME=dark|light, else the desktop setting, like the full bar; light when it can't be read.
async function isDark($: EngineInterface): Promise<boolean> {
  try {
    const theme = await $.env.get('CCBAR_THEME')
    if (theme === 'dark' || theme === 'light') return theme === 'dark'
    const r = await $.process.run(['gsettings', 'get', 'org.gnome.desktop.interface', 'color-scheme'], { timeoutMs: 2000 })
    return r.stdout.includes('dark')
  } catch { return false }
}

// full.sh can't ask for the auto-compact limit, so leave it in a file per model.
async function saveLimit($: EngineInterface): Promise<void> {
  try {
    const limit = (await $.session.usage({ breakdown: 'summary' })).context.breakdown?.rawMaxTokens
    const home = await $.env.get('HOME')
    if (!limit || !home) return
    const model = (await $.session.model()).replace(/\[.*$/, '')
    const file = `${home}/.cache/claude-statusline/limit-${model}`
    const old = await $.fs.read(file).catch(() => '')
    if (old !== `${limit}\n`) await $.fs.write(file, `${limit}\n`)
  } catch { /* full.sh falls back to the settings */ }
}

async function refresh($: EngineInterface): Promise<void> {
  const parts: Part[] = []
  if ((await $.store.get('preset')) !== 'full') {
    const dark = await isDark($)
    await update($, darkAtom, () => dark)
    const u = await $.session.usage({ breakdown: 'summary' })
    const pct = (label: string, color: Hue, v: number): void =>
      void parts.push({ label, color, value: `${Math.floor(v)}%`, valueColor: level(v) })
    const c = u.context
    if (c.percent !== undefined) {
      const used = c.tokens ?? (c.percent * c.window) / 100
      // the auto-compact limit when it is smaller than the model's window
      const limit = c.breakdown?.rawMaxTokens ?? c.window
      parts.push({ label: `${NF.ctx} ctx`, color: 'blue', value: `${tok(used)}/${tok(limit)}`, valueColor: level((used / limit) * 100) })
    }
    if (u.promptCache) {
      const at = u.promptCache.expiresAt
      const left = (at ?? 0) - (await $.clock.now())
      // expired = cold, no expiry yet = dash
      const [value, valueColor]: [string, Hue] = left > 0 ? [dur(left), 'green'] : at ? ['cold', 'red'] : ['–', 'gray']
      parts.push({ label: `${NF.cache} cc`, color: 'orange', value, valueColor })
    }
    for (const [kind, label] of [['five_hour', `${NF.h5} 5h`], ['seven_day', `${NF.d7} 7d`]] as const) {
      const r = u.rateLimits.find(l => l.kind === kind)
      if (r) pct(label, 'purple', r.percentUsed)
    }
  } else await saveLimit($)
  await update($, partsAtom, () => parts)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'ccbar', description: 'Switch the status bar', argumentHint: '[simple|full]', immediate: true,
    })
    void refresh($)
    $.clock.every(10_000, () => void refresh($))
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    void refresh($)
    return next(e)
  })

  on('command.run', { command: 'ccbar' }, async ($, e) => {
    const name = e.args.trim()
    if (name !== 'simple' && name !== 'full') return { text: 'Usage: /ccbar simple or /ccbar full' }
    const r = await $.process.run(['bash', `${$.plugin.root}/set-statusline.sh`, name], { timeoutMs: 5000 })
    if (r.exitCode !== 0) return { text: `Could not switch: ${r.stderr.trim()}` }
    await $.store.set('preset', name)
    await refresh($)
    return { text: `Status bar: ${name}` }
  })

  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    const parts = await read($, partsAtom)
    if (parts.length === 0) return next(e)
    const dark = await read($, darkAtom)
    const hues = dark ? DARK : LIGHT
    const line = dark ? { color: DARK_LINE } : { dimColor: true }
    const dim = dark ? { color: DARK.gray } : { dimColor: true }
    const { Text } = $.ui.resolve(e)
    // The engine draws "<mode> · " before this tree. Its own node takes a whole
    // row, so its text (esc to interrupt, pills) is redrawn after the figures.
    const rest = e.props.hint.replace('(shift+tab to cycle)', '').replace(/^[\s·]+|[\s·]+$/g, '')
    return (
      <Text wrap="truncate-end">
        {parts.map((p, i) => (
          <Text>
            {i > 0 && <Text {...line}> · </Text>}
            <Text color={hues[p.color]}>{p.label} </Text>
            <Text color={hues[p.valueColor]}>{p.value}</Text>
          </Text>
        ))}
        {rest !== '' && <Text {...line}> · </Text>}
        {rest !== '' && <Text {...dim}>{rest}</Text>}
      </Text>
    )
  })
}
