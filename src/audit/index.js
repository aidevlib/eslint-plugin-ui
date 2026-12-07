/**
 * @aidevlib/eslint-plugin-ui/audit
 * Zero-dependency browser runtime DOM geometry probe for Playwright E2E and DevTools.
 *
 * NOTE: `auditPageGeometry` and `installFocusClipWatcher` are intentionally self-contained
 * (no free variables from module scope) so Playwright can serialize them directly via
 * `await page.evaluate(auditPageGeometry, { minBufferPx: 4 })`.
 */

/**
 * Inspect real rendered DOM geometry & computed styles for 6 UI craft violations:
 * 1. `clipped-focus-ring`
 * 2. `nested-card`
 * 3. `selection-accent-bar`
 * 4. `dialog-right-gutter`
 * 5. `nested-scroller`
 * 6. `horizontal-overflow`
 *
 * @param {{ root?: Document | Element, minBufferPx?: number, rules?: string[] }} [options]
 * @returns {Array<{ ruleId: string, severity: 'error' | 'warning', selector: string, message: string, details: Record<string, unknown> }>}
 */
export function auditPageGeometry(options) {
  const opts = options && typeof options === 'object' ? options : {}
  const minBufferPx = typeof opts.minBufferPx === 'number' ? opts.minBufferPx : 4
  const enabledRules = Array.isArray(opts.rules) ? new Set(opts.rules) : null
  const ignoreSelectors = Array.isArray(opts.ignoreSelectors)
    ? opts.ignoreSelectors.filter((s) => typeof s === 'string' && s.trim().length > 0)
    : []

  const matchesIgnored = (el) => {
    if (!el || ignoreSelectors.length === 0 || typeof el.matches !== 'function') return false
    for (const sel of ignoreSelectors) {
      try {
        if (el.matches(sel)) return true
      } catch {
        // Ignore invalid caller selectors gracefully
      }
    }
    return false
  }

  const root = opts.root || (typeof document !== 'undefined' ? document : null)
  if (!root) return []

  const doc = root.nodeType === 9 ? root : root.ownerDocument || (typeof document !== 'undefined' ? document : null)
  const win = (doc && doc.defaultView) || (typeof window !== 'undefined' ? window : null)
  if (!doc || !win || typeof win.getComputedStyle !== 'function') return []

  const violations = []

  const isRuleEnabled = (id) => !enabledRules || enabledRules.has(id)

  const buildSelector = (el) => {
    if (!el || !el.tagName) return '<unknown>'
    const tag = el.tagName.toLowerCase()
    if (el.id) return `${tag}#${el.id}`
    const slot = typeof el.getAttribute === 'function' ? el.getAttribute('data-slot') : null
    if (slot) return `${tag}[data-slot="${slot}"]`
    const role = typeof el.getAttribute === 'function' ? el.getAttribute('role') : null
    if (role) return `${tag}[role="${role}"]`
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : []
    return cls.length > 0 ? `${tag}.${cls.join('.')}` : tag
  }

  const isTransparentColor = (color) => {
    if (!color) return true
    const normalized = String(color).replace(/\s+/g, '').toLowerCase()
    return (
      normalized === 'transparent' ||
      normalized === 'rgba(0,0,0,0)' ||
      normalized === 'hsla(0,0%,0%,0)'
    )
  }

  const isVisible = (el) => {
    if (!el || typeof el.getBoundingClientRect !== 'function') return false
    const style = win.getComputedStyle(el)
    if (
      !style ||
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      parseFloat(style.opacity || '1') === 0
    ) {
      return false
    }
    const rect = el.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0
  }

  const queryAll = (selector) => {
    if (typeof root.querySelectorAll !== 'function') return []
    return Array.from(root.querySelectorAll(selector))
  }

  const isClippingOverflow = (val) =>
    val === 'hidden' || val === 'clip' || val === 'auto' || val === 'scroll'

  const isScrollableOverflow = (val) => val === 'auto' || val === 'scroll'

  // ---------------------------------------------------------------------------
  // 1. clipped-focus-ring
  // ---------------------------------------------------------------------------
  if (isRuleEnabled('clipped-focus-ring')) {
    const focusables = queryAll(
      'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]',
    )

    const FORM_CONTROL_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'])

    for (const el of focusables) {
      if (el.disabled || (typeof el.getAttribute === 'function' && el.getAttribute('aria-disabled') === 'true')) {
        continue
      }
      const elRole = typeof el.getAttribute === 'function' ? el.getAttribute('role') : null
      // Resizable split-pane handles (`role="separator"`) intentionally span 100% of their host axis
      if (elRole === 'separator') continue
      if (matchesIgnored(el)) continue
      if (!isVisible(el)) continue

      const elRect = el.getBoundingClientRect()
      let ancestor = el.parentElement

      while (ancestor && ancestor !== doc.body && ancestor !== doc.documentElement) {
        const aStyle = win.getComputedStyle(ancestor)
        const ox = aStyle.overflowX || aStyle.overflow || 'visible'
        const oy = aStyle.overflowY || aStyle.overflow || 'visible'

        if (isClippingOverflow(ox) || isClippingOverflow(oy)) {
          const aRect = ancestor.getBoundingClientRect()
          const bTop = parseFloat(aStyle.borderTopWidth || '0') || 0
          const bRight = parseFloat(aStyle.borderRightWidth || '0') || 0
          const bBottom = parseFloat(aStyle.borderBottomWidth || '0') || 0
          const bLeft = parseFloat(aStyle.borderLeftWidth || '0') || 0

          const clipTop = aRect.top + bTop
          const clipLeft = aRect.left + bLeft
          const clipRight =
            ancestor.clientWidth > 0 ? clipLeft + ancestor.clientWidth : aRect.right - bRight
          const clipBottom =
            ancestor.clientHeight > 0 ? clipTop + ancestor.clientHeight : aRect.bottom - bBottom

          // Ignore elements scrolled completely outside the visible scrollport
          const outsideViewport =
            elRect.bottom <= clipTop ||
            elRect.top >= clipBottom ||
            elRect.right <= clipLeft ||
            elRect.left >= clipRight
          if (outsideViewport) break

          const top = Math.round((elRect.top - clipTop) * 10) / 10
          const bottom = Math.round((clipBottom - elRect.bottom) * 10) / 10
          const left = Math.round((elRect.left - clipLeft) * 10) / 10
          const right = Math.round((clipRight - elRect.right) * 10) / 10

          // Ignore full-bleed interactive canvas/stage containers (e.g. BPMN/graph canvas with tabIndex=0)
          const isFullBleedCanvas =
            !FORM_CONTROL_TAGS.has(el.tagName) &&
            elRect.width >= 200 &&
            elRect.height >= 200 &&
            Math.abs(top) <= 1 &&
            Math.abs(bottom) <= 1 &&
            Math.abs(left) <= 1 &&
            Math.abs(right) <= 1
          if (isFullBleedCanvas) break

          // Only flag edges actually flush against the clip boundary (-2px..minBufferPx),
          // avoiding false positives on tall elements extending past a scrollport fold (e.g. bottom: -208px).
          const clippedSides = []
          if (isClippingOverflow(oy) && top >= -2 && top < minBufferPx) clippedSides.push(`top(${top}px)`)
          if (isClippingOverflow(oy) && bottom >= -2 && bottom < minBufferPx) clippedSides.push(`bottom(${bottom}px)`)
          if (isClippingOverflow(ox) && left >= -2 && left < minBufferPx) clippedSides.push(`left(${left}px)`)
          if (isClippingOverflow(ox) && right >= -2 && right < minBufferPx) clippedSides.push(`right(${right}px)`)

          if (clippedSides.length > 0) {
            const ancestorSel = buildSelector(ancestor)
            violations.push({
              ruleId: 'clipped-focus-ring',
              severity: 'error',
              selector: buildSelector(el),
              message: `可聚焦元素距裁切祖先 ${ancestorSel} 边缘不足 ${minBufferPx}px（${clippedSides.join(', ')}），聚焦环将被裁切。`,
              details: {
                top,
                right,
                bottom,
                left,
                minBufferPx,
                clippedSides,
                clipAncestor: ancestorSel,
                overflowX: ox,
                overflowY: oy,
              },
            })
          }
          break
        }
        ancestor = ancestor.parentElement
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 2. nested-card
  // ---------------------------------------------------------------------------
  if (isRuleEnabled('nested-card')) {
    const IGNORED_CARD_TAGS = new Set([
      'HTML',
      'BODY',
      'BUTTON',
      'A',
      'INPUT',
      'SELECT',
      'TEXTAREA',
      'SPAN',
      'LABEL',
      'IMG',
      'SVG',
      'NAV',
      'HEADER',
      'FOOTER',
      'TABLE',
      'THEAD',
      'TBODY',
      'TR',
      'TD',
      'TH',
    ])

    const isComputedCard = (el) => {
      if (!el || IGNORED_CARD_TAGS.has(el.tagName)) return false
      if (!isVisible(el)) return false
      const role = typeof el.getAttribute === 'function' ? el.getAttribute('role') : null
      if (role === 'dialog' || role === 'alertdialog') return false

      const rect = el.getBoundingClientRect()
      if (rect.width < 120 || rect.height < 48) return false

      const style = win.getComputedStyle(el)
      const radius = parseFloat(style.borderTopLeftRadius || style.borderRadius || '0') || 0
      const hasRounded = radius >= 4

      const bWidth = Math.max(
        parseFloat(style.borderTopWidth || '0') || 0,
        parseFloat(style.borderRightWidth || '0') || 0,
        parseFloat(style.borderBottomWidth || '0') || 0,
        parseFloat(style.borderLeftWidth || '0') || 0,
      )
      const hasBorder =
        bWidth >= 0.5 &&
        style.borderTopStyle !== 'none' &&
        !isTransparentColor(style.borderTopColor || style.borderColor)

      const hasShadow = Boolean(style.boxShadow && style.boxShadow !== 'none')
      const parentBg = el.parentElement
        ? win.getComputedStyle(el.parentElement).backgroundColor
        : ''
      const hasDistinctBg =
        !isTransparentColor(style.backgroundColor) && style.backgroundColor !== parentBg

      const cues = Number(hasRounded) + Number(hasBorder) + Number(hasShadow || hasDistinctBg)
      return cues >= 2 && (hasBorder || hasShadow)
    }

    const allElements = queryAll('*')
    const cardSet = new Set()
    for (const el of allElements) {
      if (isComputedCard(el)) cardSet.add(el)
    }

    for (const card of cardSet) {
      let anc = card.parentElement
      while (anc && anc !== doc.body) {
        const ancRole = typeof anc.getAttribute === 'function' ? anc.getAttribute('role') : null
        if (ancRole === 'dialog' || ancRole === 'alertdialog') {
          violations.push({
            ruleId: 'nested-card',
            severity: 'error',
            selector: buildSelector(card),
            message: `弹窗/抽屉 ${buildSelector(anc)} 内部禁止再嵌套卡片容器 ${buildSelector(card)}。`,
            details: { ancestor: buildSelector(anc), ancestorType: ancRole },
          })
          break
        }
        if (cardSet.has(anc)) {
          violations.push({
            ruleId: 'nested-card',
            severity: 'error',
            selector: buildSelector(card),
            message: `检测到卡片嵌套卡片：${buildSelector(card)} 位于外层卡片 ${buildSelector(anc)} 内部（容器层级 > 1）。`,
            details: { ancestor: buildSelector(anc), ancestorType: 'card' },
          })
          break
        }
        anc = anc.parentElement
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 3. selection-accent-bar
  // ---------------------------------------------------------------------------
  if (isRuleEnabled('selection-accent-bar')) {
    const selectedEls = queryAll(
      '[aria-current]:not([aria-current="false"]), [aria-selected="true"], [data-active="true"], [data-selected="true"]',
    )

    for (const el of selectedEls) {
      if (!isVisible(el)) continue
      const style = win.getComputedStyle(el)
      const borderLeftW = parseFloat(style.borderLeftWidth || '0') || 0
      const hasLeftBorderBar =
        borderLeftW >= 2 &&
        style.borderLeftStyle !== 'none' &&
        !isTransparentColor(style.borderLeftColor)

      let barSource = hasLeftBorderBar ? `border-left-width(${borderLeftW}px)` : null

      if (!barSource) {
        const before = win.getComputedStyle(el, '::before')
        if (before && before.content && before.content !== 'none' && before.content !== 'normal') {
          const bw = parseFloat(before.width || '0') || 0
          const bh = parseFloat(before.height || '0') || 0
          const bLeft = parseFloat(before.left || '0') || 0
          if (bw > 0 && bw <= 4 && bh >= 10 && Math.abs(bLeft) <= 4 && !isTransparentColor(before.backgroundColor)) {
            barSource = `::before(width=${bw}px)`
          }
        }
      }

      if (!barSource && el.children) {
        const elRect = el.getBoundingClientRect()
        for (const child of Array.from(el.children)) {
          if (!isVisible(child)) continue
          const cRect = child.getBoundingClientRect()
          const cStyle = win.getComputedStyle(child)
          if (
            cRect.left - elRect.left <= 4 &&
            cRect.width > 0 &&
            cRect.width <= 4 &&
            cRect.height >= 10 &&
            !isTransparentColor(cStyle.backgroundColor)
          ) {
            barSource = `child(${buildSelector(child)}, width=${Math.round(cRect.width)}px)`
            break
          }
        }
      }

      if (barSource) {
        violations.push({
          ruleId: 'selection-accent-bar',
          severity: 'error',
          selector: buildSelector(el),
          message: `选中态元素检测到左侧竖条装饰（${barSource}），应改为纯净无边框圆角浅底填充。`,
          details: { barSource },
        })
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 4. dialog-right-gutter
  // ---------------------------------------------------------------------------
  if (isRuleEnabled('dialog-right-gutter')) {
    const dialogs = queryAll('[role="dialog"], [role="alertdialog"]')
    for (const dialog of dialogs) {
      if (!isVisible(dialog)) continue
      const dRect = dialog.getBoundingClientRect()
      const dStyle = win.getComputedStyle(dialog)
      const bLeft = parseFloat(dStyle.borderLeftWidth || '0') || 0
      const bRight = parseFloat(dStyle.borderRightWidth || '0') || 0
      const innerLeft = dRect.left + bLeft
      const innerRight = dRect.right - bRight

      const parts = Array.from(
        dialog.querySelectorAll(
          '[data-slot="dialog-header"], [data-slot="dialog-footer"], [data-slot="sheet-header"], [data-slot="sheet-footer"], header, footer',
        ),
      )

      for (const part of parts) {
        if (!isVisible(part)) continue
        const pRect = part.getBoundingClientRect()
        if (pRect.width < dRect.width * 0.5) continue

        const leftGap = Math.round((pRect.left - innerLeft) * 10) / 10
        const rightGap = Math.round((innerRight - pRect.right) * 10) / 10
        const diff = Math.round(Math.abs(rightGap - leftGap) * 10) / 10

        if (diff > 2 || rightGap < -2) {
          violations.push({
            ruleId: 'dialog-right-gutter',
            severity: 'error',
            selector: buildSelector(part),
            message: `弹窗内部页眉/页脚右缘不齐（左距 ${leftGap}px，右距 ${rightGap}px，差值 ${diff}px > 2px）。`,
            details: {
              dialog: buildSelector(dialog),
              leftGap,
              rightGap,
              diff,
            },
          })
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 5. nested-scroller
  // ---------------------------------------------------------------------------
  if (isRuleEnabled('nested-scroller')) {
    const scrollers = new Set()
    for (const el of queryAll('*')) {
      if (el === doc.body || el === doc.documentElement) continue
      if (!isVisible(el)) continue
      const style = win.getComputedStyle(el)
      const ox = style.overflowX || style.overflow || 'visible'
      const oy = style.overflowY || style.overflow || 'visible'
      const canScrollY = isScrollableOverflow(oy) && el.scrollHeight > el.clientHeight + 1
      const canScrollX = isScrollableOverflow(ox) && el.scrollWidth > el.clientWidth + 1
      if (canScrollY || canScrollX) {
        scrollers.add(el)
      }
    }

    for (const scroller of scrollers) {
      let anc = scroller.parentElement
      while (anc && anc !== doc.body) {
        if (scrollers.has(anc)) {
          violations.push({
            ruleId: 'nested-scroller',
            severity: 'warning',
            selector: buildSelector(scroller),
            message: `检测到双层嵌套滚动容器：${buildSelector(scroller)} 位于外层滚动容器 ${buildSelector(anc)} 内部。`,
            details: { ancestor: buildSelector(anc) },
          })
          break
        }
        anc = anc.parentElement
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 6. horizontal-overflow
  // ---------------------------------------------------------------------------
  if (isRuleEnabled('horizontal-overflow')) {
    const docEl = doc.documentElement
    if (docEl && docEl.scrollWidth > docEl.clientWidth + 1) {
      violations.push({
        ruleId: 'horizontal-overflow',
        severity: 'error',
        selector: 'html',
        message: `页面出现视口级水平溢出（scrollWidth=${docEl.scrollWidth}px > clientWidth=${docEl.clientWidth}px）。`,
        details: {
          kind: 'viewport',
          scrollWidth: docEl.scrollWidth,
          clientWidth: docEl.clientWidth,
          overflowPx: docEl.scrollWidth - docEl.clientWidth,
        },
      })
    }

    const tablists = queryAll('[role="tablist"]')
    for (const tablist of tablists) {
      if (!isVisible(tablist)) continue
      const candidates = [tablist]
      if (tablist.parentElement && tablist.parentElement !== doc.body) {
        candidates.push(tablist.parentElement)
      }
      for (const target of candidates) {
        const style = win.getComputedStyle(target)
        const ox = style.overflowX || style.overflow || 'visible'
        if (!isScrollableOverflow(ox)) continue
        const overflowPx = target.scrollWidth - target.clientWidth
        const scrollbarThickness = target.offsetHeight - target.clientHeight
        if ((overflowPx > 0 && overflowPx <= 16) || scrollbarThickness >= 6) {
          violations.push({
            ruleId: 'horizontal-overflow',
            severity: 'error',
            selector: buildSelector(target),
            message: `标签栏容器出现亚像素幽灵横滚条（overflowPx=${overflowPx}px，scrollbarHeight=${scrollbarThickness}px）。请补齐 .no-scrollbar 与宽屏 overflow-visible。`,
            details: {
              kind: 'phantom-tablist-scrollbar',
              overflowPx,
              scrollbarThickness,
            },
          })
          break
        }
      }
    }
  }

  return violations
}

/**
 * Install a development-time `focusin` listener that warns immediately whenever
 * the focused element is closer than `minBufferPx` to a clipping ancestor.
 * Returns a `dispose()` cleanup function.
 *
 * @param {{ root?: Document | Element, minBufferPx?: number, onViolation?: (violation: Record<string, unknown>) => void }} [options]
 * @returns {() => void}
 */
export function installFocusClipWatcher(options) {
  const opts = options && typeof options === 'object' ? options : {}
  const minBufferPx = typeof opts.minBufferPx === 'number' ? opts.minBufferPx : 4
  const root = opts.root || (typeof document !== 'undefined' ? document : null)
  if (!root || typeof root.addEventListener !== 'function') {
    return () => {}
  }

  const doc = root.nodeType === 9 ? root : root.ownerDocument || (typeof document !== 'undefined' ? document : null)
  const win = (doc && doc.defaultView) || (typeof window !== 'undefined' ? window : null)
  if (!doc || !win || typeof win.getComputedStyle !== 'function') {
    return () => {}
  }

  const isClipping = (val) => val === 'hidden' || val === 'clip' || val === 'auto' || val === 'scroll'

  const buildSelector = (el) => {
    if (!el || !el.tagName) return '<unknown>'
    const tag = el.tagName.toLowerCase()
    if (el.id) return `${tag}#${el.id}`
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : []
    return cls.length > 0 ? `${tag}.${cls.join('.')}` : tag
  }

  const handleFocusIn = (event) => {
    const el = event && event.target
    if (!el || typeof el.getBoundingClientRect !== 'function') return
    if (typeof el.getAttribute === 'function' && el.getAttribute('role') === 'separator') return
    const ignoreSelectors = Array.isArray(opts.ignoreSelectors)
      ? opts.ignoreSelectors.filter((s) => typeof s === 'string' && s.trim().length > 0)
      : []
    if (ignoreSelectors.length > 0 && typeof el.matches === 'function') {
      for (const sel of ignoreSelectors) {
        try {
          if (el.matches(sel)) return
        } catch {
          // Ignore invalid caller selectors
        }
      }
    }

    const FORM_CONTROL_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'])
    const elRect = el.getBoundingClientRect()
    let anc = el.parentElement
    while (anc && anc !== doc.body && anc !== doc.documentElement) {
      const aStyle = win.getComputedStyle(anc)
      const ox = aStyle.overflowX || aStyle.overflow || 'visible'
      const oy = aStyle.overflowY || aStyle.overflow || 'visible'
      if (isClipping(ox) || isClipping(oy)) {
        const aRect = anc.getBoundingClientRect()
        const bTop = parseFloat(aStyle.borderTopWidth || '0') || 0
        const bRight = parseFloat(aStyle.borderRightWidth || '0') || 0
        const bBottom = parseFloat(aStyle.borderBottomWidth || '0') || 0
        const bLeft = parseFloat(aStyle.borderLeftWidth || '0') || 0

        const clipTop = aRect.top + bTop
        const clipLeft = aRect.left + bLeft
        const clipRight = anc.clientWidth > 0 ? clipLeft + anc.clientWidth : aRect.right - bRight
        const clipBottom = anc.clientHeight > 0 ? clipTop + anc.clientHeight : aRect.bottom - bBottom

        const top = Math.round((elRect.top - clipTop) * 10) / 10
        const bottom = Math.round((clipBottom - elRect.bottom) * 10) / 10
        const left = Math.round((elRect.left - clipLeft) * 10) / 10
        const right = Math.round((clipRight - elRect.right) * 10) / 10

        const isFullBleedCanvas =
          !FORM_CONTROL_TAGS.has(el.tagName) &&
          elRect.width >= 200 &&
          elRect.height >= 200 &&
          Math.abs(top) <= 1 &&
          Math.abs(bottom) <= 1 &&
          Math.abs(left) <= 1 &&
          Math.abs(right) <= 1
        if (isFullBleedCanvas) break

        const clippedSides = []
        if (isClipping(oy) && top >= -2 && top < minBufferPx) clippedSides.push(`top(${top}px)`)
        if (isClipping(oy) && bottom >= -2 && bottom < minBufferPx) clippedSides.push(`bottom(${bottom}px)`)
        if (isClipping(ox) && left >= -2 && left < minBufferPx) clippedSides.push(`left(${left}px)`)
        if (isClipping(ox) && right >= -2 && right < minBufferPx) clippedSides.push(`right(${right}px)`)

        if (clippedSides.length > 0) {
          const ancestorSel = buildSelector(anc)
          const violation = {
            ruleId: 'clipped-focus-ring',
            severity: 'error',
            selector: buildSelector(el),
            message: `聚焦元素 ${buildSelector(el)} 距裁切祖先 ${ancestorSel} 边缘不足 ${minBufferPx}px（${clippedSides.join(', ')}）。`,
            details: { top, right, bottom, left, minBufferPx, clippedSides, clipAncestor: ancestorSel },
          }
          if (typeof opts.onViolation === 'function') {
            opts.onViolation(violation)
          } else if (typeof console !== 'undefined' && typeof console.warn === 'function') {
            console.warn('[aidevlib/ui-audit]', violation.message, violation.details)
          }
        }
        break
      }
      anc = anc.parentElement
    }
  }

  root.addEventListener('focusin', handleFocusIn, true)
  return () => {
    root.removeEventListener('focusin', handleFocusIn, true)
  }
}

/**
 * Format violations from `auditPageGeometry` into a concise human/CI readable report.
 * @param {Array<{ ruleId: string, severity: string, selector: string, message: string }>} violations
 * @returns {string}
 */
export function formatAuditReport(violations) {
  if (!Array.isArray(violations) || violations.length === 0) {
    return 'AIDevLib UI Audit: 0 violations found.'
  }

  const counts = new Map()
  for (const v of violations) {
    counts.set(v.ruleId, (counts.get(v.ruleId) || 0) + 1)
  }

  const summary = Array.from(counts.entries())
    .map(([ruleId, count]) => `${ruleId}=${count}`)
    .join(', ')

  const lines = [
    `AIDevLib UI Audit: ${violations.length} violation(s) (${summary})`,
    ...violations.map(
      (v, idx) =>
        `  ${idx + 1}. [${String(v.severity || 'error').toUpperCase()}] ${v.ruleId} @ ${v.selector}: ${v.message}`,
    ),
  ]
  return lines.join('\n')
}
