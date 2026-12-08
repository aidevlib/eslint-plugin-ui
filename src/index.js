/**
 * @aidevlib/eslint-plugin-ui
 * Framework-agnostic ESLint plugin enforcing AIDevLib UI engineering guardrails
 * across React JSX and Vue SFC templates.
 */

import noClippedFocusRing from './rules/no-clipped-focus-ring.js'
import noTransitionAll from './rules/no-transition-all.js'
import noNestedCard from './rules/no-nested-card.js'
import dialogTokenOnly from './rules/dialog-token-only.js'
import noBorderLSelection from './rules/no-border-l-selection.js'
import explicitRowAxis from './rules/explicit-row-axis.js'

const PLUGIN_NAMESPACE = '@aidevlib/ui'

export const rules = {
  'no-clipped-focus-ring': noClippedFocusRing,
  'no-transition-all': noTransitionAll,
  'no-nested-card': noNestedCard,
  'dialog-token-only': dialogTokenOnly,
  'no-border-l-selection': noBorderLSelection,
  'explicit-row-axis': explicitRowAxis,
}

const strictRules = {
  [`${PLUGIN_NAMESPACE}/no-clipped-focus-ring`]: 'error',
  [`${PLUGIN_NAMESPACE}/no-transition-all`]: 'error',
  [`${PLUGIN_NAMESPACE}/no-nested-card`]: 'error',
  [`${PLUGIN_NAMESPACE}/dialog-token-only`]: 'error',
  [`${PLUGIN_NAMESPACE}/no-border-l-selection`]: 'error',
  [`${PLUGIN_NAMESPACE}/explicit-row-axis`]: 'error',
}

const recommendedRules = {
  [`${PLUGIN_NAMESPACE}/no-clipped-focus-ring`]: 'error',
  [`${PLUGIN_NAMESPACE}/no-transition-all`]: 'error',
  [`${PLUGIN_NAMESPACE}/dialog-token-only`]: 'error',
  [`${PLUGIN_NAMESPACE}/no-border-l-selection`]: 'error',
  [`${PLUGIN_NAMESPACE}/no-nested-card`]: 'warn',
  [`${PLUGIN_NAMESPACE}/explicit-row-axis`]: 'warn',
}

const legacyMigrationRules = {
  [`${PLUGIN_NAMESPACE}/no-clipped-focus-ring`]: [
    'error',
    {
      subrules: {
        r1: true,
        r2: false,
        r3: true,
        r4: true,
        r5: true,
        r6: true,
      },
    },
  ],
  [`${PLUGIN_NAMESPACE}/no-transition-all`]: 'error',
  [`${PLUGIN_NAMESPACE}/no-border-l-selection`]: 'error',
  [`${PLUGIN_NAMESPACE}/dialog-token-only`]: 'warn',
  [`${PLUGIN_NAMESPACE}/no-nested-card`]: 'warn',
  [`${PLUGIN_NAMESPACE}/explicit-row-axis`]: 'warn',
}

const plugin = {
  meta: {
    name: '@aidevlib/eslint-plugin-ui',
    version: '0.1.2',
  },
  rules,
  configs: {},
  legacyConfigs: {
    strict: {
      plugins: [PLUGIN_NAMESPACE],
      rules: strictRules,
    },
    recommended: {
      plugins: [PLUGIN_NAMESPACE],
      rules: recommendedRules,
    },
    legacy: {
      plugins: [PLUGIN_NAMESPACE],
      rules: legacyMigrationRules,
    },
  },
}

// ESLint 9+ Flat Config presets
plugin.configs = {
  strict: {
    name: '@aidevlib/ui/strict',
    plugins: {
      [PLUGIN_NAMESPACE]: plugin,
    },
    rules: strictRules,
  },
  recommended: {
    name: '@aidevlib/ui/recommended',
    plugins: {
      [PLUGIN_NAMESPACE]: plugin,
    },
    rules: recommendedRules,
  },
  legacy: {
    name: '@aidevlib/ui/legacy',
    plugins: {
      [PLUGIN_NAMESPACE]: plugin,
    },
    rules: legacyMigrationRules,
  },
}

export const configs = plugin.configs
export const legacyConfigs = plugin.legacyConfigs
export default plugin
