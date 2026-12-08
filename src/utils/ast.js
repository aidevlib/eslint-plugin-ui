/**
 * Unified AST helpers for React JSX (`JSXElement`) and Vue SFC (`VElement`).
 * Gracefully degrades to JSX-only when `vue-eslint-parser` is not installed.
 */

import {
  collectConstBindings,
  extractClassTokensFromNode,
  nodeAllBranchesMatch,
  parseClassToken,
} from './class-analyzer.js'

/**
 * @param {string} name
 * @returns {string}
 */
export function toKebabCase(name) {
  return String(name)
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .toLowerCase()
}

/**
 * @param {any} node
 * @returns {boolean}
 */
export function isVueElement(node) {
  return Boolean(node && node.type === 'VElement')
}

/**
 * @param {any} node
 * @returns {boolean}
 */
export function isJsxElement(node) {
  return Boolean(node && node.type === 'JSXElement')
}

/**
 * Get the element / component name for both JSXElement and Vue VElement.
 * @param {any} node
 * @returns {string}
 */
export function getElementName(node) {
  if (!node) return ''
  if (node.type === 'VElement') {
    return node.rawName || node.name || ''
  }
  if (node.type === 'JSXElement') {
    return getJsxName(node.openingElement?.name)
  }
  return ''
}

function getJsxName(nameNode) {
  if (!nameNode) return ''
  if (nameNode.type === 'JSXIdentifier') return nameNode.name
  if (nameNode.type === 'JSXMemberExpression') {
    return `${getJsxName(nameNode.object)}.${getJsxName(nameNode.property)}`
  }
  if (nameNode.type === 'JSXNamespacedName') {
    return `${nameNode.namespace?.name}:${nameNode.name?.name}`
  }
  return ''
}

/**
 * Create a case-and-kebab-aware component matcher so Vue `<el-dialog>` and `<ElDialog>`
 * both match entries like `'el-dialog'` or `'ElDialog'`, while preserving exact distinction
 * for lowercase HTML tags (e.g. `div`, `button`, `input`).
 * @param {Iterable<string>} names
 */
export function createNameMatcher(names) {
  const exact = new Set()
  const kebab = new Set()

  for (const name of names) {
    if (!name) continue
    exact.add(name)
    if (name.includes('-') || /[A-Z]/.test(name)) {
      kebab.add(toKebabCase(name))
    }
  }

  return function matches(actualName) {
    if (!actualName) return false
    if (exact.has(actualName)) return true
    if (actualName.includes('-') || /[A-Z]/.test(actualName)) {
      return kebab.has(toKebabCase(actualName))
    }
    return false
  }
}

/**
 * Get raw attribute AST nodes from JSXElement or VElement.
 * @param {any} node
 * @returns {any[]}
 */
export function getAttributes(node) {
  if (!node) return []
  if (node.type === 'JSXElement') {
    return (node.openingElement?.attributes || []).filter((a) => a.type === 'JSXAttribute')
  }
  if (node.type === 'VElement') {
    return (node.startTag?.attributes || []).filter((a) => a.type === 'VAttribute')
  }
  return []
}

/**
 * Get normalized prop/attribute name for JSXAttribute or Vue VAttribute (`foo` and `:foo`).
 * Returns null for Vue event/slot/control directives (`@click`, `v-if`, etc.).
 * @param {any} attr
 * @returns {string | null}
 */
export function getAttributeName(attr) {
  if (!attr) return null
  if (attr.type === 'JSXAttribute') {
    if (attr.name?.type === 'JSXIdentifier') return attr.name.name
    if (attr.name?.type === 'JSXNamespacedName') {
      return `${attr.name.namespace?.name}:${attr.name.name?.name}`
    }
    return null
  }
  if (attr.type === 'VAttribute') {
    if (!attr.directive) {
      return attr.key?.rawName || attr.key?.name || null
    }
    if (attr.key?.name?.name === 'bind' && attr.key.argument?.type === 'VIdentifier') {
      return attr.key.argument.rawName || attr.key.argument.name || null
    }
    return null
  }
  return null
}

/**
 * Find all attributes on an element whose name matches any of `targetNames`.
 * Supports camelCase & kebab-case lookup for Vue templates.
 * @param {any} node
 * @param {string[]} targetNames
 * @returns {any[]}
 */
export function findAttributes(node, targetNames) {
  const matcher = createNameMatcher(targetNames)
  return getAttributes(node).filter((attr) => {
    const name = getAttributeName(attr)
    return name ? matcher(name) : false
  })
}

/**
 * Extract merged class tokens from an element across specified class prop names.
 * Defaults to `['className', 'class']` (covers React `className` + Vue `class` and `:class`).
 * @param {any} node
 * @param {Map<string, any>} bindings
 * @param {string[]} [attrNames=['className', 'class']]
 * @returns {string[]}
 */
export function getElementClassTokens(node, bindings, attrNames = ['className', 'class']) {
  const attrs = findAttributes(node, attrNames)
  const out = []
  for (const attr of attrs) {
    if (!attr.value) continue
    out.push(...extractClassTokensFromNode(attr.value, bindings))
  }
  return out
}

/**
 * Test whether at least one class attribute on an element guarantees a token matching
 * `predicate` across EVERY branch of its expression.
 * @param {any} node
 * @param {Map<string, any>} bindings
 * @param {(token: string) => boolean} predicate
 * @param {string[]} [attrNames=['className', 'class']]
 * @returns {boolean}
 */
export function elementAllBranchesMatch(
  node,
  bindings,
  predicate,
  attrNames = ['className', 'class'],
) {
  const attrs = findAttributes(node, attrNames)
  for (const attr of attrs) {
    if (!attr.value) continue
    if (nodeAllBranchesMatch(attr.value, predicate, bindings)) {
      return true
    }
  }
  return false
}

/**
 * Extract string/boolean/number literal value of an attribute if statically determinable.
 * Supports signed numeric unary expressions (e.g. `tabIndex={-1}`).
 * @param {any} attr
 * @returns {string | boolean | number | null}
 */
export function getStaticAttributeValue(attr) {
  if (!attr) return null
  if (attr.value === null) return true // boolean JSX/HTML shorthand e.g. `disabled` or `aria-selected`
  if (attr.value.type === 'Literal' || attr.value.type === 'VLiteral') {
    return attr.value.value
  }
  if (
    attr.value.type === 'JSXExpressionContainer' ||
    attr.value.type === 'VExpressionContainer'
  ) {
    const expr = attr.value.expression
    if (expr?.type === 'Literal') return expr.value
    if (
      expr?.type === 'UnaryExpression' &&
      (expr.operator === '-' || expr.operator === '+') &&
      expr.argument?.type === 'Literal' &&
      typeof expr.argument.value === 'number'
    ) {
      return expr.operator === '-' ? -expr.argument.value : expr.argument.value
    }
  }
  return null
}

/**
 * Check whether an element has a statically negative `tabIndex` / `tabindex` (e.g. `tabIndex={-1}`).
 * @param {any} node
 * @returns {boolean}
 */
export function hasNegativeTabIndex(node) {
  const tabAttrs = findAttributes(node, ['tabIndex', 'tabindex'])
  for (const attr of tabAttrs) {
    const val = getStaticAttributeValue(attr)
    if (typeof val === 'number' && val < 0) return true
    if (typeof val === 'string' && val.trim() !== '' && Number(val) < 0) return true
  }
  return false
}

/**
 * Check whether an element is statically hidden from both visual layout and focus
 * (e.g. `hidden`, `type="hidden"`, `aria-hidden="true"`, or unconditional `hidden`/`sr-only`/`invisible` class).
 * Dynamic expressions like `hidden={isHidden}` return `false` to avoid false negatives.
 * @param {any} node
 * @param {Map<string, any>} bindings
 * @returns {boolean}
 */
export function isStaticallyHiddenElement(node, bindings) {
  const hiddenAttrs = findAttributes(node, ['hidden'])
  for (const attr of hiddenAttrs) {
    const val = getStaticAttributeValue(attr)
    if (val === true || val === '' || val === 'hidden' || val === 'until-found') {
      return true
    }
  }

  const typeAttrs = findAttributes(node, ['type'])
  for (const attr of typeAttrs) {
    const val = getStaticAttributeValue(attr)
    if (typeof val === 'string' && val.toLowerCase() === 'hidden') {
      return true
    }
  }

  const ariaHiddenAttrs = findAttributes(node, ['aria-hidden'])
  for (const attr of ariaHiddenAttrs) {
    const val = getStaticAttributeValue(attr)
    if (val === true || val === 'true') {
      return true
    }
  }

  return elementAllBranchesMatch(node, bindings, (token) => {
    const { modifiers, base } = parseClassToken(token)
    return modifiers.length === 0 && (base === 'hidden' || base === 'sr-only' || base === 'invisible')
  })
}

/**
 * Check whether an element has an active/truthy attribute (i.e. present and NOT statically `false`/`"false"`).
 * @param {any} node
 * @param {string[]} attrNames
 * @returns {boolean}
 */
export function hasTruthyAttribute(node, attrNames) {
  const attrs = findAttributes(node, attrNames)
  for (const attr of attrs) {
    const val = getStaticAttributeValue(attr)
    if (val === false || val === 'false' || val === '0' || val === 0 || val === '') {
      continue
    }
    return true
  }
  return false
}

/**
 * Check whether an element has a non-negative `tabIndex` / `tabindex` or `contentEditable`.
 * @param {any} node
 * @returns {boolean}
 */
export function hasInteractiveFocusAttr(node) {
  const tabAttrs = findAttributes(node, ['tabIndex', 'tabindex'])
  for (const attr of tabAttrs) {
    const val = getStaticAttributeValue(attr)
    if (typeof val === 'number' && val >= 0) return true
    if (typeof val === 'string' && val.trim() !== '' && Number(val) >= 0) return true
  }
  return hasTruthyAttribute(node, ['contentEditable', 'contenteditable'])
}

/**
 * Collect child elements of a JSXElement or VElement, descending through JSXFragments
 * and JSX expression containers (`cond && <Input />`, `items.map(() => <Button />)`).
 * @param {any} node
 * @returns {any[]}
 */
export function getChildElements(node) {
  const result = []

  function collectFromExpr(expr) {
    if (!expr || typeof expr !== 'object') return
    switch (expr.type) {
      case 'JSXElement':
      case 'VElement':
        result.push(expr)
        break
      case 'JSXFragment':
        for (const child of expr.children || []) collectFromChild(child)
        break
      case 'JSXExpressionContainer':
        collectFromExpr(expr.expression)
        break
      case 'LogicalExpression':
        collectFromExpr(expr.left)
        collectFromExpr(expr.right)
        break
      case 'ConditionalExpression':
        collectFromExpr(expr.consequent)
        collectFromExpr(expr.alternate)
        break
      case 'ArrayExpression':
        for (const el of expr.elements || []) collectFromExpr(el)
        break
      case 'CallExpression':
        for (const arg of expr.arguments || []) collectFromExpr(arg)
        break
      case 'ArrowFunctionExpression':
      case 'FunctionExpression':
        collectFromExpr(expr.body)
        break
      case 'BlockStatement':
        for (const stmt of expr.body || []) collectFromExpr(stmt)
        break
      case 'ReturnStatement':
        collectFromExpr(expr.argument)
        break
      case 'ParenthesizedExpression':
      case 'TSAsExpression':
      case 'TSNonNullExpression':
        collectFromExpr(expr.expression)
        break
      default:
        break
    }
  }

  function collectFromChild(child) {
    if (!child) return
    if (child.type === 'JSXElement' || child.type === 'VElement') {
      result.push(child)
    } else if (child.type === 'JSXFragment') {
      for (const grand of child.children || []) collectFromChild(grand)
    } else if (child.type === 'JSXExpressionContainer') {
      collectFromExpr(child.expression)
    }
  }

  for (const child of node?.children || []) {
    collectFromChild(child)
  }
  return result
}

/**
 * Walk enclosing JSXElement / VElement ancestors from nearest to farthest.
 * @param {any} node
 * @returns {any[]}
 */
export function getAncestorElements(node) {
  const ancestors = []
  let cur = node?.parent
  while (cur) {
    if (cur.type === 'JSXElement' || cur.type === 'VElement') {
      ancestors.push(cur)
    }
    cur = cur.parent
  }
  return ancestors
}

/**
 * Extract inline style property/value pairs from JSX `style={{ ... }}`
 * and Vue `style="a: b; c: d"` / `:style="{ ... }"` / `:style="[...]"`.
 * @param {any} node
 * @returns {Array<{ property: string, value: string, node: any }>}
 */
export function getInlineStyleEntries(node) {
  const entries = []
  const styleAttrs = findAttributes(node, ['style'])

  function collectObject(obj) {
    if (!obj || typeof obj !== 'object') return
    if (obj.type === 'ArrayExpression') {
      for (const el of obj.elements || []) collectObject(el)
      return
    }
    if (obj.type === 'ConditionalExpression') {
      collectObject(obj.consequent)
      collectObject(obj.alternate)
      return
    }
    if (obj.type === 'LogicalExpression') {
      collectObject(obj.right)
      return
    }
    if (obj.type !== 'ObjectExpression') return
    for (const prop of obj.properties || []) {
      if (prop.type !== 'Property') continue
      const keyName =
        !prop.computed && prop.key?.type === 'Identifier'
          ? prop.key.name
          : prop.key?.type === 'Literal' && typeof prop.key.value === 'string'
            ? prop.key.value
            : null
      if (!keyName) continue

      let strVal = null
      if (prop.value?.type === 'Literal' && typeof prop.value.value === 'string') {
        strVal = prop.value.value
      } else if (prop.value?.type === 'TemplateLiteral') {
        strVal = prop.value.quasis.map((q) => q.value.cooked ?? q.value.raw ?? '').join(' ')
      }
      if (strVal !== null) {
        entries.push({ property: keyName, value: strVal, node: prop })
      }
    }
  }

  for (const attr of styleAttrs) {
    if (!attr.value) continue
    if (attr.value.type === 'VLiteral' || attr.value.type === 'Literal') {
      const cssText = String(attr.value.value || '')
      for (const decl of cssText.split(';')) {
        const idx = decl.indexOf(':')
        if (idx === -1) continue
        const property = decl.slice(0, idx).trim()
        const value = decl.slice(idx + 1).trim()
        if (property && value) {
          entries.push({ property, value, node: attr })
        }
      }
    } else if (
      attr.value.type === 'JSXExpressionContainer' ||
      attr.value.type === 'VExpressionContainer'
    ) {
      collectObject(attr.value.expression)
    }
  }

  return entries
}

/**
 * Build an ESLint visitor that runs `onElement(elementNode, bindings)` on BOTH
 * React `JSXElement` and Vue SFC `VElement` (when `vue-eslint-parser` is active).
 * @param {any} context
 * @param {(node: any, bindings: Map<string, any>) => void} onElement
 */
export function createElementVisitor(context, onElement) {
  const sourceCode = context.sourceCode ?? context.getSourceCode()
  const bindings = collectConstBindings(sourceCode?.ast)

  const scriptVisitor = {
    JSXElement(node) {
      onElement(node, bindings)
    },
  }

  const parserServices = sourceCode?.parserServices ?? context.parserServices
  if (parserServices && typeof parserServices.defineTemplateBodyVisitor === 'function') {
    return parserServices.defineTemplateBodyVisitor(
      {
        VElement(node) {
          onElement(node, bindings)
        },
      },
      scriptVisitor,
    )
  }

  return scriptVisitor
}
