import { expect, test } from 'claude-code/testing'

for (const preset of ['simple', 'full']) {
  test(`hint tail in ${preset}`, async ($, on) => {
    on('command.register', () => ({ value: { command: 'bar' } }))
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
    await $.command.run({ command: 'bar', args: preset } as never)
    const ui = await $.ui.mount({ plugin: 'statusbar', component: 'PromptHint', surface: 'terminal', props: { isDraft: false, isWorking: false, hint: '(shift+tab to cycle)' } } as never)
    const row = await ui.find({ type: 'Text', text: /ctx/ })
    expect(row?.text ?? '').toBe(preset === 'full' ? '' : '\u{F035B} ctx 10k/200k · \u{F1C0} cc 54m · \u{F051F} 5h 12% · \u{F073} 7d 30%')
    await ui.unmount()
  })
}
