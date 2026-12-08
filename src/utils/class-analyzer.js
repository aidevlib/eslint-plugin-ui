/**
 * Framework-agnostic Tailwind / utility class extractor & spacing analyzer.
 * Supports React JSX (`className`) and Vue SFC (`class` / `:class`).
 */

const CLASS_HELPER_NAMES = new Set([
  'cn',
  'clsx',
  'classNames',
  'classnames',
  'twMerge',
  'twJoin',
  'cva',
  'cx',
  'tv',
  'mergeClasses',
])

const NON_BORDER_WIDTH_KEYWORDS = new Set([
  'solid',
  'dashed',
  'dotted',
  'double',
  'hidden',
  'collapse',
  'separate',
  'spacing',
])

const TRANSPARENT_BG_TOKENS = new Set([
  'bg-transparent',
  'bg-none',
  'bg-inherit',
  'bg-current',
])

const CARD_BG_PATTERNS = [
  /^bg-card(\/|$)/,
  /^bg-background(\/|$)/,
  /^bg-popover(\/|$)/,
  /^bg-white(\/|$)/,
  /^bg-black(\/|$)/,
  /^bg-surface/,
  /^bg-panel/,
  /^bg-elevated/,
  /^bg-\[#[0-9a-fA-F]{3,8}\](\/|$)/,
  /^bg-(?:zinc|neutral|slate|gray|stone)-(?:50|100|800|900|950)(\/|$)/,
]

const SKIP_AST_KEYS = new Set(['parent', 'loc', 'range', 'tokens', 'comments'])

/**
 * Split raw class string into whitespace-delimited tokens.
 * @param {string} raw
 * @returns {string[]}
 */
export function splitClassString(raw) {
  if (typeof raw !== 'string') return []
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
}

/**
 * Collect `const` bindings inside an AST (file-level and local scopes) so
 * expressions like `className={CARD_CLASS}` or `cn(BASE_CLS, 'p-0')` can be resolved.
 * @param {any} rootNode
 * @returns {Map<string, any>}
 */
export function collectConstBindings(rootNode) {
  const bindings = new Map()
  if (!rootNode || typeof rootNode !== 'object') return bindings

  const seen = new Set()
  function walk(node) {
    if (!node || typeof node !== 'object' || seen.has(node)) return
    seen.add(node)

    if (node.type === 'VariableDeclaration' && node.kind === 'const' && Array.isArray(node.declarations)) {
      for (const decl of node.declarations) {
        if (decl?.id?.type === 'Identifier' && decl.init) {
          if (!bindings.has(decl.id.name)) {
            bindings.set(decl.id.name, decl.init)
          }
        }
      }
    }

    for (const key of Object.keys(node)) {
      if (SKIP_AST_KEYS.has(key)) continue
      const child = node[key]
      if (Array.isArray(child)) {
        for (const item of child) walk(item)
      } else if (child && typeof child === 'object' && typeof child.type === 'string') {
        walk(child)
      }
    }
  }

  walk(rootNode)
  return bindings
}

function getCalleeName(callee) {
  if (!callee) return null
  if (callee.type === 'Identifier') return callee.name
  if (callee.type === 'MemberExpression' && callee.property?.type === 'Identifier') {
    return callee.property.name
  }
  return null
}

function isStaticallyFalsy(node) {
  if (!node) return true
  if (node.type === 'Literal') {
    return node.value === false || node.value === null || node.value === 0 || node.value === ''
  }
  if (node.type === 'Identifier' && node.name === 'undefined') return true
  return false
}

/**
 * Recursively extract class tokens from a JS/JSX/Vue expression AST node.
 * @param {any} node
 * @param {Map<string, any>} [bindings]
 * @param {Set<string>} [visitedIds]
 * @returns {string[]}
 */
export function extractClassTokensFromNode(node, bindings = new Map(), visitedIds = new Set()) {
  if (!node || typeof node !== 'object') return []

  switch (node.type) {
    case 'Literal':
    case 'VLiteral':
      return typeof node.value === 'string' ? splitClassString(node.value) : []

    case 'JSXExpressionContainer':
    case 'VExpressionContainer':
      return extractClassTokensFromNode(node.expression, bindings, visitedIds)

    case 'TemplateLiteral': {
      const out = []
      const quasis = node.quasis || []
      const exprs = node.expressions || []
      for (let i = 0; i < quasis.length; i += 1) {
        const cooked = quasis[i]?.value?.cooked ?? quasis[i]?.value?.raw ?? ''
        out.push(...splitClassString(cooked))
        if (i < exprs.length) {
          out.push(...extractClassTokensFromNode(exprs[i], bindings, visitedIds))
        }
      }
      return out
    }

    case 'BinaryExpression':
      if (node.operator === '+') {
        return [
          ...extractClassTokensFromNode(node.left, bindings, visitedIds),
          ...extractClassTokensFromNode(node.right, bindings, visitedIds),
        ]
      }
      return []

    case 'LogicalExpression':
      if (node.operator === '&&') {
        return extractClassTokensFromNode(node.right, bindings, visitedIds)
      }
      if (node.operator === '||' || node.operator === '??') {
        return [
          ...extractClassTokensFromNode(node.left, bindings, visitedIds),
          ...extractClassTokensFromNode(node.right, bindings, visitedIds),
        ]
      }
      return []

    case 'ConditionalExpression':
      return [
        ...extractClassTokensFromNode(node.consequent, bindings, visitedIds),
        ...extractClassTokensFromNode(node.alternate, bindings, visitedIds),
      ]

    case 'ArrayExpression': {
      const out = []
      for (const el of node.elements || []) {
        if (!el) continue
        if (el.type === 'SpreadElement') {
          out.push(...extractClassTokensFromNode(el.argument, bindings, visitedIds))
        } else {
          out.push(...extractClassTokensFromNode(el, bindings, visitedIds))
        }
      }
      return out
    }

    case 'ObjectExpression': {
      const out = []
      for (const prop of node.properties || []) {
        if (prop.type !== 'Property') continue
        if (isStaticallyFalsy(prop.value)) continue
        if (!prop.computed && prop.key?.type === 'Identifier') {
          out.push(...splitClassString(prop.key.name))
        } else if (prop.key?.type === 'Literal' && typeof prop.key.value === 'string') {
          out.push(...splitClassString(prop.key.value))
        } else if (prop.key?.type === 'TemplateLiteral' && prop.key.expressions.length === 0) {
          out.push(...splitClassString(prop.key.quasis[0]?.value?.cooked ?? ''))
        }
      }
      return out
    }

    case 'CallExpression': {
      const calleeName = getCalleeName(node.callee)
      if (!calleeName) return []
      if (calleeName === 'cva' || calleeName === 'tv') {
        const out = []
        if (node.arguments[0]) {
          out.push(...extractClassTokensFromNode(node.arguments[0], bindings, visitedIds))
        }
        return out
      }
      if (CLASS_HELPER_NAMES.has(calleeName)) {
        const out = []
        for (const arg of node.arguments || []) {
          if (arg?.type === 'SpreadElement') {
            out.push(...extractClassTokensFromNode(arg.argument, bindings, visitedIds))
          } else {
            out.push(...extractClassTokensFromNode(arg, bindings, visitedIds))
          }
        }
        return out
      }
      // Handle `cva(...)` invocations like `buttonVariants({ className: '...' })`
      if (bindings.has(calleeName) && !visitedIds.has(calleeName)) {
        const nextVisited = new Set(visitedIds)
        nextVisited.add(calleeName)
        const out = [...extractClassTokensFromNode(bindings.get(calleeName), bindings, nextVisited)]
        for (const arg of node.arguments || []) {
          if (arg?.type === 'ObjectExpression') {
            for (const prop of arg.properties || []) {
              if (
                prop.type === 'Property' &&
                ((prop.key?.type === 'Identifier' &&
                  (prop.key.name === 'className' || prop.key.name === 'class')) ||
                  (prop.key?.type === 'Literal' &&
                    (prop.key.value === 'className' || prop.key.value === 'class')))
              ) {
                out.push(...extractClassTokensFromNode(prop.value, bindings, nextVisited))
              }
            }
          }
        }
        return out
      }
      return []
    }

    case 'Identifier': {
      if (bindings.has(node.name) && !visitedIds.has(node.name)) {
        const nextVisited = new Set(visitedIds)
        nextVisited.add(node.name)
        return extractClassTokensFromNode(bindings.get(node.name), bindings, nextVisited)
      }
      return []
    }

    case 'TSAsExpression':
    case 'TSTypeAssertion':
    case 'TSNonNullExpression':
    case 'TSSatisfiesExpression':
    case 'ChainExpression':
      return extractClassTokensFromNode(node.expression, bindings, visitedIds)

    default:
      return []
  }
}

/**
 * Test whether EVERY runtime branch of a className/class AST expression guarantees
 * at least one token matching `predicate`.
 * Unlike `extractClassTokensFromNode` (which takes the union across branches),
 * this prevents false exemptions when only one ternary/logical branch applies a class.
 *
 * @param {any} node
 * @param {(token: string) => boolean} predicate
 * @param {Map<string, any>} [bindings]
 * @param {Set<string>} [visitedIds]
 * @returns {boolean}
 */
export function nodeAllBranchesMatch(node, predicate, bindings = new Map(), visitedIds = new Set()) {
  if (!node || typeof node !== 'object') return false

  switch (node.type) {
    case 'Literal':
    case 'VLiteral':
      return typeof node.value === 'string' && splitClassString(node.value).some(predicate)

    case 'JSXExpressionContainer':
    case 'VExpressionContainer':
      return nodeAllBranchesMatch(node.expression, predicate, bindings, visitedIds)

    case 'TemplateLiteral': {
      const quasis = node.quasis || []
      for (const q of quasis) {
        const cooked = q?.value?.cooked ?? q?.value?.raw ?? ''
        if (splitClassString(cooked).some(predicate)) return true
      }
      for (const expr of node.expressions || []) {
        if (nodeAllBranchesMatch(expr, predicate, bindings, visitedIds)) return true
      }
      return false
    }

    case 'BinaryExpression':
      if (node.operator === '+') {
        return (
          nodeAllBranchesMatch(node.left, predicate, bindings, visitedIds) ||
          nodeAllBranchesMatch(node.right, predicate, bindings, visitedIds)
        )
      }
      return false

    case 'LogicalExpression':
      if (node.operator === '||' || node.operator === '??') {
        return (
          nodeAllBranchesMatch(node.left, predicate, bindings, visitedIds) &&
          nodeAllBranchesMatch(node.right, predicate, bindings, visitedIds)
        )
      }
      return false

    case 'ConditionalExpression':
      return (
        nodeAllBranchesMatch(node.consequent, predicate, bindings, visitedIds) &&
        nodeAllBranchesMatch(node.alternate, predicate, bindings, visitedIds)
      )

    case 'ArrayExpression':
      return (node.elements || []).some((el) => {
        if (!el) return false
        const target = el.type === 'SpreadElement' ? el.argument : el
        return nodeAllBranchesMatch(target, predicate, bindings, visitedIds)
      })

    case 'ObjectExpression': {
      for (const prop of node.properties || []) {
        if (prop.type !== 'Property') continue
        // Only statically truthy literals guarantee the class is applied
        const isStaticTruthy =
          prop.value?.type === 'Literal' && Boolean(prop.value.value)
        if (!isStaticTruthy) continue
        let keyStr = null
        if (!prop.computed && prop.key?.type === 'Identifier') {
          keyStr = prop.key.name
        } else if (prop.key?.type === 'Literal' && typeof prop.key.value === 'string') {
          keyStr = prop.key.value
        } else if (prop.key?.type === 'TemplateLiteral' && prop.key.expressions.length === 0) {
          keyStr = prop.key.quasis[0]?.value?.cooked ?? ''
        }
        if (keyStr && splitClassString(keyStr).some(predicate)) return true
      }
      return false
    }

    case 'CallExpression': {
      const calleeName = getCalleeName(node.callee)
      if (!calleeName) return false
      if (calleeName === 'cva' || calleeName === 'tv') {
        return node.arguments[0]
          ? nodeAllBranchesMatch(node.arguments[0], predicate, bindings, visitedIds)
          : false
      }
      if (CLASS_HELPER_NAMES.has(calleeName)) {
        return (node.arguments || []).some((arg) => {
          if (!arg) return false
          const target = arg.type === 'SpreadElement' ? arg.argument : arg
          return nodeAllBranchesMatch(target, predicate, bindings, visitedIds)
        })
      }
      if (bindings.has(calleeName) && !visitedIds.has(calleeName)) {
        const nextVisited = new Set(visitedIds)
        nextVisited.add(calleeName)
        if (nodeAllBranchesMatch(bindings.get(calleeName), predicate, bindings, nextVisited)) {
          return true
        }
        for (const arg of node.arguments || []) {
          if (arg?.type === 'ObjectExpression') {
            for (const prop of arg.properties || []) {
              if (
                prop.type === 'Property' &&
                ((prop.key?.type === 'Identifier' &&
                  (prop.key.name === 'className' || prop.key.name === 'class')) ||
                  (prop.key?.type === 'Literal' &&
                    (prop.key.value === 'className' || prop.key.value === 'class')))
              ) {
                if (nodeAllBranchesMatch(prop.value, predicate, bindings, nextVisited)) {
                  return true
                }
              }
            }
          }
        }
      }
      return false
    }

    case 'Identifier': {
      if (bindings.has(node.name) && !visitedIds.has(node.name)) {
        const nextVisited = new Set(visitedIds)
        nextVisited.add(node.name)
        return nodeAllBranchesMatch(bindings.get(node.name), predicate, bindings, nextVisited)
      }
      return false
    }

    case 'ParenthesizedExpression':
    case 'TSAsExpression':
    case 'TSTypeAssertion':
    case 'TSNonNullExpression':
    case 'TSSatisfiesExpression':
    case 'ChainExpression':
      return nodeAllBranchesMatch(node.expression, predicate, bindings, visitedIds)

    default:
      return false
  }
}

/**
 * Split a Tailwind token into modifiers and normalized base class.
 * Respects brackets `[...]` and parentheses `(...)` so arbitrary variants stay intact.
 * @param {string} raw
 * @returns {{ raw: string, modifiers: string[], base: string, important: boolean }}
 */
export function parseClassToken(raw) {
  const parts = []
  let buf = ''
  let bracketDepth = 0
  let parenDepth = 0

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]
    if (ch === '[') bracketDepth += 1
    else if (ch === ']' && bracketDepth > 0) bracketDepth -= 1
    else if (ch === '(') parenDepth += 1
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1

    if (ch === ':' && bracketDepth === 0 && parenDepth === 0) {
      parts.push(buf)
      buf = ''
    } else {
      buf += ch
    }
  }
  parts.push(buf)

  const modifiers = parts.slice(0, -1)
  let base = parts[parts.length - 1] || ''
  let important = false
  if (base.startsWith('!')) {
    important = true
    base = base.slice(1)
  }
  if (base.endsWith('!')) {
    important = true
    base = base.slice(0, -1)
  }

  return { raw, modifiers, base, important }
}

/**
 * Convert a Tailwind spacing value token to pixels.
 * Examples: '0' -> 0, 'px' -> 1, '0.5' -> 2, '1' -> 4, '1.5' -> 6, '2' -> 8,
 * '[3px]' -> 3, '[0.5rem]' -> 8, 'card' -> 16, '(--spacing-card)' -> 16.
 * @param {string} rawVal
 * @returns {number | null}
 */
export function parseSpacingPx(rawVal) {
  if (!rawVal) return null
  if (rawVal === '0') return 0
  if (rawVal === 'px') return 1

  if (/^\d+(?:\.\d+)?$/.test(rawVal)) {
    return Number(rawVal) * 4
  }

  const bracket = rawVal.match(/^\[(.+)\]$/)
  if (bracket) {
    const inner = bracket[1].trim()
    if (inner === '0') return 0
    const pxMatch = inner.match(/^(-?\d+(?:\.\d+)?)px$/i)
    if (pxMatch) return Number(pxMatch[1])
    const remMatch = inner.match(/^(-?\d+(?:\.\d+)?)(?:rem|em)$/i)
    if (remMatch) return Number(remMatch[1]) * 16
    if (inner.startsWith('var(--') || inner.startsWith('calc(')) return 16
    return null
  }

  // Tailwind v4 CSS variable shorthand: p-(--card-pad)
  if (/^\(--[a-zA-Z0-9_-]+\)$/.test(rawVal)) {
    return 16
  }

  // Semantic spacing tokens: p-card, p-panel, p-section, p-gutter
  if (/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(rawVal)) {
    return 16
  }

  return null
}

/**
 * Parse effective base padding (top, right, bottom, left in px) in source order.
 * Responsive/state-prefixed classes (e.g. `sm:p-2`, `hover:p-2`) are skipped
 * because they do not guarantee padding across all viewports/states.
 *
 * @param {string[]} tokens
 * @param {number | { top?: number, right?: number, bottom?: number, left?: number }} [defaultPadding=0]
 * @returns {{ top: number, right: number, bottom: number, left: number, minAll: number, minX: number, minY: number, touchedSides: Set<string> }}
 */
export function parsePadding(tokens, defaultPadding = 0) {
  const base =
    typeof defaultPadding === 'number'
      ? { top: defaultPadding, right: defaultPadding, bottom: defaultPadding, left: defaultPadding }
      : {
          top: defaultPadding?.top ?? 0,
          right: defaultPadding?.right ?? 0,
          bottom: defaultPadding?.bottom ?? 0,
          left: defaultPadding?.left ?? 0,
        }

  let { top, right, bottom, left } = base
  const touchedSides = new Set()

  for (const token of tokens) {
    const { modifiers, base: cls } = parseClassToken(token)
    if (modifiers.length > 0) continue

    const match = cls.match(/^(p|px|py|pt|pr|pb|pl|ps|pe)-(.+)$/)
    if (!match) continue

    const [, prefix, rawVal] = match
    const px = parseSpacingPx(rawVal)
    if (px === null || px < 0) continue

    switch (prefix) {
      case 'p':
        top = px
        right = px
        bottom = px
        left = px
        touchedSides.add('top')
        touchedSides.add('right')
        touchedSides.add('bottom')
        touchedSides.add('left')
        break
      case 'px':
        left = px
        right = px
        touchedSides.add('left')
        touchedSides.add('right')
        break
      case 'py':
        top = px
        bottom = px
        touchedSides.add('top')
        touchedSides.add('bottom')
        break
      case 'pt':
        top = px
        touchedSides.add('top')
        break
      case 'pr':
      case 'pe':
        right = px
        touchedSides.add('right')
        break
      case 'pb':
        bottom = px
        touchedSides.add('bottom')
        break
      case 'pl':
      case 'ps':
        left = px
        touchedSides.add('left')
        break
      default:
        break
    }
  }

  return {
    top,
    right,
    bottom,
    left,
    minX: Math.min(left, right),
    minY: Math.min(top, bottom),
    minAll: Math.min(top, right, bottom, left),
    touchedSides,
  }
}

/**
 * Parse base margin (top, right, bottom, left in px), ignoring negative margins.
 * Used when focusable children themselves carry outer spacing (e.g. `m-1`).
 * @param {string[]} tokens
 */
export function parsePositiveMargin(tokens) {
  let top = 0
  let right = 0
  let bottom = 0
  let left = 0

  for (const token of tokens) {
    const { modifiers, base: cls } = parseClassToken(token)
    if (modifiers.length > 0) continue
    if (cls.startsWith('-')) continue

    const match = cls.match(/^(m|mx|my|mt|mr|mb|ml|ms|me)-(.+)$/)
    if (!match) continue
    const [, prefix, rawVal] = match
    if (rawVal === 'auto') continue
    const px = parseSpacingPx(rawVal)
    if (px === null || px < 0) continue

    switch (prefix) {
      case 'm':
        top = px
        right = px
        bottom = px
        left = px
        break
      case 'mx':
        left = px
        right = px
        break
      case 'my':
        top = px
        bottom = px
        break
      case 'mt':
        top = px
        break
      case 'mr':
      case 'me':
        right = px
        break
      case 'mb':
        bottom = px
        break
      case 'ml':
      case 'ms':
        left = px
        break
      default:
        break
    }
  }

  return { top, right, bottom, left }
}

const NON_PIXEL_OFFSET_KEYWORDS = new Set(['auto', 'full', 'screen', 'min', 'max', 'fit'])

/**
 * Check whether base classes establish a CSS positioning containing block
 * (`relative`, `absolute`, `fixed`, `sticky`) in source order.
 * @param {string[]} tokens
 * @returns {boolean}
 */
export function hasPositioningContext(tokens) {
  let pos = 'static'
  for (const token of tokens) {
    const { modifiers, base: cls } = parseClassToken(token)
    if (modifiers.length > 0) continue
    if (
      cls === 'static' ||
      cls === 'relative' ||
      cls === 'absolute' ||
      cls === 'fixed' ||
      cls === 'sticky'
    ) {
      pos = cls
    }
  }
  return pos !== 'static'
}

/**
 * Parse `absolute` positioning and explicit pixel inset/edge offsets (`top-*`, `right-*`,
 * `bottom-*`, `left-*`, `start-*`, `end-*`, `inset-*`, `inset-x-*`, `inset-y-*`) in source order.
 * Negative offsets return negative pixel values; `auto`/percentage/full keywords return `null`.
 * @param {string[]} tokens
 * @returns {{
 *   isAbsolute: boolean,
 *   top: number | null,
 *   right: number | null,
 *   bottom: number | null,
 *   left: number | null,
 *   hasFullWidth: boolean,
 *   hasFullHeight: boolean,
 * }}
 */
export function parseAbsoluteOffsets(tokens) {
  let pos = 'static'
  let top = null
  let right = null
  let bottom = null
  let left = null
  let hasFullWidth = false
  let hasFullHeight = false

  for (const token of tokens) {
    const { modifiers, base: cls } = parseClassToken(token)
    if (modifiers.length > 0) continue

    if (
      cls === 'static' ||
      cls === 'relative' ||
      cls === 'absolute' ||
      cls === 'fixed' ||
      cls === 'sticky'
    ) {
      pos = cls
      continue
    }

    if (cls === 'w-full' || cls === 'w-screen' || cls === 'size-full') {
      hasFullWidth = true
    } else if (/^w-(?!full$|screen$)/.test(cls)) {
      hasFullWidth = false
    }
    if (cls === 'h-full' || cls === 'h-screen' || cls === 'size-full') {
      hasFullHeight = true
    } else if (/^h-(?!full$|screen$)/.test(cls)) {
      hasFullHeight = false
    }

    const neg = cls.startsWith('-')
    const normalized = neg ? cls.slice(1) : cls
    const match = normalized.match(/^(inset-x|inset-y|inset|top|right|bottom|left|start|end)-(.+)$/)
    if (!match) continue

    const [, prefix, rawVal] = match
    let px = null
    if (!NON_PIXEL_OFFSET_KEYWORDS.has(rawVal)) {
      const parsed = parseSpacingPx(rawVal)
      if (parsed !== null) {
        px = neg ? -parsed : parsed
      }
    }

    switch (prefix) {
      case 'inset':
        top = px
        right = px
        bottom = px
        left = px
        break
      case 'inset-x':
        left = px
        right = px
        break
      case 'inset-y':
        top = px
        bottom = px
        break
      case 'top':
        top = px
        break
      case 'right':
      case 'end':
        right = px
        break
      case 'bottom':
        bottom = px
        break
      case 'left':
      case 'start':
        left = px
        break
      default:
        break
    }
  }

  return {
    isAbsolute: pos === 'absolute',
    top,
    right,
    bottom,
    left,
    hasFullWidth,
    hasFullHeight,
  }
}

/**
 * Determine whether base classes apply a visible border (excludes `border-0`,
 * `border-none`, and `border-transparent`).
 * @param {string[]} tokens
 * @returns {boolean}
 */
export function hasVisibleBorder(tokens) {
  let hasWidth = false
  let isTransparent = false

  for (const token of tokens) {
    const { modifiers, base: cls } = parseClassToken(token)
    if (modifiers.length > 0) continue

    if (cls === 'border-0' || cls === 'border-none') {
      hasWidth = false
      continue
    }
    if (cls === 'border-transparent') {
      isTransparent = true
      continue
    }
    if (
      cls === 'border' ||
      /^border-(?:[1-9]\d*|\[(?:\d*\.)?[1-9]\d*(?:px|rem|em)\])$/.test(cls) ||
      /^border-[trblxyse](?:-(?:[1-9]\d*|\[(?:\d*\.)?[1-9]\d*(?:px|rem|em)\]))?$/.test(cls)
    ) {
      hasWidth = true
      continue
    }
    if (/^border-[trblxyse]-0$/.test(cls)) {
      continue
    }
    if (cls.startsWith('border-')) {
      const rest = cls.slice('border-'.length)
      if (!NON_BORDER_WIDTH_KEYWORDS.has(rest) && !rest.startsWith('spacing-')) {
        isTransparent = false
      }
    }
  }

  return hasWidth && !isTransparent
}

/**
 * Find non-zero negative margin base utility classes (e.g. `-m-1`, `-mx-1`, `-my-1`).
 * @param {string[]} tokens
 * @returns {string[]}
 */
export function getNegativeMargins(tokens) {
  const matched = []
  for (const token of tokens) {
    const { modifiers, base: cls } = parseClassToken(token)
    if (modifiers.length > 0) continue

    const match = cls.match(/^-m([trblxyse])?-(.+)$/)
    if (!match) continue
    const rawVal = match[2]
    const px = parseSpacingPx(rawVal)
    if (px === 0) continue
    matched.push(token)
  }
  return matched
}

/**
 * @param {string[]} tokens
 * @returns {boolean}
 */
export function hasNegativeMargin(tokens) {
  return getNegativeMargins(tokens).length > 0
}

/**
 * Analyze clipping / scrolling overflow base utilities.
 * @param {string[]} tokens
 */
export function analyzeOverflow(tokens) {
  let xMode = 'visible'
  let yMode = 'visible'
  const matchedTokens = []

  for (const token of tokens) {
    const { modifiers, base: cls } = parseClassToken(token)
    if (modifiers.length > 0) continue

    switch (cls) {
      case 'overflow-visible':
        xMode = 'visible'
        yMode = 'visible'
        break
      case 'overflow-hidden':
      case 'overflow-clip':
      case 'overflow-auto':
      case 'overflow-scroll': {
        const mode = cls.slice('overflow-'.length)
        xMode = mode
        yMode = mode
        if (!matchedTokens.includes(cls)) matchedTokens.push(cls)
        break
      }
      case 'overflow-x-visible':
        xMode = 'visible'
        break
      case 'overflow-x-hidden':
      case 'overflow-x-clip':
      case 'overflow-x-auto':
      case 'overflow-x-scroll': {
        const mode = cls.slice('overflow-x-'.length)
        xMode = mode
        // CSS spec: setting overflow-x to auto/scroll/hidden promotes visible overflow-y to auto
        if (yMode === 'visible' && (mode === 'auto' || mode === 'scroll')) {
          yMode = 'auto'
        }
        if (!matchedTokens.includes(cls)) matchedTokens.push(cls)
        break
      }
      case 'overflow-y-visible':
        yMode = 'visible'
        break
      case 'overflow-y-hidden':
      case 'overflow-y-clip':
      case 'overflow-y-auto':
      case 'overflow-y-scroll': {
        const mode = cls.slice('overflow-y-'.length)
        yMode = mode
        if (!matchedTokens.includes(cls)) matchedTokens.push(cls)
        break
      }
      default:
        break
    }
  }

  const isHorizontalScroll =
    (xMode === 'auto' || xMode === 'scroll') &&
    matchedTokens.some((t) => t === 'overflow-x-auto' || t === 'overflow-x-scroll')
  const isAnyClip = xMode !== 'visible' || yMode !== 'visible'

  return {
    xMode,
    yMode,
    isHorizontalScroll,
    isAnyClip,
    matchedTokens,
  }
}

/**
 * Check whether tokens hide native scrollbars cleanly (e.g. `no-scrollbar`).
 * @param {string[]} tokens
 * @returns {boolean}
 */
export function hasScrollbarHiding(tokens) {
  return tokens.some((token) => {
    const { base } = parseClassToken(token)
    return (
      base === 'no-scrollbar' ||
      base === 'scrollbar-none' ||
      base === 'scrollbar-hide' ||
      token.includes('::-webkit-scrollbar]:hidden') ||
      token.includes('[scrollbar-width:none]')
    )
  })
}

/**
 * Determine whether classes exhibit card-like visual styling:
 * at least 2 of (rounded, border, bg/shadow) with a clear visual boundary.
 * @param {string[]} tokens
 * @returns {boolean}
 */
export function looksLikeCard(tokens) {
  let hasRounded = false
  let hasBg = false
  let hasShadow = false

  for (const token of tokens) {
    const { modifiers, base: cls } = parseClassToken(token)
    if (modifiers.length > 0) continue

    if (cls === 'rounded-none') {
      hasRounded = false
    } else if (/^rounded($|-)/.test(cls)) {
      hasRounded = true
    }

    if (TRANSPARENT_BG_TOKENS.has(cls)) {
      hasBg = false
    } else if (/^bg-/.test(cls)) {
      hasBg = true
    }

    if (cls === 'shadow-none') {
      hasShadow = false
    } else if (/^shadow($|-)/.test(cls)) {
      hasShadow = true
    }
  }

  const hasBorder = hasVisibleBorder(tokens)
  const score = Number(hasRounded) + Number(hasBorder) + Number(hasBg || hasShadow)
  return score >= 2 && (hasBorder || hasShadow || (hasRounded && hasBg))
}

/**
 * Strict low-false-positive check for handwritten card shells inside containers:
 * requires `rounded-*` + visible `border` + (`shadow-*` or explicit card surface `bg-*`).
 * @param {string[]} tokens
 * @returns {boolean}
 */
export function isHandwrittenCardShell(tokens) {
  let hasRounded = false
  let hasShadow = false
  let hasCardBg = false
  let fixedWidthPx = null
  let fixedHeightPx = null

  for (const token of tokens) {
    const { modifiers, base: cls } = parseClassToken(token)
    if (modifiers.length > 0) continue

    if (cls === 'rounded-none') {
      hasRounded = false
    } else if (/^rounded($|-)/.test(cls)) {
      hasRounded = true
    }

    if (cls === 'shadow-none') {
      hasShadow = false
    } else if (/^shadow($|-)/.test(cls)) {
      hasShadow = true
    }

    if (TRANSPARENT_BG_TOKENS.has(cls)) {
      hasCardBg = false
    } else if (CARD_BG_PATTERNS.some((re) => re.test(cls))) {
      hasCardBg = true
    }

    const sizeMatch = cls.match(/^(size|w|h)-(.+)$/)
    if (sizeMatch) {
      const px = parseSpacingPx(sizeMatch[2])
      if (px !== null) {
        if (sizeMatch[1] === 'size') {
          fixedWidthPx = px
          fixedHeightPx = px
        } else if (sizeMatch[1] === 'w') {
          fixedWidthPx = px
        } else {
          fixedHeightPx = px
        }
      }
    }
  }

  // Small fixed icon/logo/avatar frames (<= 56px x 56px, e.g. `size-10`) are not card shells.
  if (fixedWidthPx !== null && fixedHeightPx !== null && fixedWidthPx <= 56 && fixedHeightPx <= 56) {
    return false
  }

  return hasRounded && hasVisibleBorder(tokens) && (hasShadow || hasCardBg)
}
