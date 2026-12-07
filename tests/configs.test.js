import test from 'node:test'
import assert from 'node:assert/strict'
import { Linter } from 'eslint'
import * as vueParser from 'vue-eslint-parser'
import plugin, { configs, legacyConfigs, rules } from '../src/index.js'

test('plugin exports meta, all 6 rules, ESLint 9 flat configs, and ESLint 8 legacyConfigs', () => {
  assert.equal(plugin.meta.name, '@aidevlib/eslint-plugin-ui')
  assert.deepEqual(Object.keys(rules).sort(), [
    'dialog-token-only',
    'explicit-row-axis',
    'no-border-l-selection',
    'no-clipped-focus-ring',
    'no-nested-card',
    'no-transition-all',
  ])

  for (const preset of ['strict', 'recommended', 'legacy']) {
    assert.ok(configs[preset]?.plugins?.['@aidevlib/ui'], `flat config ${preset} registers plugin`)
    assert.ok(configs[preset]?.rules, `flat config ${preset} defines rules`)
    assert.deepEqual(legacyConfigs[preset]?.plugins, ['@aidevlib/ui'])
    assert.ok(legacyConfigs[preset]?.rules, `legacy config ${preset} defines rules`)
  }
})

test('ESLint 9 Linter executes flat configs on React JSX and respects legacy vs strict severity', () => {
  const linter = new Linter({ configType: 'flat' })
  const code = `
    export function Demo() {
      return (
        <Card className="justify-between transition-all">
          <div className="overflow-hidden"><Input /></div>
        </Card>
      )
    }
  `

  const strictMsgs = linter.verify(code, [
    {
      files: ['**/*.jsx'],
      languageOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        parserOptions: { ecmaFeatures: { jsx: true } },
      },
    },
    configs.strict,
  ], { filename: 'Demo.jsx' })

  assert.equal(strictMsgs.length, 3)
  assert.ok(strictMsgs.every((m) => m.severity === 2))

  // In legacy preset, R2 is disabled while transition-all is error and explicit-row-axis is warn
  const legacyMsgs = linter.verify(code, [
    {
      files: ['**/*.jsx'],
      languageOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        parserOptions: { ecmaFeatures: { jsx: true } },
      },
    },
    configs.legacy,
  ], { filename: 'Demo.jsx' })

  const byRule = new Map(legacyMsgs.map((m) => [m.ruleId, m.severity]))
  assert.equal(byRule.get('@aidevlib/ui/no-transition-all'), 2)
  assert.equal(byRule.get('@aidevlib/ui/explicit-row-axis'), 1)
  assert.equal(byRule.has('@aidevlib/ui/no-clipped-focus-ring'), false)
})

test('ESLint 9 Linter executes flat config on Vue SFC with vue-eslint-parser', () => {
  const linter = new Linter({ configType: 'flat' })
  const vueCode = `
    <template>
      <el-dialog class="w-[600px]">
        <el-card class="transition-all">
          <el-scrollbar><el-input /></el-scrollbar>
        </el-card>
      </el-dialog>
    </template>
  `

  const msgs = linter.verify(vueCode, [
    {
      files: ['**/*.vue'],
      languageOptions: {
        parser: vueParser,
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
    },
    configs.strict,
  ], { filename: 'Dialog.vue' })

  const ruleIds = new Set(msgs.map((m) => m.ruleId))
  assert.ok(ruleIds.has('@aidevlib/ui/dialog-token-only'))
  assert.ok(ruleIds.has('@aidevlib/ui/no-nested-card'))
  assert.ok(ruleIds.has('@aidevlib/ui/no-transition-all'))
  assert.ok(ruleIds.has('@aidevlib/ui/no-clipped-focus-ring'))
})
