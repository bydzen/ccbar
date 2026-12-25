import { expect, test } from 'claude-code/testing'

for (const preset of ['simple', 'full']) {
  test(`hint tail in ${preset}`, async ($, on) => {
    on('command.register', () => ({ value: { command: 'ccbar' } }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('store.get', () => ({ value: preset }))
    on('clock.now', () => ({ value: 0 }))
    on('clock.every', () => ({ value: undefined }) as never)
    on('process.run', () => ({ value: { exitCode: 0, stdout: '', stderr: '' } }) as never)
    on('store.set', () => ({ value: undefined }) as never)
    on('session.usage', () => ({ value: {
      startedAt: 0, context: { window: 200_000, tokens: 10_000, percent: 5 },
      promptCache: { isWarm: true, expiresAt: 3_240_000 },
      rateLimits: [{ kind: 'five_hour', percentUsed: 12 }, { kind: 'seven_day', percentUsed: 30 }],
    } }) as never)
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)
      return <Text>x</Text>
    })
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    await $.command.run({ command: 'ccbar', args: preset } as never)
    const ui = await $.ui.mount({ plugin: 'ccbar', component: 'PromptHint', surface: 'terminal', props: { isDraft: false, isWorking: false, hint: '(shift+tab to cycle)' } } as never)
    const row = await ui.find({ type: 'Text', text: /ctx/ })
    expect(row?.text ?? '').toBe(preset === 'full' ? '' : '\u{F035B} ctx 10k/200k · \u{F1C0} cc 54m · \u{F051F} 5h 12% · \u{F073} 7d 30%')
    await ui.unmount()
  })
}

test('cache shows a dash before any expiry, cold once expired', async ($, on) => {
  let at: number | undefined
  on('command.register', () => ({ value: { command: 'ccbar' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', () => ({ value: 'simple' }))
  on('clock.now', () => ({ value: 10_000_000 }))
  on('clock.every', () => ({ value: undefined }) as never)
  on('process.run', () => ({ value: { exitCode: 0, stdout: '', stderr: '' } }) as never)
  on('store.set', () => ({ value: undefined }) as never)
  on('session.usage', () => ({ value: {
    startedAt: 0, context: { window: 200_000 }, promptCache: { isWarm: false, expiresAt: at }, rateLimits: [],
  } }) as never)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>x</Text>
  })
  const cc = async (): Promise<string> => {
    await $.command.run({ command: 'ccbar', args: 'simple' } as never)
    const ui = await $.ui.mount({ plugin: 'ccbar', component: 'PromptHint', surface: 'terminal', props: { isDraft: false, isWorking: false, hint: '' } } as never)
    const text = (await ui.find({ type: 'Text', text: /cc/ }))?.text ?? ''
    await ui.unmount()
    return text
  }
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(await cc()).toBe('\u{F1C0} cc –')
  at = 2000 // already passed
  expect(await cc()).toBe('\u{F1C0} cc cold')
})

for (const [scheme, theme, blue] of [
  ['prefer-dark', '', '#5fafff'], ['default', '', '#005faf'],
  ['default', 'dark', '#5fafff'], ['prefer-dark', 'light', '#005faf'],
] as const) {
  test(`colors on ${scheme}${theme && ` with CCBAR_THEME=${theme}`}`, async ($, on) => {
    on('env.get', () => ({ value: theme }) as never)
    on('command.register', () => ({ value: { command: 'ccbar' } }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('store.get', () => ({ value: 'simple' }))
    on('clock.now', () => ({ value: 0 }))
    on('clock.every', () => ({ value: undefined }) as never)
    on('process.run', () => ({ value: { exitCode: 0, stdout: `'${scheme}'\n`, stderr: '' } }) as never)
    on('store.set', () => ({ value: undefined }) as never)
    on('session.usage', () => ({ value: {
      startedAt: 0, context: { window: 200_000, tokens: 10_000, percent: 5 }, rateLimits: [],
    } }) as never)
    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    await $.command.run({ command: 'ccbar', args: 'simple' } as never)
    const ui = await $.ui.mount({ plugin: 'ccbar', component: 'PromptHint', surface: 'terminal', props: { isDraft: false, isWorking: false, hint: '' } } as never)
    const label = await ui.find({ type: 'Text', text: /^\u{F035B} ctx $/u })
    expect(label?.props.color).toBe(blue)
    await ui.unmount()
  })
}

test('context is measured against the auto-compact limit', async ($, on) => {
  on('command.register', () => ({ value: { command: 'ccbar' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', () => ({ value: 'simple' }))
  on('clock.now', () => ({ value: 0 }))
  on('clock.every', () => ({ value: undefined }) as never)
  on('process.run', () => ({ value: { exitCode: 0, stdout: '', stderr: '' } }) as never)
  on('store.set', () => ({ value: undefined }) as never)
  on('session.usage', () => ({ value: {
    startedAt: 0, rateLimits: [],
    context: { window: 1_000_000, tokens: 180_000, percent: 18, breakdown: { rawMaxTokens: 300_000 } },
  } }) as never)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run({ command: 'ccbar', args: 'simple' } as never)
  const ui = await $.ui.mount({ plugin: 'ccbar', component: 'PromptHint', surface: 'terminal', props: { isDraft: false, isWorking: false, hint: '' } } as never)
  const value = await ui.find({ type: 'Text', text: /^180k\/300k$/ })
  expect(value?.props.color).toBe('#af8700')
  await ui.unmount()
})

test('full saves the auto-compact limit for full.sh', async ($, on) => {
  const written: string[] = []
  on('command.register', () => ({ value: { command: 'ccbar' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', () => ({ value: 'full' }))
  on('clock.every', () => ({ value: undefined }) as never)
  on('process.run', () => ({ value: { exitCode: 0, stdout: '', stderr: '' } }) as never)
  on('store.set', () => ({ value: undefined }) as never)
  on('env.get', () => ({ value: '/home/x' }) as never)
  on('session.model', () => ({ value: 'claude-opus-5-6[1m]' }) as never)
  on('fs.read', () => ({ value: '' }) as never)
  on('fs.write', (_, e) => { written.push(JSON.stringify(e)); return { value: undefined } as never })
  on('session.usage', () => ({ value: {
    startedAt: 0, rateLimits: [], context: { window: 1_000_000, breakdown: { rawMaxTokens: 400_000 } },
  } }) as never)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run({ command: 'ccbar', args: 'full' } as never)
  expect(written[0] ?? '').toContain('/home/x/.cache/claude-statusline/limit-claude-opus-5-6"')
  expect(written[0] ?? '').toContain('400000')
})
