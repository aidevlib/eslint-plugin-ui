import type { ESLint, Linter, Rule } from 'eslint'

export interface PaddingBox {
  top?: number
  right?: number
  bottom?: number
  left?: number
}

export interface NoClippedFocusRingSubrules {
  r1?: boolean
  r2?: boolean
  r3?: boolean
  r4?: boolean
  r5?: boolean
  r6?: boolean
}

export interface NoClippedFocusRingOptions {
  /** Minimum clearance in px around focusable descendants inside clipping containers. Default: 4 */
  minBufferPx?: number
  /** Additional host focusable component names (merged with React/Vue defaults). */
  focusableComponents?: string[]
  /** Additional horizontal tab/segmented bar component names requiring `no-scrollbar`. */
  horizontalBarComponents?: string[]
  /** Additional black-box scroll/clip wrapper component names (e.g. custom ScrollArea). */
  clipComponents?: string[]
  /** Additional tab content wrapper component names checked by R3. */
  tabsContentComponents?: string[]
  /** Additional dialog body component names checked by R3. */
  dialogBodyComponents?: string[]
  /** Additional sheet/drawer body component names checked by R3 for top padding. */
  sheetBodyComponents?: string[]
  /** Additional composite wrapper component names that host `focus-within`/`has-[:focus-visible]` rings for inner controls. Default includes `['InputGroup']`. */
  focusRingHostComponents?: string[]
  /** Component names carrying built-in default padding (overridden when `p-0`/`pt-0` is passed). */
  paddedComponents?: Record<string, number | PaddingBox>
  /** Fine-grained toggle for subrules R1~R6. */
  subrules?: NoClippedFocusRingSubrules
}

export interface NoNestedCardOptions {
  /** Additional card component names merged with defaults (`Card`, `el-card`, `a-card`, `n-card`). */
  cardComponents?: string[]
  /** Additional outer dialog/sheet/drawer container component names. */
  containerComponents?: string[]
}

export interface DialogTokenOnlyOptions {
  /** Additional dialog/sheet shell component names. */
  shellComponents?: string[]
  /** Additional dialog/sheet header slot component names. */
  headerComponents?: string[]
  /** Additional dialog/sheet body slot component names. */
  bodyComponents?: string[]
  /** Additional dialog/sheet footer slot component names. */
  footerComponents?: string[]
}

export interface ExplicitRowAxisOptions {
  /** Component names whose built-in base layout defaults to `flex-col`. Default: `['Card']`. */
  verticalFlexComponents?: string[]
}

export type PluginRules = {
  'no-clipped-focus-ring': Rule.RuleModule
  'no-transition-all': Rule.RuleModule
  'no-nested-card': Rule.RuleModule
  'dialog-token-only': Rule.RuleModule
  'no-border-l-selection': Rule.RuleModule
  'explicit-row-axis': Rule.RuleModule
}

export interface FlatConfigPresets {
  strict: Linter.Config
  recommended: Linter.Config
  legacy: Linter.Config
}

export interface LegacyConfigPresets {
  strict: Linter.LegacyConfig
  recommended: Linter.LegacyConfig
  legacy: Linter.LegacyConfig
}

export interface AidevlibUiPlugin extends ESLint.Plugin {
  meta: {
    name: '@aidevlib/eslint-plugin-ui'
    version: string
  }
  rules: PluginRules
  configs: FlatConfigPresets
  legacyConfigs: LegacyConfigPresets
}

export declare const rules: PluginRules
export declare const configs: FlatConfigPresets
export declare const legacyConfigs: LegacyConfigPresets
declare const plugin: AidevlibUiPlugin
export default plugin
