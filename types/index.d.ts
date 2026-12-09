// One figure: colored icon and label, then its colored value.
export type Part = { label: string; color: string; value: string; valueColor: string }

declare module 'claude-code' {
  interface PluginState {
    statusbar: { parts: Part[] }
  }
}
