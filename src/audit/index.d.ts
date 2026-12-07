export type AuditRuleId =
  | 'clipped-focus-ring'
  | 'nested-card'
  | 'selection-accent-bar'
  | 'dialog-right-gutter'
  | 'nested-scroller'
  | 'horizontal-overflow'

export type AuditSeverity = 'error' | 'warning'

export interface AuditViolation {
  ruleId: AuditRuleId | string
  severity: AuditSeverity
  selector: string
  message: string
  details: Record<string, unknown>
}

export interface AuditPageGeometryOptions {
  /** Root document or container element to inspect. Defaults to `document`. */
  root?: Document | Element
  /** Minimum clearance in px around focusable controls inside clipping ancestors. Default: 4 */
  minBufferPx?: number
  /** Optional subset of rule IDs to evaluate. */
  rules?: AuditRuleId[]
  /** Optional CSS selectors to exclude from clipped-focus-ring inspection. */
  ignoreSelectors?: string[]
}

export interface FocusClipWatcherOptions {
  /** Event root for `focusin` capture. Defaults to `document`. */
  root?: Document | Element
  /** Minimum clearance in px around focused controls. Default: 4 */
  minBufferPx?: number
  /** Optional CSS selectors to exclude from clipped-focus-ring inspection. */
  ignoreSelectors?: string[]
  /** Optional callback receiving each violation; defaults to `console.warn`. */
  onViolation?: (violation: AuditViolation) => void
}

/**
 * Inspect rendered DOM geometry and computed styles for UI craft violations.
 * Self-contained so it can be passed directly to Playwright's `page.evaluate(auditPageGeometry)`.
 */
export declare function auditPageGeometry(options?: AuditPageGeometryOptions): AuditViolation[]

/**
 * Attach a dev-time `focusin` listener alerting immediately on clipped focus rings.
 * Returns a cleanup function that removes the listener.
 */
export declare function installFocusClipWatcher(options?: FocusClipWatcherOptions): () => void

/**
 * Format audit violations into a concise report for CI logs or DevTools.
 */
export declare function formatAuditReport(violations: readonly AuditViolation[]): string
