import test from 'node:test'
import assert from 'node:assert/strict'
import {
  analyzeOverflow,
  getNegativeMargins,
  hasNegativeMargin,
  hasPositioningContext,
  hasScrollbarHiding,
  hasVisibleBorder,
  isHandwrittenCardShell,
  looksLikeCard,
  parseAbsoluteOffsets,
  parseClassToken,
  parsePadding,
  parseSpacingPx,
} from '../src/utils/class-analyzer.js'

test('parseSpacingPx converts standard Tailwind scale, arbitrary units, and semantic tokens', () => {
  assert.equal(parseSpacingPx('0'), 0)
  assert.equal(parseSpacingPx('px'), 1)
  assert.equal(parseSpacingPx('0.5'), 2)
  assert.equal(parseSpacingPx('1'), 4)
  assert.equal(parseSpacingPx('1.5'), 6)
  assert.equal(parseSpacingPx('2'), 8)
  assert.equal(parseSpacingPx('4'), 16)
  assert.equal(parseSpacingPx('[3px]'), 3)
  assert.equal(parseSpacingPx('[0.25rem]'), 4)
  assert.equal(parseSpacingPx('[1rem]'), 16)
  assert.equal(parseSpacingPx('[var(--spacing-card)]'), 16)
  assert.equal(parseSpacingPx('(--spacing-card)'), 16)
  assert.equal(parseSpacingPx('card'), 16)
})

test('parsePadding respects source-order overrides and ignores responsive prefixes', () => {
  const overridden = parsePadding(['p-4', 'pt-0', 'sm:pt-4'])
  assert.equal(overridden.top, 0)
  assert.equal(overridden.right, 16)
  assert.equal(overridden.bottom, 16)
  assert.equal(overridden.left, 16)
  assert.equal(overridden.minAll, 0)

  const defaultOverridden = parsePadding(['px-4', 'p-0'], 16)
  assert.equal(defaultOverridden.minAll, 0)

  const semantic = parsePadding(['p-card'])
  assert.equal(semantic.minAll, 16)

  const cssVar = parsePadding(['p-(--gutter)'])
  assert.equal(cssVar.minAll, 16)

  const importantZero = parsePadding(['p-2', '!pt-0'])
  assert.equal(importantZero.top, 0)
})

test('hasVisibleBorder excludes border-0, border-none, and border-transparent', () => {
  assert.equal(hasVisibleBorder(['border', 'border-border/80']), true)
  assert.equal(hasVisibleBorder(['border-2', 'border-zinc-200']), true)
  assert.equal(hasVisibleBorder(['border-b']), true)
  assert.equal(hasVisibleBorder(['border', 'border-0']), false)
  assert.equal(hasVisibleBorder(['border', 'border-none']), false)
  assert.equal(hasVisibleBorder(['border', 'border-transparent']), false)
  assert.equal(hasVisibleBorder(['border-0', 'border']), true)
  assert.equal(hasVisibleBorder(['dark:border']), false)
})

test('hasNegativeMargin detects non-zero negative margins only', () => {
  assert.equal(hasNegativeMargin(['-m-1']), true)
  assert.deepEqual(getNegativeMargins(['p-1', '-mx-1', '-my-1']), ['-mx-1', '-my-1'])
  assert.equal(hasNegativeMargin(['-m-0', 'sm:-m-1', 'm-2']), false)
})

test('looksLikeCard and isHandwrittenCardShell detect card shells accurately', () => {
  assert.equal(looksLikeCard(['rounded-xl', 'border', 'bg-card', 'shadow-sm']), true)
  assert.equal(looksLikeCard(['rounded-md', 'bg-accent']), true)
  assert.equal(looksLikeCard(['bg-muted/40']), false)

  assert.equal(isHandwrittenCardShell(['rounded-xl', 'border', 'bg-card']), true)
  assert.equal(isHandwrittenCardShell(['rounded-lg', 'border', 'shadow-sm']), true)
  assert.equal(isHandwrittenCardShell(['rounded-md', 'bg-accent']), false)
  assert.equal(isHandwrittenCardShell(['rounded-md', 'border', 'border-transparent', 'bg-card']), false)
})

test('parseClassToken handles arbitrary variants and exclamation modifiers', () => {
  const parsed = parseClassToken('data-[active=true]:border-l-2')
  assert.deepEqual(parsed.modifiers, ['data-[active=true]'])
  assert.equal(parsed.base, 'border-l-2')

  const imp = parseClassToken('p-0!')
  assert.equal(imp.base, 'p-0')
  assert.equal(imp.important, true)
})

test('analyzeOverflow and hasScrollbarHiding classify overflow modes and deduplicate tokens', () => {
  const hScroll = analyzeOverflow(['overflow-x-auto', 'no-scrollbar'])
  assert.equal(hScroll.isHorizontalScroll, true)
  assert.equal(hScroll.yMode, 'auto')
  assert.equal(hasScrollbarHiding(['overflow-x-auto', 'no-scrollbar']), true)

  const dedup = analyzeOverflow(['overflow-hidden', 'overflow-hidden'])
  assert.deepEqual(dedup.matchedTokens, ['overflow-hidden'])
})

test('hasPositioningContext and parseAbsoluteOffsets parse absolute inset/edge offsets safely', () => {
  assert.equal(hasPositioningContext(['relative', 'overflow-hidden']), true)
  assert.equal(hasPositioningContext(['relative', 'static']), false)
  assert.equal(hasPositioningContext(['sm:relative']), false)

  const corner = parseAbsoluteOffsets(['absolute', 'top-1.5', 'right-1.5'])
  assert.equal(corner.isAbsolute, true)
  assert.equal(corner.top, 6)
  assert.equal(corner.right, 6)
  assert.equal(corner.bottom, null)
  assert.equal(corner.left, null)
  assert.equal(corner.hasFullWidth, false)
  assert.equal(corner.hasFullHeight, false)

  const stretched = parseAbsoluteOffsets(['absolute', 'inset-x-0', 'top-1.5', 'w-full'])
  assert.equal(stretched.left, 0)
  assert.equal(stretched.right, 0)
  assert.equal(stretched.top, 6)
  assert.equal(stretched.hasFullWidth, true)

  const negAndKeyword = parseAbsoluteOffsets(['absolute', '-top-1', 'left-auto', 'right-full'])
  assert.equal(negAndKeyword.top, -4)
  assert.equal(negAndKeyword.left, null)
  assert.equal(negAndKeyword.right, null)
})
