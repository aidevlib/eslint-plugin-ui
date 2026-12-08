/**
 * Rule: @aidevlib/ui/no-clipped-focus-ring
 * Enforces R1~R6 static guardrails preventing focus rings from being clipped by
 * overflow/scroll containers or black-box scrollbar wrappers (React JSX & Vue SFC).
 */

import {
  analyzeOverflow,
  getNegativeMargins,
  hasPositioningContext,
  hasScrollbarHiding,
  hasVisibleBorder,
  parseAbsoluteOffsets,
  parseClassToken,
  parsePadding,
  parsePositiveMargin,
} from '../utils/class-analyzer.js'
import {
  createElementVisitor,
  createNameMatcher,
  elementAllBranchesMatch,
  findAttributes,
  getAncestorElements,
  getChildElements,
  getElementClassTokens,
  getElementName,
  getStaticAttributeValue,
  hasInteractiveFocusAttr,
  hasNegativeTabIndex,
  isStaticallyHiddenElement,
  toKebabCase,
} from '../utils/ast.js'

export const DEFAULT_FOCUSABLE_COMPONENTS = [
  'input',
  'textarea',
  'select',
  'button',
  'a',
  'summary',
  'Input',
  'Textarea',
  'Select',
  'SelectTrigger',
  'Button',
  'Checkbox',
  'Switch',
  'RadioGroupItem',
  'Combobox',
  'ComboboxInput',
  'Slider',
  'TabsTrigger',
  'SegmentedControl',
  'SearchInput',
  'ElInput',
  'el-input',
  'ElSelect',
  'el-select',
  'ElButton',
  'el-button',
  'ElCheckbox',
  'el-checkbox',
  'ElSwitch',
  'el-switch',
  'ElDatePicker',
  'el-date-picker',
  'ElInputNumber',
  'el-input-number',
  'ElCascader',
  'el-cascader',
  'ElAutocomplete',
  'el-autocomplete',
  'AInput',
  'a-input',
  'ASelect',
  'a-select',
  'AButton',
  'a-button',
  'NInput',
  'n-input',
  'NSelect',
  'n-select',
  'NButton',
  'n-button',
]

export const DEFAULT_HORIZONTAL_BAR_COMPONENTS = [
  'TabsList',
  'SegmentedControl',
  'ElTabs',
  'el-tabs',
  'ElSegmented',
  'el-segmented',
  'ASegmented',
  'a-segmented',
]

export const DEFAULT_CLIP_COMPONENTS = [
  'ScrollArea',
  'ElScrollbar',
  'el-scrollbar',
  'NScrollbar',
  'n-scrollbar',
]

export const DEFAULT_TABS_CONTENT_COMPONENTS = [
  'TabsContent',
  'ElTabPane',
  'el-tab-pane',
  'ATabPane',
  'a-tab-pane',
  'NTabPane',
  'n-tab-pane',
]

export const DEFAULT_DIALOG_BODY_COMPONENTS = ['DialogBody', 'ModalBody']
export const DEFAULT_SHEET_BODY_COMPONENTS = ['SheetBody', 'DrawerBody']
export const DEFAULT_FOCUS_RING_HOST_COMPONENTS = ['InputGroup']

const DEFAULT_SHEET_BODY_PADDING = { top: 0, right: 16, bottom: 16, left: 16 }

export const DEFAULT_PADDED_COMPONENTS = {
  DialogBody: 16,
  ModalBody: 16,
  DialogContent: 16,
  SheetContent: 16,
  SheetBody: DEFAULT_SHEET_BODY_PADDING,
  DrawerBody: DEFAULT_SHEET_BODY_PADDING,
  CardContent: 16,
  ElDialog: 16,
  'el-dialog': 16,
  ElDrawer: 16,
  'el-drawer': 16,
}

const CLIP_CLASS_ATTRS = [
  'className',
  'class',
  'viewportClassName',
  'viewport-class',
  'contentClassName',
  'content-class',
  'viewClass',
  'view-class',
  'wrapClass',
  'wrap-class',
]

function isFocusRingRemovalToken(token) {
  const { modifiers, base } = parseClassToken(token)
  const hasFocusMod = modifiers.some((m) => m === 'focus' || m === 'focus-visible')
  if (!hasFocusMod) return false
  return base === 'ring-0' || base === 'ring-none' || base === 'ring-transparent'
}

function isInsetFocusRingToken(token) {
  const { modifiers, base } = parseClassToken(token)
  if (base !== 'ring-inset') return false
  if (modifiers.length === 0) return true
  return modifiers.some(
    (m) =>
      m === 'focus' ||
      m === 'focus-visible' ||
      m === 'focus-within' ||
      /^(?:group|peer)-focus(?:-visible|-within)?(?:\/[\w-]+)?$/.test(m),
  )
}

function hasOutwardRingOffsetToken(token) {
  const { base } = parseClassToken(token)
  return /^ring-offset-(?:[1-9]\d*|\[(?:\d*\.)?[1-9]\d*(?:px|rem|em)\])$/.test(base)
}

function hasOutwardFocusOutlineToken(token) {
  const { modifiers, base } = parseClassToken(token)
  const hasFocusMod = modifiers.some((m) => m === 'focus' || m === 'focus-visible')
  if (!hasFocusMod) return false
  return (
    base === 'outline' ||
    /^outline-(?:[1-9]\d*|\[(?:\d*\.)?[1-9]\d*(?:px|rem|em)\])$/.test(base)
  )
}

function hasInsetFocusRing(node, bindings, tokens) {
  if (!elementAllBranchesMatch(node, bindings, isInsetFocusRingToken)) {
    return false
  }
  if (tokens.some(hasOutwardRingOffsetToken)) return false
  if (tokens.some(hasOutwardFocusOutlineToken)) return false
  return true
}

function isFocusRingHostToken(token) {
  const { modifiers, base } = parseClassToken(token)
  const hasHostFocusMod = modifiers.some(
    (m) => m === 'focus-within' || /^has-\[.*focus(?:-visible|-within)?.*\]$/.test(m),
  )
  if (!hasHostFocusMod) return false
  if (base === 'ring-0' || base === 'ring-none' || base === 'ring-transparent') return false
  return base === 'ring' || /^ring-(?:[1-9]\d*|\[(?:\d*\.)?[1-9]\d*(?:px|rem|em)\])$/.test(base)
}

function isFocusRingHostElement(node, bindings, isFocusRingHostName) {
  if (findAttributes(node, ['data-focus-ring-host']).length > 0) return true
  if (findAttributes(node, ['data-slot']).some((a) => getStaticAttributeValue(a) === 'input-group')) {
    return true
  }
  if (isFocusRingHostName(getElementName(node))) return true
  return elementAllBranchesMatch(node, bindings, isFocusRingHostToken)
}

function isSelfDelegatedFocusControl(node, bindings) {
  const slotAttrs = findAttributes(node, ['data-slot'])
  if (slotAttrs.some((a) => getStaticAttributeValue(a) === 'input-group-control')) {
    return true
  }
  if (findAttributes(node, ['data-focus-ring-delegated']).length > 0) {
    return true
  }
  return elementAllBranchesMatch(node, bindings, isFocusRingRemovalToken)
}

function isDelegatedFocusRingControl(node, bindings, isFocusRingHostName) {
  const slotAttrs = findAttributes(node, ['data-slot'])
  if (slotAttrs.some((a) => getStaticAttributeValue(a) === 'input-group-control')) {
    return true
  }
  if (findAttributes(node, ['data-focus-ring-delegated']).length > 0) {
    return true
  }
  const ancestors = getAncestorElements(node)
  const limit = Math.min(ancestors.length, 4)
  for (let i = 0; i < limit; i++) {
    if (isFocusRingHostElement(ancestors[i], bindings, isFocusRingHostName)) {
      return true
    }
  }
  return false
}

function hasFocusRingHostAtOrAbove(rootNode, bindings, isFocusRingHostName) {
  if (isFocusRingHostElement(rootNode, bindings, isFocusRingHostName)) {
    return true
  }
  const ancestors = getAncestorElements(rootNode)
  const limit = Math.min(ancestors.length, 3)
  for (let i = 0; i < limit; i++) {
    if (isFocusRingHostElement(ancestors[i], bindings, isFocusRingHostName)) {
      return true
    }
  }
  return false
}

function lookupDefaultPadding(name, paddedMap, fallback = 0) {
  if (!name) return fallback
  if (Object.prototype.hasOwnProperty.call(paddedMap, name)) {
    return paddedMap[name]
  }
  const kebab = toKebabCase(name)
  for (const [key, val] of Object.entries(paddedMap)) {
    if (toKebabCase(key) === kebab) return val
  }
  return fallback
}

function isTablistRole(node) {
  const roleAttrs = findAttributes(node, ['role'])
  return roleAttrs.some((a) => getStaticAttributeValue(a) === 'tablist')
}

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Prevent focus rings from being clipped by overflow/scroll containers or scrollbar wrappers (R1~R6).',
      recommended: true,
    },
    schema: [
      {
        type: 'object',
        properties: {
          minBufferPx: { type: 'number', minimum: 1 },
          focusableComponents: { type: 'array', items: { type: 'string' } },
          horizontalBarComponents: { type: 'array', items: { type: 'string' } },
          clipComponents: { type: 'array', items: { type: 'string' } },
          tabsContentComponents: { type: 'array', items: { type: 'string' } },
          dialogBodyComponents: { type: 'array', items: { type: 'string' } },
          sheetBodyComponents: { type: 'array', items: { type: 'string' } },
          focusRingHostComponents: { type: 'array', items: { type: 'string' } },
          paddedComponents: {
            type: 'object',
            additionalProperties: {
              oneOf: [
                { type: 'number' },
                {
                  type: 'object',
                  properties: {
                    top: { type: 'number' },
                    right: { type: 'number' },
                    bottom: { type: 'number' },
                    left: { type: 'number' },
                  },
                },
              ],
            },
          },
          subrules: {
            type: 'object',
            properties: {
              r1: { type: 'boolean' },
              r2: { type: 'boolean' },
              r3: { type: 'boolean' },
              r4: { type: 'boolean' },
              r5: { type: 'boolean' },
              r6: { type: 'boolean' },
            },
            additionalProperties: false,
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      r1HorizontalScrollYClip:
        '[R1] `{{overflow}}` 会隐式将纵轴变为 `overflow-y: auto` 裁切子控件聚焦环（当前最小留白 {{minBuffer}}px < {{minBufferPx}}px）。无可见边框容器请补齐 `p-1 -m-1`（或 `py-1 -my-1`），有边框容器请改用内部留白 >= {{minBufferPx}}px。',
      r1HorizontalBarScrollbar:
        '[R1] 横向滚动分段/标签栏容器缺少 `no-scrollbar`（或 `scrollbar-none`），经典滚动条下易出现亚像素幽灵横滚条。请补充 `no-scrollbar` 并在宽屏断点恢复 `sm:overflow-visible`。',
      r2ClippedNoBorder:
        '[R2] 无边框裁切容器（`{{overflow}}`）内含可聚焦控件，但缺少 >= {{minBufferPx}}px 聚焦环缓冲（缺失边：{{sides}}）。若仅用于 Flex 限高，请删除多余 `overflow-hidden` 仅保留 `min-h-0`；确需滚动/裁切请补齐 `p-1 -m-1`（或单侧 `px-1 -mx-1` / `py-1 -my-1`）。',
      r2ClippedWithBorder:
        '[R2] 带可见边框的裁切容器（`{{overflow}}`）内含可聚焦控件，但内部缓冲不足 {{minBufferPx}}px（缺失边：{{sides}}）。带边框容器严禁使用 `-m-1` 负外边距，请直接补充内部留白 >= {{minBufferPx}}px（如 `p-1` / `p-2`）或用 `focus-within:ring-*` 上提聚焦环。',
      r3TabsContentClip:
        '[R3] 标签页内容区 `<{{name}}>` 启用了 `{{overflow}}` 且内含可聚焦控件，但聚焦环缓冲不足 {{minBufferPx}}px（缺失边：{{sides}}）。请移除多余 `overflow-hidden` 或补齐 >= {{minBufferPx}}px 缓冲（无边框可用 `p-1 -m-1`）。',
      r3DialogBodyNestedOverflow:
        '[R3] 弹窗主体 `<{{dialogBody}}>` 内嵌套了零内边距 `overflow-hidden` 容器且包含可聚焦控件（缺失边：{{sides}}），会废掉外层安全留白。请删除多余 `overflow-hidden`（保留 `min-h-0`）或补齐 >= {{minBufferPx}}px 缓冲。',
      r3SheetBodyTopPadding:
        '[R3] 抽屉主体 `<{{name}}>` 包含可聚焦控件但缺少顶部聚焦环留白（当前顶部 {{top}}px < {{minBufferPx}}px），首行输入框/按钮上沿聚焦环将被抽屉顶边裁切。请补充 `pt-1` 或 `pt-2` 以上内边距。',
      r4ClipComponentBuffer:
        '[R4] 黑盒滚动组件 `<{{name}}>` 内含可聚焦控件，但合并 `className`/`viewportClassName`/`contentClassName` 后缓冲不足 {{minBufferPx}}px（缺失边：{{sides}}）。请给内容/视口层补齐 `p-1`（>= {{minBufferPx}}px）并在无边框外层按需配 `-m-1`。',
      r5BorderlineBuffer:
        '[R5] 裁切容器聚焦环缓冲处于临界值 {{minBuffer}}px（1px~{{maxBorderline}}px），在 125%/150% 缩放下 `ring-[3px]` 仍会被裁切。请至少提升至 {{minBufferPx}}px（如 `p-1`）。',
      r5NoRingRemoval:
        '[R5] 严禁在可聚焦控件 `<{{name}}>` 上通过 `{{token}}` 移除聚焦环来规避裁切问题，请保留聚焦环并为外层裁切容器补齐 >= {{minBufferPx}}px 缓冲。',
      r6BorderWithNegativeMargin:
        '[R6] 带可见边框的裁切容器严禁同时使用负外边距 `{{margins}}`（会将边框撑出 16px 对齐参考线）。请移除负外边距，改用内部留白 >= {{minBufferPx}}px 或将滚动裁切下沉至内部无框容器。',
    },
  },

  create(context) {
    const rawOptions = context.options[0] || {}
    const minBufferPx = rawOptions.minBufferPx ?? 4
    const subrules = {
      r1: rawOptions.subrules?.r1 ?? true,
      r2: rawOptions.subrules?.r2 ?? true,
      r3: rawOptions.subrules?.r3 ?? true,
      r4: rawOptions.subrules?.r4 ?? true,
      r5: rawOptions.subrules?.r5 ?? true,
      r6: rawOptions.subrules?.r6 ?? true,
    }

    const isFocusableName = createNameMatcher([
      ...DEFAULT_FOCUSABLE_COMPONENTS,
      ...(rawOptions.focusableComponents || []),
    ])
    const isHorizontalBarName = createNameMatcher([
      ...DEFAULT_HORIZONTAL_BAR_COMPONENTS,
      ...(rawOptions.horizontalBarComponents || []),
    ])
    const isClipComponentName = createNameMatcher([
      ...DEFAULT_CLIP_COMPONENTS,
      ...(rawOptions.clipComponents || []),
    ])
    const isTabsContentName = createNameMatcher([
      ...DEFAULT_TABS_CONTENT_COMPONENTS,
      ...(rawOptions.tabsContentComponents || []),
    ])
    const isDialogBodyName = createNameMatcher([
      ...DEFAULT_DIALOG_BODY_COMPONENTS,
      ...(rawOptions.dialogBodyComponents || []),
    ])
    const isSheetBodyName = createNameMatcher([
      ...DEFAULT_SHEET_BODY_COMPONENTS,
      ...(rawOptions.sheetBodyComponents || []),
    ])
    const isFocusRingHostName = createNameMatcher([
      ...DEFAULT_FOCUS_RING_HOST_COMPONENTS,
      ...(rawOptions.focusRingHostComponents || []),
    ])
    const paddedComponents = {
      ...DEFAULT_PADDED_COMPONENTS,
      ...(rawOptions.paddedComponents || {}),
    }

    function isFocusableElement(node, bindings) {
      if (isStaticallyHiddenElement(node, bindings) || hasNegativeTabIndex(node)) {
        return false
      }
      const name = getElementName(node)
      if (isFocusableName(name)) return true
      return hasInteractiveFocusAttr(node)
    }

    function hasHorizontalBarDescendant(node) {
      const stack = [...getChildElements(node)]
      while (stack.length > 0) {
        const cur = stack.pop()
        const curName = getElementName(cur)
        if (isHorizontalBarName(curName) || isTablistRole(cur)) return true
        stack.push(...getChildElements(cur))
      }
      return false
    }

    /**
     * Walk descendants tracking cumulative padding between `rootNode` and each
     * focusable descendant. Stops at nested clipping containers (which are checked
     * independently) so only genuine unbuffered paths trigger violations.
     */
    function findUnbufferedFocusable(rootNode, rootPadding, bindings) {
      let worst = null
      const rootTokens = getElementClassTokens(rootNode, bindings)
      const initialPosAcc = hasPositioningContext(rootTokens)
        ? { top: 0, right: 0, bottom: 0, left: 0 }
        : null
      const hostAtOrAboveRoot = hasFocusRingHostAtOrAbove(rootNode, bindings, isFocusRingHostName)

      function dfs(children, acc, posAcc) {
        for (const child of children) {
          const childName = getElementName(child)
          const childTokens = getElementClassTokens(child, bindings)

          if (isStaticallyHiddenElement(child, bindings)) {
            continue
          }

          if (isFocusableElement(child, bindings)) {
            // Exempt controls whose focus ring is drawn inset inside their own box
            if (hasInsetFocusRing(child, bindings, childTokens)) {
              continue
            }
            // Exempt controls that explicitly delegate their focus ring to a host at or outside `rootNode`
            if (hostAtOrAboveRoot && isSelfDelegatedFocusControl(child, bindings)) {
              continue
            }

            let eff
            const abs = parseAbsoluteOffsets(childTokens)
            if (abs.isAbsolute && posAcc !== null) {
              const hasVertXor = (abs.top !== null) !== (abs.bottom !== null)
              const hasHorizXor = (abs.left !== null) !== (abs.right !== null)
              const isCornerAnchored =
                hasVertXor && hasHorizXor && !abs.hasFullWidth && !abs.hasFullHeight

              if (isCornerAnchored) {
                eff = {
                  top: abs.top !== null ? posAcc.top + abs.top : Infinity,
                  right: abs.right !== null ? posAcc.right + abs.right : Infinity,
                  bottom: abs.bottom !== null ? posAcc.bottom + abs.bottom : Infinity,
                  left: abs.left !== null ? posAcc.left + abs.left : Infinity,
                }
              } else {
                eff = {
                  top: abs.top !== null ? posAcc.top + abs.top : posAcc.top,
                  right: abs.right !== null ? posAcc.right + abs.right : posAcc.right,
                  bottom: abs.bottom !== null ? posAcc.bottom + abs.bottom : posAcc.bottom,
                  left: abs.left !== null ? posAcc.left + abs.left : posAcc.left,
                }
              }
            } else {
              const margin = parsePositiveMargin(childTokens)
              eff = {
                top: acc.top + margin.top,
                right: acc.right + margin.right,
                bottom: acc.bottom + margin.bottom,
                left: acc.left + margin.left,
              }
            }

            const missingSides = []
            if (eff.top < minBufferPx) missingSides.push('top')
            if (eff.right < minBufferPx) missingSides.push('right')
            if (eff.bottom < minBufferPx) missingSides.push('bottom')
            if (eff.left < minBufferPx) missingSides.push('left')

            if (missingSides.length > 0) {
              const minBuffer = Math.min(eff.top, eff.right, eff.bottom, eff.left)
              const minY = Math.min(eff.top, eff.bottom)
              if (!worst || minBuffer < worst.minBuffer) {
                worst = { node: child, missingSides, minBuffer, minY, eff }
              }
            }
            continue
          }

          // Stop at nested clipping containers (they are audited on their own visit)
          const childOverflow = analyzeOverflow(childTokens)
          if (childOverflow.isAnyClip || isClipComponentName(childName)) {
            continue
          }

          const childDefaultPad = lookupDefaultPadding(childName, paddedComponents)
          const childPad = parsePadding(childTokens, childDefaultPad)
          const nextAcc = {
            top: acc.top + childPad.top,
            right: acc.right + childPad.right,
            bottom: acc.bottom + childPad.bottom,
            left: acc.left + childPad.left,
          }
          const nextPosAcc = hasPositioningContext(childTokens)
            ? { top: acc.top, right: acc.right, bottom: acc.bottom, left: acc.left }
            : posAcc
          dfs(getChildElements(child), nextAcc, nextPosAcc)
        }
      }

      dfs(
        getChildElements(rootNode),
        {
          top: rootPadding.top,
          right: rootPadding.right,
          bottom: rootPadding.bottom,
          left: rootPadding.left,
        },
        initialPosAcc,
      )
      return worst
    }

    function reportBorderlineOr(node, worst, fallbackMessageId, data) {
      if (subrules.r5 && worst.minBuffer > 0 && worst.minBuffer < minBufferPx) {
        context.report({
          node,
          messageId: 'r5BorderlineBuffer',
          data: {
            minBuffer: String(worst.minBuffer),
            maxBorderline: String(minBufferPx - 1),
            minBufferPx: String(minBufferPx),
          },
        })
        return
      }
      context.report({
        node,
        messageId: fallbackMessageId,
        data: {
          ...data,
          minBufferPx: String(minBufferPx),
          sides: worst.missingSides.join('/'),
          minBuffer: String(worst.minBuffer),
        },
      })
    }

    return createElementVisitor(context, (node, bindings) => {
      const name = getElementName(node)
      const tokens = getElementClassTokens(node, bindings)
      const overflow = analyzeOverflow(tokens)
      const isClipComp = isClipComponentName(name)
      const bordered = hasVisibleBorder(tokens)

      // R5b: Ban focus ring removal evasion on focusable controls (exempt composite focus-within hosts)
      if (
        subrules.r5 &&
        isFocusableElement(node, bindings) &&
        !isDelegatedFocusRingControl(node, bindings, isFocusRingHostName)
      ) {
        const removedToken = tokens.find(isFocusRingRemovalToken)
        if (removedToken) {
          context.report({
            node,
            messageId: 'r5NoRingRemoval',
            data: {
              name,
              token: removedToken,
              minBufferPx: String(minBufferPx),
            },
          })
        }
      }

      // R6: Visible border + negative margin on any clipping container
      if (subrules.r6 && (overflow.isAnyClip || isClipComp) && bordered) {
        const negMargins = getNegativeMargins(tokens)
        if (negMargins.length > 0) {
          context.report({
            node,
            messageId: 'r6BorderWithNegativeMargin',
            data: {
              margins: negMargins.join(', '),
              minBufferPx: String(minBufferPx),
            },
          })
        }
      }

      // R3c: SheetBody / DrawerBody missing top padding (pt-1+)
      if (subrules.r3 && isSheetBodyName(name)) {
        const defaultSheetPad = lookupDefaultPadding(
          name,
          paddedComponents,
          DEFAULT_SHEET_BODY_PADDING,
        )
        const sheetPad = parsePadding(tokens, defaultSheetPad)
        const worst = findUnbufferedFocusable(node, sheetPad, bindings)
        if (worst && worst.eff.top < minBufferPx) {
          if (subrules.r5 && worst.eff.top > 0 && worst.eff.top < minBufferPx) {
            context.report({
              node,
              messageId: 'r5BorderlineBuffer',
              data: {
                minBuffer: String(worst.eff.top),
                maxBorderline: String(minBufferPx - 1),
                minBufferPx: String(minBufferPx),
              },
            })
          } else {
            context.report({
              node,
              messageId: 'r3SheetBodyTopPadding',
              data: {
                name,
                top: String(worst.eff.top),
                minBufferPx: String(minBufferPx),
              },
            })
          }
          return
        }
      }

      // R4: Black-box scrollbar/clip components (ScrollArea, el-scrollbar, n-scrollbar)
      if (subrules.r4 && isClipComp) {
        const mergedTokens = getElementClassTokens(node, bindings, CLIP_CLASS_ATTRS)
        const defaultPad = lookupDefaultPadding(name, paddedComponents)
        const pad = parsePadding(mergedTokens, defaultPad)
        const worst = findUnbufferedFocusable(node, pad, bindings)
        if (worst) {
          reportBorderlineOr(node, worst, 'r4ClipComponentBuffer', { name })
        }
        return
      }

      if (!overflow.isAnyClip) return

      const defaultPad = lookupDefaultPadding(name, paddedComponents)
      const pad = parsePadding(tokens, defaultPad)
      const overflowLabel = overflow.matchedTokens.join(' ')

      // R1: Horizontal scroll containers (overflow-x-auto / overflow-x-scroll)
      if (overflow.isHorizontalScroll) {
        if (subrules.r1) {
          if (hasHorizontalBarDescendant(node) && !hasScrollbarHiding(tokens)) {
            context.report({
              node,
              messageId: 'r1HorizontalBarScrollbar',
            })
          }
          const worst = findUnbufferedFocusable(node, pad, bindings)
          if (worst) {
            reportBorderlineOr(node, worst, 'r1HorizontalScrollYClip', {
              overflow: overflowLabel,
            })
          }
        }
        return
      }

      // R3a: TabsContent / el-tab-pane clipping focusable controls
      if (subrules.r3 && isTabsContentName(name)) {
        const worst = findUnbufferedFocusable(node, pad, bindings)
        if (worst) {
          reportBorderlineOr(node, worst, 'r3TabsContentClip', {
            name,
            overflow: overflowLabel,
          })
        }
        return
      }

      // R3b: Zero-padding overflow-hidden nested inside DialogBody
      if (subrules.r3 && overflow.matchedTokens.includes('overflow-hidden')) {
        const dialogBodyAncestor = getAncestorElements(node).find((anc) =>
          isDialogBodyName(getElementName(anc)),
        )
        if (dialogBodyAncestor) {
          const worst = findUnbufferedFocusable(node, pad, bindings)
          if (worst) {
            reportBorderlineOr(node, worst, 'r3DialogBodyNestedOverflow', {
              dialogBody: getElementName(dialogBodyAncestor),
            })
          }
          return
        }
      }

      // R2: General clipping/scroll containers (overflow-hidden / overflow-y-auto / overflow-auto / overflow-scroll)
      if (subrules.r2) {
        const worst = findUnbufferedFocusable(node, pad, bindings)
        if (worst) {
          reportBorderlineOr(
            node,
            worst,
            bordered ? 'r2ClippedWithBorder' : 'r2ClippedNoBorder',
            { overflow: overflowLabel },
          )
        }
      }
    })
  },
}
