import test from 'node:test'
import rule from '../src/rules/no-border-l-selection.js'
import { createJsxRuleTester, createVueRuleTester } from './_helpers.js'

const jsxTester = createJsxRuleTester()
const vueTester = createVueRuleTester()

test('no-border-l-selection (React JSX)', () => {
  jsxTester.run('no-border-l-selection', rule, {
    valid: [
      // Pure borderless rounded fill + focus-visible ring is allowed
      `<a aria-current="page" className="rounded-md bg-accent font-medium text-foreground focus-visible:ring-[3px]">Home</a>`,
      // Inactive item (aria-selected="false") without selection variant is allowed
      `<li aria-selected="false" className="border-l-2 border-transparent">Item</li>`,
      // Non-selected structural divider using border-l is allowed
      `<div className="border-l border-border pl-4">Sidebar note</div>`,
      // Group/peer focus-visible rings on selected rows are keyboard focus styles, not resting selection borders
      `<div role="treeitem" aria-selected={active} className="rounded-md bg-accent group-focus-visible/tree:ring-2">Node</div>`,
      `<div role="row" data-active={active} className="group-focus-visible/grid:data-active:after:ring-2">Row</div>`,
      `<button data-selected="true" className="peer-focus-visible:ring-2">Peer focus</button>`,
    ],
    invalid: [
      // aria-current with border-l-2
      {
        code: `<a aria-current="page" className="border-l-2 border-foreground bg-accent">Specs</a>`,
        errors: [{ messageId: 'noLeftAccentBar' }],
      },
      // aria-selected with before:w-[2px] indicator bar
      {
        code: `<div role="option" aria-selected={isSelected} className="relative before:absolute before:left-0 before:w-[2px] before:bg-foreground">Item</div>`,
        errors: [{ messageId: 'noLeftAccentBar' }],
      },
      // data-active with resting ring-1 outline
      {
        code: `<button data-active={active} className="rounded-md bg-accent ring-1 ring-border">Tab</button>`,
        errors: [{ messageId: 'noSelectionOutlineRing' }],
      },
      // Tailwind state variant without explicit attribute
      {
        code: `<div className="aria-selected:border-l-[2px] aria-selected:bg-accent">Tree node</div>`,
        errors: [{ messageId: 'noLeftAccentBar' }],
      },
      {
        code: `<div className="data-[active=true]:ring-1 rounded-md">Row</div>`,
        errors: [{ messageId: 'noSelectionOutlineRing' }],
      },
    ],
  })
})

test('no-border-l-selection (Vue SFC)', () => {
  vueTester.run('no-border-l-selection', rule, {
    valid: [
      {
        filename: 'CleanNav.vue',
        code: `<template><a :aria-current="isActive ? 'page' : undefined" class="rounded-md bg-accent focus-visible:ring-2">Nav</a></template>`,
      },
    ],
    invalid: [
      {
        filename: 'BadNav.vue',
        code: `<template><li :aria-selected="active" :class="['px-3', active && 'border-l-2']">Row</li></template>`,
        errors: [{ messageId: 'noLeftAccentBar' }],
      },
      {
        filename: 'BadRing.vue',
        code: `<template><button data-selected="true" class="rounded-md ring-1">Active</button></template>`,
        errors: [{ messageId: 'noSelectionOutlineRing' }],
      },
    ],
  })
})
