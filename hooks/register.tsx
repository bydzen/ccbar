import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Part } from '../types'

// Figures after the mode hint; empty while the full bar is on.
const partsAtom = atom({ plugin: 'statusbar', key: 'parts' } as const, [] as Part[])
const SCRIPT = '/home/san/workspace/personal/tools/claude-statusbar/set-statusline.sh'
// Nerd Font glyphs, the same as the full bar's
const NF = { ctx: '\u{F035B}', cache: '\u{F1C0}', h5: '\u{F051F}', d7: '\u{F073}' } as const

// green <50, amber <80, red otherwise
const level = (v: number): string => (v >= 80 ? 'red' : v >= 50 ? AMBER : 'green')
const AMBER = '#b58900'
const ORANGE = '#c75f00'
const PURPLE = '#875fd7'

// Cache expiry seen at session start; once it moves, this session has had a response.
let startAt: number | undefined
let responded = false

const dur = (ms: number): string => {
  const m = Math.max(0, Math.floor(ms / 60_000))
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m` : `${m}m`
}

// Token count like the full bar: 1.5M, 1M, 200k, 950
const tok = (n: number): string => {
  if (n >= 1_000_000) { const v = n / 1_000_000; return `${v === Math.floor(v) ? v : v.toFixed(1)}M` }
  return n >= 1000 ? `${Math.floor(n / 1000)}k` : `${Math.floor(n)}`
}

async function refresh($: EngineInterface): Promise<void> {
  const parts: Part[] = []
  if ((await $.store.get('preset')) !== 'full') {
    const u = await $.session.usage()
    const pct = (label: string, color: string, v: number): void =>
      void parts.push({ label, color, value: `${Math.floor(v)}%`, valueColor: level(v) })
    const c = u.context
    if (c.percent !== undefined) {
      const used = c.tokens ?? (c.percent * c.window) / 100
      parts.push({ label: `${NF.ctx} ctx`, color: 'blue', value: `${tok(used)}/${tok(c.window)}`, valueColor: level(c.percent) })
    }
    if (u.promptCache) {
      const at = u.promptCache.expiresAt
      if (at !== undefined && at !== startAt) responded = true
      const left = (at ?? 0) - (await $.clock.now())
      // Neutral until this session's first response, so an expired cache on open isn't red
      const [value, valueColor] = left > 0 ? [dur(left), 'green'] : responded ? ['cold', 'red'] : ['–', 'gray']
      parts.push({ label: `${NF.cache} cc`, color: ORANGE, value, valueColor })
    }
    for (const [kind, label] of [['five_hour', `${NF.h5} 5h`], ['seven_day', `${NF.d7} 7d`]] as const) {
      const r = u.rateLimits.find(l => l.kind === kind)
      if (r) pct(label, PURPLE, r.percentUsed)
    }
  }
  await update($, partsAtom, () => parts)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'bar', description: 'Switch the status bar', argumentHint: '[simple|full]', immediate: true,
    })
    startAt = (await $.session.usage()).promptCache?.expiresAt
    responded = false
    void refresh($)
    $.clock.every(10_000, () => void refresh($))
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    void refresh($)
    return next(e)
  })

  on('command.run', { command: 'bar' }, async ($, e) => {
    const name = e.args.trim()
    if (name !== 'simple' && name !== 'full') return { text: 'Usage: /bar simple or /bar full' }
    const r = await $.process.run(['bash', SCRIPT, name], { timeoutMs: 5000 })
    if (r.exitCode !== 0) return { text: `Could not switch: ${r.stderr.trim()}` }
    await $.store.set('preset', name)
    await refresh($)
    return { text: `Status bar: ${name}` }
  })

  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    const parts = await read($, partsAtom)
    if (parts.length === 0) return next(e)
    const { Text } = $.ui.resolve(e)
    // The engine draws "<mode> · " before this tree. Its own node takes a whole
    // row, so its text (esc to interrupt, pills) is redrawn after the figures.
    const rest = e.props.hint.replace('(shift+tab to cycle)', '').replace(/^[\s·]+|[\s·]+$/g, '')
    return (
      <Text wrap="truncate-end">
        {parts.map((p, i) => (
          <Text>
            {i > 0 && <Text dimColor> · </Text>}
            <Text color={p.color}>{p.label} </Text>
            <Text color={p.valueColor}>{p.value}</Text>
          </Text>
        ))}
        {rest !== '' && <Text dimColor> · {rest}</Text>}
      </Text>
    )
  })
}
