import test from 'node:test'
import rule from '../src/rules/no-transition-all.js'
import { createJsxRuleTester, createVueRuleTester } from './_helpers.js'

const jsxTester = createJsxRuleTester()
const vueTester = createVueRuleTester()

test('no-transition-all (React JSX)', () => {
  jsxTester.run('no-transition-all', rule, {
    valid: [
      `<button className="transition-colors duration-150">Save</button>`,
      `<div className="transition-[transform,opacity] duration-200" />`,
      `<div style={{ transition: 'transform 180ms ease, opacity 180ms ease' }} />`,
      `<div style={{ transitionProperty: 'background-color, color' }} />`,
    ],
    invalid: [
      {
        code: `<button className="rounded-md transition-all duration-200">Save</button>`,
        errors: [{ messageId: 'noTransitionAllClass' }],
      },
      {
        code: `const BTN = "px-3 hover:transition-all"; const App = () => <button className={cn(BTN)}>Go</button>;`,
        errors: [{ messageId: 'noTransitionAllClass' }],
      },
      {
        code: `<div style={{ transition: 'all 0.2s ease' }} />`,
        errors: [{ messageId: 'noTransitionAllStyle' }],
      },
      {
        code: `<div style={{ transitionProperty: 'all' }} />`,
        errors: [{ messageId: 'noTransitionAllStyle' }],
      },
    ],
  })
})

test('no-transition-all (Vue SFC)', () => {
  vueTester.run('no-transition-all', rule, {
    valid: [
      {
        filename: 'Good.vue',
        code: `<template><button class="transition-colors" style="transition: opacity 150ms ease">OK</button></template>`,
      },
    ],
    invalid: [
      {
        filename: 'BadClass.vue',
        code: `<template><div :class="['rounded-md', isOpen && 'transition-all']" /></template>`,
        errors: [{ messageId: 'noTransitionAllClass' }],
      },
      {
        filename: 'BadInlineStyle.vue',
        code: `<template><div style="transition: all 200ms ease" /></template>`,
        errors: [{ messageId: 'noTransitionAllStyle' }],
      },
      {
        filename: 'BadBoundStyle.vue',
        code: `<template><div :style="{ transition: 'all 0.2s' }" /></template>`,
        errors: [{ messageId: 'noTransitionAllStyle' }],
      },
    ],
  })
})
