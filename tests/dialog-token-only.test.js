import test from 'node:test'
import rule from '../src/rules/dialog-token-only.js'
import { createJsxRuleTester, createVueRuleTester } from './_helpers.js'

const jsxTester = createJsxRuleTester()
const vueTester = createVueRuleTester()

test('dialog-token-only (React JSX)', () => {
  jsxTester.run('dialog-token-only', rule, {
    valid: [
      // Uses standard size token, form lives inside DialogBody
      `<DialogContent size="md"><DialogHeader>Title</DialogHeader><DialogBody><form id="f"><Input /></form></DialogBody><DialogFooter><Button form="f">Save</Button></DialogFooter></DialogContent>`,
      // Normal non-dialog form is untouched
      `<form className="flex flex-col gap-3"><Input /><Button>Save</Button></form>`,
    ],
    invalid: [
      // Hardcoded width & max-h on DialogContent
      {
        code: `<DialogContent className="w-[640px] max-h-[85vh]">Body</DialogContent>`,
        errors: [{ messageId: 'noShellOverride' }],
      },
      // Responsive max-w or overflow-hidden on SheetContent
      {
        code: `<SheetContent className="sm:max-w-2xl overflow-hidden">Body</SheetContent>`,
        errors: [{ messageId: 'noShellOverride' }],
      },
      // Native <form> wrapping DialogHeader + DialogBody + DialogFooter
      {
        code: `<DialogContent><form><DialogHeader>H</DialogHeader><DialogBody><Input /></DialogBody><DialogFooter><Button>OK</Button></DialogFooter></form></DialogContent>`,
        errors: [{ messageId: 'noFormWrappingChrome' }],
      },
    ],
  })
})

test('dialog-token-only (Vue SFC)', () => {
  vueTester.run('dialog-token-only', rule, {
    valid: [
      {
        filename: 'GoodModal.vue',
        code: `<template><el-dialog class="p-0"><p>Content</p></el-dialog></template>`,
      },
    ],
    invalid: [
      {
        filename: 'BadElDialog.vue',
        code: `<template><el-dialog class="w-[720px] overflow-hidden"><p>Content</p></el-dialog></template>`,
        errors: [{ messageId: 'noShellOverride' }],
      },
      {
        filename: 'BadAModal.vue',
        code: `<template><a-modal class="max-h-[80vh]"><p>Content</p></a-modal></template>`,
        errors: [{ messageId: 'noShellOverride' }],
      },
    ],
  })
})
