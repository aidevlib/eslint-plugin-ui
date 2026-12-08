import test from 'node:test'
import rule from '../src/rules/no-clipped-focus-ring.js'
import { createJsxRuleTester, createVueRuleTester } from './_helpers.js'

const jsxTester = createJsxRuleTester()
const vueTester = createVueRuleTester()

test('no-clipped-focus-ring (React JSX: R1~R6 + custom options)', () => {
  jsxTester.run('no-clipped-focus-ring', rule, {
    valid: [
      // R1: horizontal scroll toolbar with p-1 -m-1 buffer & no-scrollbar
      {
        code: `<div className="no-scrollbar overflow-x-auto p-1 -m-1"><TabsList><TabsTrigger>A</TabsTrigger></TabsList></div>`,
      },
      // R1: horizontal scroll with py-1 px-1 buffer around inputs
      {
        code: `<div className="overflow-x-auto px-1 py-1"><Input /></div>`,
      },
      // R2: non-focusable visual overflow-hidden box is allowed
      {
        code: `<div className="overflow-hidden rounded-xl"><img src="/a.png" /><span>Caption</span></div>`,
      },
      // R2: overflow-hidden with p-1 -m-1 buffer
      {
        code: `<div className="overflow-hidden p-1 -m-1"><Input /></div>`,
      },
      // R2: overflow-hidden with intermediate padded wrapper (>= 4px)
      {
        code: `<div className="overflow-hidden"><div className="p-4"><Input /></div></div>`,
      },
      // R2: paddedComponent (DialogBody) preserves default 16px buffer
      {
        code: `<DialogBody className="overflow-y-auto"><Input /></DialogBody>`,
      },
      // R2: semantic spacing token p-card (>= 16px)
      {
        code: `<div className="overflow-y-auto p-card"><Input /></div>`,
      },
      // R3: TabsContent without overflow-hidden or with buffer
      {
        code: `<TabsContent className="overflow-hidden p-1 -m-1"><Input /></TabsContent>`,
      },
      // R3: SheetBody with explicit pt-2
      {
        code: `<SheetBody className="px-4 pt-2 pb-4"><Input /></SheetBody>`,
      },
      // R4: ScrollArea with viewportClassName padding
      {
        code: `<ScrollArea viewportClassName="p-1"><Input /></ScrollArea>`,
      },
      // R6: bordered clipping container with internal padding and NO negative margin
      {
        code: `<div className="overflow-hidden rounded-xl border border-border p-2"><Input /></div>`,
      },
      // Focusable element itself having overflow-hidden does NOT clip its own ring
      {
        code: `<button className="overflow-hidden rounded-md px-3 py-1">Submit</button>`,
      },
      // Const variable resolution providing valid padding
      {
        code: `const SAFE_SCROLL = "overflow-y-auto p-2"; const App = () => <div className={SAFE_SCROLL}><Input /></div>;`,
      },
      // R5b exemption: composite InputGroup control delegating focus ring to outer host
      {
        code: `<Input data-slot="input-group-control" className="border-0 focus-visible:ring-0" />`,
      },
      // R5b exemption: inner input inside focus-within:ring-* host
      {
        code: `<div className="rounded-md border focus-within:ring-3"><Input className="border-0 focus-visible:ring-0" /></div>`,
      },
      // R5b exemption: inner input inside has-[:focus-visible]:ring-* host
      {
        code: `<div className="rounded-md border has-[[data-slot=ctrl]:focus-visible]:ring-3"><Textarea className="focus-visible:ring-0" /></div>`,
      },
      // R5b exemption: custom / default InputGroup host wrapping focus-visible:ring-0 child
      {
        code: `<InputGroup><Textarea className="focus-visible:ring-0" /></InputGroup>`,
      },
      // R3c: SheetBody respects configured paddedComponents.SheetBody top padding
      {
        code: `<SheetBody className="px-4 pb-4"><Input /></SheetBody>`,
        options: [{ paddedComponents: { SheetBody: { top: 4, right: 16, bottom: 16, left: 16 } } }],
      },
      // R2: statically hidden / non-tabbable controls inside overflow container are exempt
      {
        code: `<div className="overflow-hidden rounded-lg border"><input type="file" hidden /><div className="p-2"><Button>Upload</Button></div></div>`,
      },
      {
        code: `<div role="tree" tabIndex={0} className="overflow-auto"><div role="treeitem"><Checkbox tabIndex={-1} aria-hidden /></div></div>`,
      },
      {
        code: `<div className="overflow-hidden"><input type="hidden" /><button className="sr-only">Hidden</button></div>`,
      },
      {
        code: `<div className="overflow-hidden"><div className="hidden"><Input /></div></div>`,
      },
      // R2: focus-visible:ring-inset controls draw ring inside their own box and cannot be clipped
      {
        code: `<div className="divide-y overflow-hidden rounded-lg border"><button className="outline-none focus-visible:ring-2 focus-visible:ring-inset">Row</button></div>`,
      },
      // R2: focus-within:ring-* on all ternary branches of host exempts delegated ring-0 child
      {
        code: `<div className={invalid ? 'overflow-hidden rounded-lg border focus-within:ring-2' : 'overflow-hidden rounded-lg border focus-within:ring-2'}><Input className="focus-visible:ring-0" /></div>`,
      },
      // R2: corner-anchored absolute button with >= minBufferPx offsets inside relative clip box
      {
        code: `<div className="relative overflow-hidden rounded-lg border"><img src="/cover.png" /><Button className="absolute top-1.5 right-1.5">X</Button></div>`,
      },
      // R2: full-inset absolute control with >= minBufferPx on all sides
      {
        code: `<div className="relative overflow-hidden"><Button className="absolute inset-1">Overlay</Button></div>`,
      },
    ],
    invalid: [
      // R1: overflow-x-auto missing Y buffer
      {
        code: `<div className="overflow-x-auto px-2"><Input /></div>`,
        errors: [{ messageId: 'r1HorizontalScrollYClip' }],
      },
      // R1: horizontal bar missing no-scrollbar
      {
        code: `<div className="overflow-x-auto p-1 -m-1"><SegmentedControl /></div>`,
        errors: [{ messageId: 'r1HorizontalBarScrollbar' }],
      },
      // R2: borderless overflow-hidden with unbuffered focusable inside logical expr
      {
        code: `<div className="overflow-hidden">{open && <Input />}</div>`,
        errors: [{ messageId: 'r2ClippedNoBorder' }],
      },
      // R2: bordered overflow-hidden gives border-specific guidance (no -m-1)
      {
        code: `<div className="overflow-hidden rounded-lg border"><Button>Save</Button></div>`,
        errors: [{ messageId: 'r2ClippedWithBorder' }],
      },
      // R2: DialogBody default padding explicitly reset with p-0
      {
        code: `<DialogBody className="overflow-y-auto p-0"><Input /></DialogBody>`,
        errors: [{ messageId: 'r2ClippedNoBorder' }],
      },
      // R2: const binding + cn() resolving overflow-hidden without padding
      {
        code: `const CLIP_BOX = "overflow-hidden"; const App = () => <div className={cn(CLIP_BOX)}><Input /></div>;`,
        errors: [{ messageId: 'r2ClippedNoBorder' }],
      },
      // R3a: TabsContent clipping
      {
        code: `<TabsContent className="overflow-hidden"><Input /></TabsContent>`,
        errors: [{ messageId: 'r3TabsContentClip' }],
      },
      // R3b: DialogBody nested zero-padding overflow-hidden
      {
        code: `<DialogBody><div className="overflow-hidden"><Input /></div></DialogBody>`,
        errors: [{ messageId: 'r3DialogBodyNestedOverflow' }],
      },
      // R3c: SheetBody / DrawerBody missing pt-1+
      {
        code: `<SheetBody className="px-4 pb-4"><Input /></SheetBody>`,
        errors: [{ messageId: 'r3SheetBodyTopPadding' }],
      },
      // R4: ScrollArea without buffer
      {
        code: `<ScrollArea><Input /></ScrollArea>`,
        errors: [{ messageId: 'r4ClipComponentBuffer' }],
      },
      // R5a: borderline 2px / 3px buffer (p-0.5 / p-[3px])
      {
        code: `<div className="overflow-hidden p-0.5"><Input /></div>`,
        errors: [{ messageId: 'r5BorderlineBuffer' }],
      },
      {
        code: `<div className="overflow-y-auto p-[3px]"><Input /></div>`,
        errors: [{ messageId: 'r5BorderlineBuffer' }],
      },
      // R5b: ring removal workaround on focusable control
      {
        code: `<Input className="focus-visible:ring-0" />`,
        errors: [{ messageId: 'r5NoRingRemoval' }],
      },
      // R6: bordered clipping container combined with -m-1 negative margin
      {
        code: `<div className="overflow-hidden rounded-lg border p-1 -m-1"><Input /></div>`,
        errors: [{ messageId: 'r6BorderWithNegativeMargin' }],
      },
      // Custom host component options
      {
        code: `<CustomScrollBox><CustomField /></CustomScrollBox>`,
        options: [
          {
            clipComponents: ['CustomScrollBox'],
            focusableComponents: ['CustomField'],
          },
        ],
        errors: [{ messageId: 'r4ClipComponentBuffer' }],
      },
      // R3c: configured SheetBody still reports when explicit pt-0 overrides default top padding
      {
        code: `<SheetBody className="px-4 pt-0 pb-4"><Input /></SheetBody>`,
        options: [{ paddedComponents: { SheetBody: { top: 4, right: 16, bottom: 16, left: 16 } } }],
        errors: [{ messageId: 'r3SheetBodyTopPadding' }],
      },
      // R3c: explicit paddedComponents SheetBody: 0 is respected (not fallen back)
      {
        code: `<SheetBody><Input /></SheetBody>`,
        options: [{ paddedComponents: { SheetBody: 0 } }],
        errors: [{ messageId: 'r3SheetBodyTopPadding' }],
      },
      // R2: dynamic hidden={isHidden} is NOT skipped
      {
        code: `<div className="overflow-hidden"><input hidden={isHidden} /></div>`,
        errors: [{ messageId: 'r2ClippedNoBorder' }],
      },
      // R2: ring-inset combined with outward ring-offset-2 still clips
      {
        code: `<div className="overflow-hidden"><button className="focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-offset-2">Row</button></div>`,
        errors: [{ messageId: 'r2ClippedNoBorder' }],
      },
      // R2: focus-within:ring-2 only on ONE ternary branch does NOT exempt delegated child
      {
        code: `<div className={invalid ? 'overflow-hidden focus-within:ring-2' : 'overflow-hidden'}><Input className="focus-visible:ring-0" /></div>`,
        errors: [{ messageId: 'r2ClippedNoBorder' }, { messageId: 'r5NoRingRemoval' }],
      },
      // R2: focus-within:ring-2 on outer box does NOT exempt non-delegated button whose own ring still clips
      {
        code: `<div className="overflow-hidden rounded-lg border focus-within:ring-2"><Button>Save</Button></div>`,
        errors: [{ messageId: 'r2ClippedWithBorder' }],
      },
      // R2: focus-within:ring-2 on INNER wrapper inside overflow-hidden is itself clipped
      {
        code: `<div className="overflow-hidden"><div className="focus-within:ring-2"><Input className="focus-visible:ring-0" /></div></div>`,
        errors: [{ messageId: 'r2ClippedNoBorder' }],
      },
      // R2: ternary duplicate overflow-hidden is deduplicated in error message
      {
        code: `<div className={invalid ? 'overflow-hidden border' : 'overflow-hidden border'}><Button>Save</Button></div>`,
        errors: [
          {
            messageId: 'r2ClippedWithBorder',
            data: { overflow: 'overflow-hidden', minBufferPx: '4', sides: 'top/right/bottom/left', minBuffer: '0' },
          },
        ],
      },
      // R2: absolute corner button with borderline top-0.5 (2px) reports R5 borderline
      {
        code: `<div className="relative overflow-hidden"><Button className="absolute top-0.5 right-1.5">X</Button></div>`,
        errors: [{ messageId: 'r5BorderlineBuffer' }],
      },
      // R2: absolute button touching top-0 or stretched inset-x-0 is still caught
      {
        code: `<div className="relative overflow-hidden"><Button className="absolute top-0 right-1.5">X</Button></div>`,
        errors: [{ messageId: 'r2ClippedNoBorder' }],
      },
      {
        code: `<div className="relative overflow-hidden"><Button className="absolute inset-x-0 top-1.5">Bar</Button></div>`,
        errors: [{ messageId: 'r2ClippedNoBorder' }],
      },
      // R2: absolute button inside overflow-hidden WITHOUT positioning context is still caught
      {
        code: `<div className="overflow-hidden"><Button className="absolute top-1.5 right-1.5">X</Button></div>`,
        errors: [{ messageId: 'r2ClippedNoBorder' }],
      },
    ],
  })
})

test('no-clipped-focus-ring (Vue SFC: R1~R6)', () => {
  vueTester.run('no-clipped-focus-ring', rule, {
    valid: [
      {
        filename: 'Toolbar.vue',
        code: `<template><div class="no-scrollbar overflow-x-auto p-1 -m-1"><el-tabs><button>A</button></el-tabs></div></template>`,
      },
      {
        filename: 'ScrollOk.vue',
        code: `<template><el-scrollbar view-class="p-2"><el-input /></el-scrollbar></template>`,
      },
      {
        filename: 'BorderOk.vue',
        code: `<template><div class="overflow-hidden rounded-lg border p-2"><el-button>Save</el-button></div></template>`,
      },
      {
        filename: 'InsetAndHiddenOk.vue',
        code: `<template><div class="relative overflow-hidden rounded-lg border"><input type="file" hidden /><button class="focus-visible:ring-2 focus-visible:ring-inset">Row</button><button class="absolute top-1.5 right-1.5">X</button></div></template>`,
      },
    ],
    invalid: [
      // Vue R1: overflow-x-auto + el-tabs missing no-scrollbar & missing Y buffer
      {
        filename: 'BadBar.vue',
        code: `<template><div class="overflow-x-auto px-2"><el-tabs><button>A</button></el-tabs></div></template>`,
        errors: [
          { messageId: 'r1HorizontalBarScrollbar' },
          { messageId: 'r1HorizontalScrollYClip' },
        ],
      },
      // Vue R4: el-scrollbar missing buffer
      {
        filename: 'BadScroll.vue',
        code: `<template><el-scrollbar><el-input /></el-scrollbar></template>`,
        errors: [{ messageId: 'r4ClipComponentBuffer' }],
      },
      // Vue R2 + dynamic :class
      {
        filename: 'DynamicClass.vue',
        code: `<template><div :class="['overflow-hidden', { 'p-0': compact }]"><el-input /></div></template>`,
        errors: [{ messageId: 'r2ClippedNoBorder' }],
      },
      // Vue R5: focus:ring-0 workaround
      {
        filename: 'NoRing.vue',
        code: `<template><el-input class="focus:ring-0" /></template>`,
        errors: [{ messageId: 'r5NoRingRemoval' }],
      },
      // Vue R6: bordered overflow container with -m-1
      {
        filename: 'BorderNegMargin.vue',
        code: `<template><div class="overflow-hidden border p-1 -m-1"><el-input /></div></template>`,
        errors: [{ messageId: 'r6BorderWithNegativeMargin' }],
      },
      // Vue <script setup> const binding resolved in :class
      {
        filename: 'ScriptSetupBinding.vue',
        code: `<script setup>const BOX = 'overflow-hidden'</script><template><div :class="BOX"><el-input /></div></template>`,
        errors: [{ messageId: 'r2ClippedNoBorder' }],
      },
    ],
  })
})
