import { RuleTester } from 'eslint'
import * as vueParser from 'vue-eslint-parser'

export function createJsxRuleTester() {
  return new RuleTester({
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
  })
}

export function createVueRuleTester() {
  return new RuleTester({
    languageOptions: {
      parser: vueParser,
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
  })
}
