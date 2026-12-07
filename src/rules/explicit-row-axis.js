/**
 * Rule: @aidevlib/ui/explicit-row-axis
 * Flags components whose built-in layout defaults to `flex-col` (e.g. `Card`)
 * when `justify-between` / `justify-around` / `justify-evenly` is used without
 * explicitly declaring `flex-row` or `flex-col`.
 */

import { parseClassToken } from '../utils/class-analyzer.js'
import {
  createElementVisitor,
  createNameMatcher,
  getElementClassTokens,
  getElementName,
} from '../utils/ast.js'

export const DEFAULT_VERTICAL_FLEX_COMPONENTS = ['Card']

const SPREAD_JUSTIFY_CLASSES = new Set([
  'justify-between',
  'justify-around',
  'justify-evenly',
])

const EXPLICIT_DIRECTION_CLASSES = new Set([
  'flex-row',
  'flex-row-reverse',
  'flex-col',
  'flex-col-reverse',
])

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Require explicit `flex-row` or `flex-col` when using `justify-between/around/evenly` on vertical-flex components.',
      recommended: true,
    },
    schema: [
      {
        type: 'object',
        properties: {
          verticalFlexComponents: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      missingExplicitAxis:
        '`<{{name}}>` 默认内置纵向 `flex-col` 主轴，直接写 `{{justify}}` 而不声明方向会导致内容被上下拉开而非左右排布。请显式补上 `flex-row`（若确需纵向两端对齐，请显式写 `flex-col` 以消除歧义）。',
    },
  },

  create(context) {
    const rawOptions = context.options[0] || {}
    const isVerticalFlexComp = createNameMatcher(
      rawOptions.verticalFlexComponents && rawOptions.verticalFlexComponents.length > 0
        ? rawOptions.verticalFlexComponents
        : DEFAULT_VERTICAL_FLEX_COMPONENTS,
    )

    return createElementVisitor(context, (node, bindings) => {
      const name = getElementName(node)
      if (!isVerticalFlexComp(name)) return

      const tokens = getElementClassTokens(node, bindings)
      if (tokens.length === 0) return

      let matchedJustify = null
      let hasExplicitDirection = false

      for (const token of tokens) {
        const { modifiers, base } = parseClassToken(token)
        if (modifiers.length > 0) continue
        if (SPREAD_JUSTIFY_CLASSES.has(base)) matchedJustify = base
        if (EXPLICIT_DIRECTION_CLASSES.has(base)) hasExplicitDirection = true
      }

      if (matchedJustify && !hasExplicitDirection) {
        context.report({
          node,
          messageId: 'missingExplicitAxis',
          data: { name, justify: matchedJustify },
        })
      }
    })
  },
}
