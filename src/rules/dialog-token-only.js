/**
 * Rule: @aidevlib/ui/dialog-token-only
 * Disallows hardcoded width/height/overflow overrides on Dialog/Sheet shells
 * and bans wrapping DialogHeader + DialogBody + DialogFooter inside a raw <form>.
 */

import { parseClassToken } from '../utils/class-analyzer.js'
import {
  createElementVisitor,
  createNameMatcher,
  getAncestorElements,
  getChildElements,
  getElementClassTokens,
  getElementName,
} from '../utils/ast.js'

export const DEFAULT_SHELL_COMPONENTS = [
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
]

export const DEFAULT_HEADER_COMPONENTS = ['DialogHeader', 'SheetHeader', 'DrawerHeader']
export const DEFAULT_BODY_COMPONENTS = ['DialogBody', 'SheetBody', 'DrawerBody']
export const DEFAULT_FOOTER_COMPONENTS = ['DialogFooter', 'SheetFooter', 'DrawerFooter']

const DIMENSION_CLASS_RE = /^(?:min-|max-)?(?:w|h)-/
const OVERFLOW_CLASS_RE = /^overflow(?:-[xy])?-/

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Enforce design-token dialog/sheet sizing and valid flex-column header/body/footer form structure.',
      recommended: true,
    },
    schema: [
      {
        type: 'object',
        properties: {
          shellComponents: { type: 'array', items: { type: 'string' } },
          headerComponents: { type: 'array', items: { type: 'string' } },
          bodyComponents: { type: 'array', items: { type: 'string' } },
          footerComponents: { type: 'array', items: { type: 'string' } },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      noShellOverride:
        '禁止在弹窗/抽屉外壳 `<{{name}}>` 上手写尺寸或溢出覆盖类 `{{tokens}}`。请改用统一尺寸档位令牌（如 `size="sm" | "md" | "lg"`），并由内部主体槽位负责滚动。',
      noFormWrappingChrome:
        '禁止在 `<{{shell}}>` 内用原生 `<form>` 直接包裹页眉/主体/页脚结构（会破坏纵向三段式 Flex 滚动布局与吸底页脚）。请保持 Header/Body/Footer 直出，并将 `<form id="...">` 置于 Body 内部、Footer 提交按钮用 `form="..."` 关联。',
    },
  },

  create(context) {
    const rawOptions = context.options[0] || {}
    const isShell = createNameMatcher([
      ...DEFAULT_SHELL_COMPONENTS,
      ...(rawOptions.shellComponents || []),
    ])
    const isHeader = createNameMatcher([
      ...DEFAULT_HEADER_COMPONENTS,
      ...(rawOptions.headerComponents || []),
    ])
    const isBody = createNameMatcher([
      ...DEFAULT_BODY_COMPONENTS,
      ...(rawOptions.bodyComponents || []),
    ])
    const isFooter = createNameMatcher([
      ...DEFAULT_FOOTER_COMPONENTS,
      ...(rawOptions.footerComponents || []),
    ])

    function inspectDialogRegions(root) {
      let hasHeader = false
      let hasBody = false
      let hasFooter = false

      const stack = [...getChildElements(root)]
      while (stack.length > 0) {
        const cur = stack.pop()
        const curName = getElementName(cur)
        if (isHeader(curName)) hasHeader = true
        else if (isBody(curName)) hasBody = true
        else if (isFooter(curName)) hasFooter = true
        else if (!isShell(curName)) {
          stack.push(...getChildElements(cur))
        }
      }

      return { hasHeader, hasBody, hasFooter }
    }

    return createElementVisitor(context, (node, bindings) => {
      const name = getElementName(node)

      // Check 1: Hardcoded w/h/min/max/overflow on dialog/sheet shells
      if (isShell(name)) {
        const tokens = getElementClassTokens(node, bindings)
        const offending = tokens.filter((token) => {
          const { base } = parseClassToken(token)
          return DIMENSION_CLASS_RE.test(base) || OVERFLOW_CLASS_RE.test(base)
        })
        if (offending.length > 0) {
          context.report({
            node,
            messageId: 'noShellOverride',
            data: {
              name,
              tokens: offending.join(', '),
            },
          })
        }
        return
      }

      // Check 2: Raw <form> inside dialog/sheet shell wrapping Header + Body + Footer
      if (name === 'form') {
        const shellAncestor = getAncestorElements(node).find((anc) =>
          isShell(getElementName(anc)),
        )
        if (!shellAncestor) return

        const { hasHeader, hasBody, hasFooter } = inspectDialogRegions(node)
        const regionCount = Number(hasHeader) + Number(hasBody) + Number(hasFooter)
        if (regionCount >= 2) {
          context.report({
            node,
            messageId: 'noFormWrappingChrome',
            data: {
              shell: getElementName(shellAncestor),
            },
          })
        }
      }
    })
  },
}
