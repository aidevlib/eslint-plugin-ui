/**
 * Rule: @aidevlib/ui/no-nested-card
 * Enforces max 1 container layer: disallows cards nested inside Cards, Dialogs,
 * or Sheets/Drawers across React JSX and Vue SFC templates.
 */

import { isHandwrittenCardShell } from '../utils/class-analyzer.js'
import {
  createElementVisitor,
  createNameMatcher,
  getAncestorElements,
  getElementClassTokens,
  getElementName,
} from '../utils/ast.js'

export const DEFAULT_CARD_COMPONENTS = [
  'Card',
  'ElCard',
  'el-card',
  'ACard',
  'a-card',
  'NCard',
  'n-card',
]

export const DEFAULT_CONTAINER_COMPONENTS = [
  'DialogContent',
  'SheetContent',
  'DrawerContent',
  'ElDialog',
  'el-dialog',
  'ElDrawer',
  'el-drawer',
  'AModal',
  'a-modal',
  'ADrawer',
  'a-drawer',
  'NModal',
  'n-modal',
  'NDrawer',
  'n-drawer',
]

const STRUCTURAL_CONTAINER_TAGS = new Set([
  'div',
  'section',
  'article',
  'aside',
  'main',
  'li',
  'fieldset',
  'form',
])

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow nesting card components or handwritten card shells inside Cards, Dialogs, or Sheets/Drawers.',
      recommended: true,
    },
    schema: [
      {
        type: 'object',
        properties: {
          cardComponents: { type: 'array', items: { type: 'string' } },
          containerComponents: { type: 'array', items: { type: 'string' } },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      nestedInContainer:
        '容器最多一层：弹窗/抽屉 `<{{ancestor}}>` 本身已是容器，禁止内部再嵌套卡片 `<{{target}}>`。请改用间距阶梯、1px 分隔线或无边框无圆角浅底色分层。',
      nestedInCard:
        '禁止卡片套卡片：`<{{target}}>` 位于外层卡片 `<{{ancestor}}>` 内部。请拆除内层卡片容器，改用间距、字阶、1px 分隔线或整区淡底色分区。',
    },
  },

  create(context) {
    const rawOptions = context.options[0] || {}
    const isCardComponent = createNameMatcher([
      ...DEFAULT_CARD_COMPONENTS,
      ...(rawOptions.cardComponents || []),
    ])
    const isContainerComponent = createNameMatcher([
      ...DEFAULT_CONTAINER_COMPONENTS,
      ...(rawOptions.containerComponents || []),
    ])

    function isCardElement(node, bindings) {
      const name = getElementName(node)
      if (isCardComponent(name)) return true
      if (!STRUCTURAL_CONTAINER_TAGS.has(name)) return false
      const tokens = getElementClassTokens(node, bindings)
      return isHandwrittenCardShell(tokens)
    }

    return createElementVisitor(context, (node, bindings) => {
      if (!isCardElement(node, bindings)) return

      const targetName = getElementName(node)
      const ancestors = getAncestorElements(node)
      for (const ancestor of ancestors) {
        const ancName = getElementName(ancestor)
        if (isContainerComponent(ancName)) {
          context.report({
            node,
            messageId: 'nestedInContainer',
            data: { ancestor: ancName, target: targetName },
          })
          return
        }
        if (isCardElement(ancestor, bindings)) {
          context.report({
            node,
            messageId: 'nestedInCard',
            data: { ancestor: ancName, target: targetName },
          })
          return
        }
      }
    })
  },
}
