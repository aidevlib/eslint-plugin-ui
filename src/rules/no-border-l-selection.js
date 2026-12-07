/**
 * Rule: @aidevlib/ui/no-border-l-selection
 * Disallows left accent indicator bars (`border-l-2`, `before:w-[2px]`) and
 * resting outer rings (`ring-1`) on active/selected navigation, tree, or list items.
 */

import { parseClassToken } from '../utils/class-analyzer.js'
import {
  createElementVisitor,
  getElementClassTokens,
  hasTruthyAttribute,
} from '../utils/ast.js'

const SELECTION_STATE_ATTRS = [
  'aria-selected',
  'aria-current',
  'data-active',
  'data-selected',
]

const SELECTION_VARIANT_MODIFIERS = [
  'aria-selected',
  'aria-current',
  'data-[active=true]',
  'data-[selected=true]',
  'data-[state=active]',
  'data-active',
  'data-selected',
]

const FOCUS_MODIFIERS = new Set(['focus', 'focus-visible', 'focus-within'])

function isFocusModifier(mod) {
  return (
    FOCUS_MODIFIERS.has(mod) ||
    /^(?:group|peer)-focus(?:-visible|-within)?(?:\/[\w-]+)?$/.test(mod) ||
    /^has-\[.*focus(?:-visible|-within)?.*\]$/.test(mod)
  )
}

function isSelectionVariantModifier(mod) {
  return SELECTION_VARIANT_MODIFIERS.some((prefix) => mod === prefix || mod.startsWith(`${prefix}:`))
}

function isLeftAccentBarBase(base) {
  if (
    base === 'border-l-0' ||
    base === 'border-l-none' ||
    base === 'border-l-transparent' ||
    base === 'border-s-0' ||
    base === 'border-s-none' ||
    base === 'border-s-transparent'
  ) {
    return false
  }
  return (
    base === 'border-l' ||
    base === 'border-s' ||
    /^border-[ls]-(?:[1-9]\d*|\[(?:\d*\.)?[1-9]\d*(?:px|rem|em)\])$/.test(base)
  )
}

function isPseudoBarToken(parsed) {
  const hasPseudo = parsed.modifiers.some((m) => m === 'before' || m === 'after')
  if (!hasPseudo) return false
  return /^w-(?:0\.5|1|px|\[(?:[1-4])px\])$/.test(parsed.base)
}

function isRestingSelectionRing(parsed) {
  if (parsed.modifiers.some(isFocusModifier)) return false
  if (parsed.base === 'ring-0' || parsed.base === 'ring-none' || parsed.base === 'ring-transparent') {
    return false
  }
  return parsed.base === 'ring' || /^ring-[12]$/.test(parsed.base)
}

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow left accent bars (`border-l-*` / `before:w-[2px]`) and outer rings (`ring-1`) on selected navigation, tree, or list rows.',
      recommended: true,
    },
    schema: [],
    messages: {
      noLeftAccentBar:
        '选中态禁止添加左侧指示竖条 `{{token}}`。请统一使用纯净无边框圆角浅底（如 `rounded-md bg-accent font-medium text-foreground`）。',
      noSelectionOutlineRing:
        '选中态禁止添加外圈描边 `{{token}}`（焦点态请仅使用 `focus-visible:ring-*`）。请改用无边框圆角浅底填充（如 `rounded-md bg-accent`）。',
    },
  },

  create(context) {
    return createElementVisitor(context, (node, bindings) => {
      const hasSelectionAttr = hasTruthyAttribute(node, SELECTION_STATE_ATTRS)
      const tokens = getElementClassTokens(node, bindings)
      if (tokens.length === 0) return

      for (const token of tokens) {
        const parsed = parseClassToken(token)
        const hasSelectionVariant = parsed.modifiers.some(isSelectionVariantModifier)

        if (!hasSelectionAttr && !hasSelectionVariant) continue

        if (isLeftAccentBarBase(parsed.base) || isPseudoBarToken(parsed)) {
          context.report({
            node,
            messageId: 'noLeftAccentBar',
            data: { token },
          })
          return
        }

        if (isRestingSelectionRing(parsed)) {
          context.report({
            node,
            messageId: 'noSelectionOutlineRing',
            data: { token },
          })
          return
        }
      }
    })
  },
}
