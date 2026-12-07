import test from 'node:test'
import assert from 'node:assert/strict'
import {
  auditPageGeometry,
  formatAuditReport,
  installFocusClipWatcher,
} from '../src/audit/index.js'

function createMockElement({
  tagName = 'DIV',
  id = '',
  className = '',
  attrs = {},
  rect = { top: 0, left: 0, right: 200, bottom: 100, width: 200, height: 100 },
  style = {},
  beforeStyle = null,
  clientWidth,
  clientHeight,
  scrollWidth,
  scrollHeight,
  offsetHeight,
  disabled = false,
}) {
  const el = {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    id,
    className,
    disabled,
    parentElement: null,
    children: [],
    ownerDocument: null,
    clientWidth: clientWidth ?? rect.width,
    clientHeight: clientHeight ?? rect.height,
    scrollWidth: scrollWidth ?? rect.width,
    scrollHeight: scrollHeight ?? rect.height,
    offsetHeight: offsetHeight ?? rect.height,
    _attrs: { ...attrs },
    _style: {
      display: 'block',
      visibility: 'visible',
      opacity: '1',
      overflow: 'visible',
      overflowX: 'visible',
      overflowY: 'visible',
      borderRadius: '0px',
      borderTopLeftRadius: '0px',
      borderTopWidth: '0px',
      borderRightWidth: '0px',
      borderBottomWidth: '0px',
      borderLeftWidth: '0px',
      borderTopStyle: 'none',
      borderLeftStyle: 'none',
      borderTopColor: 'rgba(0, 0, 0, 0)',
      borderLeftColor: 'rgba(0, 0, 0, 0)',
      backgroundColor: 'rgba(0, 0, 0, 0)',
      boxShadow: 'none',
      ...style,
    },
    _beforeStyle: beforeStyle,
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this._attrs, name) ? this._attrs[name] : null
    },
    getBoundingClientRect() {
      return { ...rect }
    },
    appendChild(child) {
      child.parentElement = this
      child.ownerDocument = this.ownerDocument
      this.children.push(child)
      return child
    },
    querySelectorAll(selector) {
      return matchTree(this, selector)
    },
  }
  return el
}

function matchesSimple(el, sel) {
  const s = sel.trim()
  if (s === '*') return true
  if (s === 'a[href]') return el.tagName === 'A' && el.getAttribute('href') !== null
  if (s === '[tabindex]:not([tabindex="-1"])') {
    const t = el.getAttribute('tabindex')
    return t !== null && t !== '-1'
  }
  if (s === '[contenteditable="true"]') return el.getAttribute('contenteditable') === 'true'
  if (s === '[aria-current]:not([aria-current="false"])') {
    const v = el.getAttribute('aria-current')
    return v !== null && v !== 'false'
  }
  const attrEq = s.match(/^\[([a-zA-Z0-9_-]+)="([^"]+)"\]$/)
  if (attrEq) return el.getAttribute(attrEq[1]) === attrEq[2]
  if (/^[a-zA-Z0-9]+$/.test(s)) return el.tagName === s.toUpperCase()
  return false
}

function matchTree(root, selectorList) {
  const selectors = selectorList.split(',').map((s) => s.trim())
  const out = []
  function walk(node) {
    for (const child of node.children || []) {
      if (selectors.some((sel) => matchesSimple(child, sel))) {
        out.push(child)
      }
      walk(child)
    }
  }
  walk(root)
  return out
}

function createMockDocument({ docScrollWidth = 1440, docClientWidth = 1440 } = {}) {
  const listeners = new Map()
  const body = createMockElement({
    tagName: 'BODY',
    rect: { top: 0, left: 0, right: docClientWidth, bottom: 900, width: docClientWidth, height: 900 },
    style: { backgroundColor: 'rgb(255, 255, 255)' },
  })
  const documentElement = createMockElement({
    tagName: 'HTML',
    rect: { top: 0, left: 0, right: docClientWidth, bottom: 900, width: docClientWidth, height: 900 },
    clientWidth: docClientWidth,
    scrollWidth: docScrollWidth,
  })
  documentElement.appendChild(body)

  const win = {
    getComputedStyle(el, pseudo) {
      if (pseudo === '::before') return el._beforeStyle || { content: 'none' }
      return el._style
    },
  }

  const doc = {
    nodeType: 9,
    body,
    documentElement,
    defaultView: win,
    querySelectorAll(selector) {
      return matchTree(body, selector)
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type).add(fn)
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn)
    },
    dispatch(type, event) {
      for (const fn of listeners.get(type) || []) fn(event)
    },
  }
  body.ownerDocument = doc
  documentElement.ownerDocument = doc
  return { doc, body, win }
}

test('auditPageGeometry and installFocusClipWatcher are self-contained for Playwright serialization', () => {
  const rehydratedAudit = new Function(`return (${auditPageGeometry.toString()})`)()
  const rehydratedWatcher = new Function(`return (${installFocusClipWatcher.toString()})`)()
  const { doc } = createMockDocument()
  assert.deepEqual(rehydratedAudit({ root: doc }), [])
  const dispose = rehydratedWatcher({ root: doc })
  assert.equal(typeof dispose, 'function')
  dispose()
})

test('auditPageGeometry catches nested card inside [role="dialog"] and ::before accent bar', () => {
  const { doc, body } = createMockDocument()
  const dialog = createMockElement({
    id: 'settings-dialog',
    attrs: { role: 'dialog' },
    rect: { top: 40, left: 100, right: 600, bottom: 500, width: 500, height: 460 },
  })
  const dialogCard = createMockElement({
    id: 'dialog-inner-card',
    rect: { top: 80, left: 120, right: 580, bottom: 240, width: 460, height: 160 },
    style: {
      borderTopLeftRadius: '12px',
      borderTopWidth: '1px',
      borderTopStyle: 'solid',
      borderTopColor: 'rgb(220, 220, 224)',
      backgroundColor: 'rgb(248, 248, 250)',
    },
  })
  dialog.appendChild(dialogCard)
  body.appendChild(dialog)

  const pseudoBarRow = createMockElement({
    tagName: 'DIV',
    id: 'tree-row',
    attrs: { 'aria-selected': 'true' },
    rect: { top: 520, left: 10, right: 200, bottom: 556, width: 190, height: 36 },
    beforeStyle: {
      content: '""',
      width: '2px',
      height: '24px',
      left: '0px',
      backgroundColor: 'rgb(0, 0, 0)',
    },
  })
  body.appendChild(pseudoBarRow)

  const violations = auditPageGeometry({ root: doc })
  assert.ok(violations.some((v) => v.ruleId === 'nested-card' && v.details.ancestorType === 'dialog'))
  assert.ok(violations.some((v) => v.ruleId === 'selection-accent-bar' && String(v.details.barSource).startsWith('::before')))
})

test('auditPageGeometry detects all 6 runtime UI geometry violations', () => {
  const { doc, body } = createMockDocument({ docScrollWidth: 1460, docClientWidth: 1440 })

  // 1. Clipped focus ring: input flush against overflow-hidden parent (0px top/left clearance)
  const clipParent = createMockElement({
    id: 'clip-box',
    rect: { top: 10, left: 10, right: 310, bottom: 60, width: 300, height: 50 },
    style: { overflowX: 'hidden', overflowY: 'hidden' },
  })
  const flushInput = createMockElement({
    tagName: 'INPUT',
    id: 'search-input',
    rect: { top: 10, left: 10, right: 200, bottom: 46, width: 190, height: 36 },
  })
  clipParent.appendChild(flushInput)
  body.appendChild(clipParent)

  // 2. Nested card inside outer card
  const outerCard = createMockElement({
    id: 'outer-card',
    rect: { top: 80, left: 10, right: 410, bottom: 280, width: 400, height: 200 },
    style: {
      borderTopLeftRadius: '12px',
      borderTopWidth: '1px',
      borderTopStyle: 'solid',
      borderTopColor: 'rgb(220, 220, 224)',
      backgroundColor: 'rgb(250, 250, 252)',
    },
  })
  const innerCard = createMockElement({
    id: 'inner-card',
    rect: { top: 100, left: 26, right: 394, bottom: 200, width: 368, height: 100 },
    style: {
      borderTopLeftRadius: '10px',
      borderTopWidth: '1px',
      borderTopStyle: 'solid',
      borderTopColor: 'rgb(220, 220, 224)',
      boxShadow: '0 1px 2px rgba(0, 0, 0, 0.08)',
    },
  })
  outerCard.appendChild(innerCard)
  body.appendChild(outerCard)

  // 3. Selection accent bar (2px left border on aria-current item)
  const navItem = createMockElement({
    tagName: 'A',
    id: 'active-nav',
    attrs: { href: '/specs', 'aria-current': 'page' },
    rect: { top: 300, left: 10, right: 180, bottom: 336, width: 170, height: 36 },
    style: {
      borderLeftWidth: '2px',
      borderLeftStyle: 'solid',
      borderLeftColor: 'rgb(29, 29, 31)',
    },
  })
  body.appendChild(navItem)

  // 4. Dialog right gutter misalignment (leftGap=0, rightGap=15px)
  const dialog = createMockElement({
    id: 'my-dialog',
    attrs: { role: 'dialog' },
    rect: { top: 400, left: 100, right: 600, bottom: 700, width: 500, height: 300 },
  })
  const dialogHeader = createMockElement({
    tagName: 'HEADER',
    attrs: { 'data-slot': 'dialog-header' },
    rect: { top: 400, left: 100, right: 585, bottom: 452, width: 485, height: 52 },
  })
  dialog.appendChild(dialogHeader)
  body.appendChild(dialog)

  // 5. Nested scrollers
  const outerScroller = createMockElement({
    id: 'outer-scroll',
    rect: { top: 720, left: 10, right: 310, bottom: 820, width: 300, height: 100 },
    style: { overflowY: 'auto' },
    clientHeight: 100,
    scrollHeight: 240,
  })
  const innerScroller = createMockElement({
    id: 'inner-scroll',
    rect: { top: 730, left: 20, right: 300, bottom: 810, width: 280, height: 80 },
    style: { overflowY: 'auto' },
    clientHeight: 80,
    scrollHeight: 180,
  })
  outerScroller.appendChild(innerScroller)
  body.appendChild(outerScroller)

  // 6. Phantom tablist horizontal scrollbar (2px subpixel overflow)
  const tablist = createMockElement({
    id: 'seg-tabs',
    attrs: { role: 'tablist' },
    rect: { top: 840, left: 10, right: 250, bottom: 876, width: 240, height: 36 },
    style: { overflowX: 'auto' },
    clientWidth: 240,
    scrollWidth: 242,
    offsetHeight: 51,
    clientHeight: 36,
  })
  body.appendChild(tablist)

  const violations = auditPageGeometry({ root: doc, minBufferPx: 4 })
  const ruleIds = new Set(violations.map((v) => v.ruleId))

  assert.ok(ruleIds.has('clipped-focus-ring'))
  assert.ok(ruleIds.has('nested-card'))
  assert.ok(ruleIds.has('selection-accent-bar'))
  assert.ok(ruleIds.has('dialog-right-gutter'))
  assert.ok(ruleIds.has('nested-scroller'))
  assert.ok(ruleIds.has('horizontal-overflow'))

  const report = formatAuditReport(violations)
  assert.match(report, /AIDevLib UI Audit: \d+ violation\(s\)/)
  assert.match(report, /clipped-focus-ring/)
})

test('auditPageGeometry returns empty list on clean geometry and formats 0-violation report', () => {
  const { doc, body } = createMockDocument()
  const safeParent = createMockElement({
    id: 'safe-box',
    rect: { top: 10, left: 10, right: 310, bottom: 70, width: 300, height: 60 },
    style: { overflowX: 'hidden', overflowY: 'hidden' },
  })
  const safeInput = createMockElement({
    tagName: 'INPUT',
    id: 'safe-input',
    rect: { top: 18, left: 18, right: 292, bottom: 54, width: 274, height: 36 },
  })
  safeParent.appendChild(safeInput)
  body.appendChild(safeParent)

  const violations = auditPageGeometry({ root: doc, minBufferPx: 4 })
  assert.deepEqual(violations, [])
  assert.equal(formatAuditReport(violations), 'AIDevLib UI Audit: 0 violations found.')
})

test('installFocusClipWatcher reports on focusin and cleans up on dispose()', () => {
  const { doc, body } = createMockDocument()
  const clipParent = createMockElement({
    id: 'clip-wrap',
    rect: { top: 0, left: 0, right: 200, bottom: 40, width: 200, height: 40 },
    style: { overflowX: 'hidden', overflowY: 'hidden' },
  })
  const btn = createMockElement({
    tagName: 'BUTTON',
    id: 'tight-btn',
    rect: { top: 1, left: 1, right: 100, bottom: 39, width: 99, height: 38 },
  })
  clipParent.appendChild(btn)
  body.appendChild(clipParent)

  const caught = []
  const dispose = installFocusClipWatcher({
    root: doc,
    minBufferPx: 4,
    onViolation: (v) => caught.push(v),
  })

  doc.dispatch('focusin', { target: btn })
  assert.equal(caught.length, 1)
  assert.equal(caught[0].ruleId, 'clipped-focus-ring')
  assert.equal(caught[0].selector, 'button#tight-btn')

  dispose()
  doc.dispatch('focusin', { target: btn })
  assert.equal(caught.length, 1)
})

test('auditPageGeometry ignores separator handles, full-bleed canvases, and fold-overflowing edges', () => {
  const { doc, body } = createMockDocument()

  // 1. Resizable split-pane separator spanning 100% height of overflow-hidden layout
  const layout = createMockElement({
    id: 'split-layout',
    rect: { top: 0, left: 0, right: 1440, bottom: 900, width: 1440, height: 900 },
    style: { overflowX: 'hidden', overflowY: 'hidden' },
  })
  const separator = createMockElement({
    tagName: 'DIV',
    id: 'split-handle',
    attrs: { role: 'separator', tabindex: '0' },
    rect: { top: 0, left: 240, right: 246, bottom: 900, width: 6, height: 900 },
  })
  layout.appendChild(separator)

  // 2. Full-bleed interactive flow canvas filling its stage 100%
  const stage = createMockElement({
    id: 'flow-stage',
    rect: { top: 100, left: 300, right: 1100, bottom: 700, width: 800, height: 600 },
    style: { overflowX: 'hidden', overflowY: 'hidden' },
  })
  const canvas = createMockElement({
    tagName: 'DIV',
    id: 'flow-canvas',
    attrs: { tabindex: '0' },
    rect: { top: 100, left: 300, right: 1100, bottom: 700, width: 800, height: 600 },
  })
  stage.appendChild(canvas)
  layout.appendChild(stage)

  // 3. Tall focusable grid extending 208px below scrollable container fold (not a clipped focus ring)
  const scroller = createMockElement({
    id: 'page-scroller',
    rect: { top: 0, left: 0, right: 1000, bottom: 600, width: 1000, height: 600 },
    style: { overflowX: 'auto', overflowY: 'auto' },
    clientHeight: 600,
    scrollHeight: 900,
  })
  const tallGrid = createMockElement({
    tagName: 'DIV',
    id: 'data-grid',
    attrs: { role: 'treegrid', tabindex: '0' },
    rect: { top: 100, left: 16, right: 984, bottom: 808, width: 968, height: 708 },
  })
  scroller.appendChild(tallGrid)
  layout.appendChild(scroller)

  body.appendChild(layout)

  const violations = auditPageGeometry({ root: doc, minBufferPx: 4, rules: ['clipped-focus-ring'] })
  assert.deepEqual(violations, [])
})
