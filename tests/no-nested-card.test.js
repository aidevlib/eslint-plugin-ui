import test from 'node:test'
import rule from '../src/rules/no-nested-card.js'
import { createJsxRuleTester, createVueRuleTester } from './_helpers.js'

const jsxTester = createJsxRuleTester()
const vueTester = createVueRuleTester()

test('no-nested-card (React JSX)', () => {
  jsxTester.run('no-nested-card', rule, {
    valid: [
      // Single-layer Card using divider and subtle borderless tint inside
      `<Card><div className="bg-muted/40 p-4">Inner section</div></Card>`,
      // DialogContent using spacing and buttons (buttons/badges are NOT cards)
      `<DialogContent><div className="flex flex-col gap-3"><button className="rounded-md border bg-card shadow-sm">OK</button></div></DialogContent>`,
      // Top-level standalone Card
      `<main><Card>Hello</Card></main>`,
      // Small fixed icon/logo box (size-10 = 40x40px) inside Card is NOT a nested card
      `<Card><div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-card"><img src="/logo.png" /></div></Card>`,
      // Small fixed w-12 h-12 thumbnail box inside DialogContent is NOT a nested card
      `<DialogContent><div className="w-12 h-12 rounded-md border bg-card shadow-sm"><img src="/a.png" /></div></DialogContent>`,
    ],
    invalid: [
      // Card inside Card
      {
        code: `<Card><Card>Nested</Card></Card>`,
        errors: [{ messageId: 'nestedInCard' }],
      },
      // Handwritten card shell inside Card
      {
        code: `<Card><div className="rounded-xl border border-border bg-card p-4">Inner Card</div></Card>`,
        errors: [{ messageId: 'nestedInCard' }],
      },
      // Card inside DialogContent
      {
        code: `<DialogContent><Card>Dialog Card</Card></DialogContent>`,
        errors: [{ messageId: 'nestedInContainer' }],
      },
      // Handwritten card shell inside SheetContent
      {
        code: `<SheetContent><section className="rounded-lg border shadow-sm p-4">Box</section></SheetContent>`,
        errors: [{ messageId: 'nestedInContainer' }],
      },
      // Custom host components via options
      {
        code: `<AppModal><AppCard>Nested</AppCard></AppModal>`,
        options: [
          {
            cardComponents: ['AppCard'],
            containerComponents: ['AppModal'],
          },
        ],
        errors: [{ messageId: 'nestedInContainer' }],
      },
    ],
  })
})

test('no-nested-card (Vue SFC)', () => {
  vueTester.run('no-nested-card', rule, {
    valid: [
      {
        filename: 'CleanDialog.vue',
        code: `<template><el-dialog><div class="bg-muted/40 p-4">Flat body</div></el-dialog></template>`,
      },
    ],
    invalid: [
      {
        filename: 'NestedElCard.vue',
        code: `<template><el-card><el-card>Nested</el-card></el-card></template>`,
        errors: [{ messageId: 'nestedInCard' }],
      },
      {
        filename: 'CardInElDialog.vue',
        code: `<template><el-dialog><el-card>Inside dialog</el-card></el-dialog></template>`,
        errors: [{ messageId: 'nestedInContainer' }],
      },
      {
        filename: 'ShellInADrawer.vue',
        code: `<template><a-drawer><div class="rounded-xl border bg-card p-4">Inner</div></a-drawer></template>`,
        errors: [{ messageId: 'nestedInContainer' }],
      },
    ],
  })
})
