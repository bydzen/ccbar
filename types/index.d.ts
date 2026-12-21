// One figure: colored icon and label, then its colored value.
export type Hue = 'blue' | 'green' | 'purple' | 'yellow' | 'red' | 'orange' | 'gray'
export type Part = { label: string; color: Hue; value: string; valueColor: Hue }

declare module 'claude-code' {
  interface PluginState {
    ccbar: { parts: Part[]; dark: boolean }
  }
}
