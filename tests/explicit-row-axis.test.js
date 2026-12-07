import test from 'node:test'
import rule from '../src/rules/explicit-row-axis.js'
import { createJsxRuleTester, createVueRuleTester } from './_helpers.js'

const jsxTester = createJsxRuleTester()
const vueTester = createVueRuleTester()

test('explicit-row-axis (React JSX)', () => {
  jsxTester.run('explicit-row-axis', rule, {
    valid: [
      `<Card className="flex-row items-center justify-between p-4"><span>Title</span><Button>Edit</Button></Card>`,
      `<Card className="flex-col justify-between p-4"><span>Top</span><span>Bottom</span></Card>`,
      `<Card className="p-4">Normal vertical card</Card>`,
      `<div className="flex justify-between">Standard div defaults to row</div>`,
    ],
    invalid: [
      {
        code: `<Card className="items-center justify-between p-4"><span>Title</span><Button>Edit</Button></Card>`,
        errors: [{ messageId: 'missingExplicitAxis' }],
      },
      {
        code: `<Card className="justify-around p-4"><span>A</span><span>B</span></Card>`,
        errors: [{ messageId: 'missingExplicitAxis' }],
      },
      // Custom host vertical-flex component via options
      {
        code: `<StackPanel className="justify-evenly p-4"><span>A</span><span>B</span></StackPanel>`,
        options: [{ verticalFlexComponents: ['Card', 'StackPanel'] }],
        errors: [{ messageId: 'missingExplicitAxis' }],
      },
    ],
  })
})

test('explicit-row-axis (Vue SFC)', () => {
  vueTester.run('explicit-row-axis', rule, {
    valid: [
      {
        filename: 'GoodCard.vue',
        code: `<template><Card class="flex-row justify-between p-4"><span>A</span><span>B</span></Card></template>`,
      },
    ],
    invalid: [
      {
        filename: 'BadCard.vue',
        code: `<template><Card class="items-center justify-between p-4"><span>A</span><span>B</span></Card></template>`,
        errors: [{ messageId: 'missingExplicitAxis' }],
      },
    ],
  })
})
