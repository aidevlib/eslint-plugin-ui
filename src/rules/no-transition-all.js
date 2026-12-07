/**
 * Rule: @aidevlib/ui/no-transition-all
 * Disallows `transition-all` utility classes and inline `transition: all` styles
 * across React JSX and Vue SFC templates.
 */

import { parseClassToken } from '../utils/class-analyzer.js'
import {
  createElementVisitor,
  getElementClassTokens,
  getInlineStyleEntries,
} from '../utils/ast.js'

const TRANSITION_ALL_STYLE_RE = /(?:^|[,\s])all(?=$|[,\s])/i

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow `transition-all` class and inline `transition: all` styles; declare explicit animated properties instead.',
      recommended: true,
    },
    schema: [],
    messages: {
      noTransitionAllClass:
        '禁止使用 `{{token}}`，它会触发布局属性意外过渡并引发重排抖动。请改为显式过渡类（如 `transition-colors`、`transition-opacity`、`transition-transform` 或 `transition-[transform,opacity]`）。',
      noTransitionAllStyle:
        '禁止在内联样式中使用 `{{property}}: {{value}}`。请显式指定需要过渡的合成属性（如 `transform, opacity` 或 `background-color`）。',
    },
  },

  create(context) {
    return createElementVisitor(context, (node, bindings) => {
      const tokens = getElementClassTokens(node, bindings)
      const offendingToken = tokens.find((token) => parseClassToken(token).base === 'transition-all')
      if (offendingToken) {
        context.report({
          node,
          messageId: 'noTransitionAllClass',
          data: { token: offendingToken },
        })
      }

      const styleEntries = getInlineStyleEntries(node)
      for (const entry of styleEntries) {
        const propLower = entry.property.toLowerCase()
        if (
          (propLower === 'transition' ||
            propLower === 'transitionproperty' ||
            propLower === 'transition-property') &&
          TRANSITION_ALL_STYLE_RE.test(entry.value)
        ) {
          context.report({
            node: entry.node || node,
            messageId: 'noTransitionAllStyle',
            data: { property: entry.property, value: entry.value },
          })
        }
      }
    })
  },
}
