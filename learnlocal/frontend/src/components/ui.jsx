import { forwardRef } from 'react'

/*
 * Shared Quartz primitives for every screen.
 * Use classes and CSS vars only. No CSS imports here.
 */

const btnBase = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 'var(--space-2)',
  font: 'var(--type-button)',
  borderRadius: 'var(--radius-soft)',
  border: '1px solid var(--line-control)',
  cursor: 'pointer',
  textDecoration: 'none',
  whiteSpace: 'nowrap',
}

const btnSizes = {
  sm: { minHeight: 'var(--control-sm)', padding: '0 var(--space-2)', fontSize: '13px' },
  md: { minHeight: 'var(--control)', padding: '0 var(--space-3)' },
  lg: { minHeight: 'var(--control-lg)', padding: '0 var(--space-4)' },
}

const btnVariants = {
  primary: {
    background: 'var(--button-primary)',
    borderColor: 'var(--button-primary)',
    color: 'var(--text-inverse)',
  },
  secondary: {
    background: 'var(--surface-page)',
    borderColor: 'var(--line-control)',
    color: 'var(--text-1)',
  },
  ghost: {
    background: 'transparent',
    borderColor: 'transparent',
    color: 'var(--text-1)',
  },
  danger: {
    background: 'var(--fail-mark)',
    borderColor: 'var(--fail-mark)',
    color: 'var(--text-inverse)',
  },
}

/**
 * Button with Quartz variants and sizes.
 * @param {object} props
 * @param {'primary'|'secondary'|'ghost'|'danger'} [props.variant]
 * @param {'sm'|'md'|'lg'} [props.size]
 * @param {boolean} [props.disabled]
 * @param {React.ReactNode} props.children
 */
export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', style, className, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      className={className}
      style={{ ...btnBase, ...btnSizes[size], ...btnVariants[variant], ...style }}
      {...rest}
    />
  )
})

/**
 * Card surface.
 * @param {object} props
 * @param {React.ReactNode} props.children
 * @param {string} [props.className]
 */
export const Card = forwardRef(function Card({ className, style, ...rest }, ref) {
  return (
    <div
      ref={ref}
      className={className ? `surface-card ${className}` : 'surface-card'}
      style={{ ...style }}
      {...rest}
    />
  )
})

/**
 * Label, hint, and error wrapper for form controls.
 * @param {object} props
 * @param {string} props.label
 * @param {string} [props.htmlFor]
 * @param {string} [props.hint]
 * @param {string} [props.error]
 * @param {React.ReactNode} props.children
 */
export function Field({ label, htmlFor, hint, error, children }) {
  const describedBy = [hint && `${htmlFor}-hint`, error && `${htmlFor}-error`]
    .filter(Boolean)
    .join(' ') || undefined
  return (
    <div style={{ display: 'grid', gap: 'var(--space-1)' }}>
      <label htmlFor={htmlFor} style={{ font: 'var(--type-label)', color: 'var(--text-1)' }}>
        {label}
      </label>
      <div data-describedby={describedBy}>{children}</div>
      {hint && !error ? (
        <span id={`${htmlFor}-hint`} style={{ font: 'var(--type-body-sm)', color: 'var(--text-2)' }}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${htmlFor}-error`} role="alert" style={{ font: 'var(--type-body-sm)', color: 'var(--fail-text)' }}>
          {error}
        </span>
      ) : null}
    </div>
  )
}

/**
 * Text input in Quartz roles.
 * @param {object} props
 * @param {string} [props.id]
 * @param {boolean} [props.invalid]
 */
export const Input = forwardRef(function Input({ id, invalid, style, ...rest }, ref) {
  return (
    <input
      ref={ref}
      id={id}
      aria-invalid={invalid || undefined}
      style={{
        width: '100%',
        minHeight: 'var(--control)',
        padding: '0 var(--space-3)',
        background: 'var(--surface-card)',
        border: `1px solid ${invalid ? 'var(--fail-line)' : 'var(--line-control)'}`,
        borderRadius: 'var(--radius-soft)',
        color: 'var(--text-1)',
        font: 'var(--type-body)',
        ...style,
      }}
      {...rest}
    />
  )
})

/**
 * Select in Quartz roles.
 * @param {object} props
 * @param {string} [props.id]
 * @param {boolean} [props.invalid]
 */
export const Select = forwardRef(function Select({ id, invalid, style, children, ...rest }, ref) {
  return (
    <select
      ref={ref}
      id={id}
      aria-invalid={invalid || undefined}
      style={{
        width: '100%',
        minHeight: 'var(--control)',
        padding: '0 var(--space-3)',
        background: 'var(--surface-card)',
        border: `1px solid ${invalid ? 'var(--fail-line)' : 'var(--line-control)'}`,
        borderRadius: 'var(--radius-soft)',
        color: 'var(--text-1)',
        font: 'var(--type-body)',
        ...style,
      }}
      {...rest}
    >
      {children}
    </select>
  )
})

const badgeTones = {
  neutral: { background: 'var(--surface-selected)', color: 'var(--text-1)', border: '1px solid var(--line-frame)' },
  info: { background: 'var(--hue-3-wash)', color: 'var(--hue-3-label)', border: '1px solid var(--hue-3-line)' },
  success: { background: 'var(--hue-5-wash)', color: 'var(--hue-5-label)', border: '1px solid var(--hue-5-line)' },
  warn: { background: 'var(--warn-wash)', color: 'var(--warn-label)', border: '1px solid var(--warn-line)' },
  danger: { background: 'var(--fail-wash)', color: 'var(--fail-label)', border: '1px solid var(--fail-line)' },
}

/**
 * Small status tag.
 * @param {object} props
 * @param {'neutral'|'info'|'success'|'warn'|'danger'} [props.tone]
 * @param {React.ReactNode} props.children
 */
export function Badge({ tone = 'neutral', style, children }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        minHeight: 'var(--control-xs)',
        padding: '0 var(--space-2)',
        borderRadius: 'var(--radius-full)',
        font: 'var(--type-tag)',
        ...badgeTones[tone],
        ...style,
      }}
    >
      {children}
    </span>
  )
}

/**
 * Chip for filters and tags.
 * @param {object} props
 * @param {boolean} [props.selected]
 * @param {boolean} [props.disabled]
 * @param {React.ReactNode} props.children
 */
export const Chip = forwardRef(function Chip({ selected, style, ...rest }, ref) {
  return (
    <button
      ref={ref}
      aria-pressed={selected ? true : false}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        minHeight: 'var(--control-sm)',
        padding: '0 var(--space-3)',
        borderRadius: 'var(--radius-full)',
        border: `1px solid ${selected ? 'var(--border-focus)' : 'var(--line-control)'}`,
        background: selected ? 'var(--surface-selected)' : 'var(--surface-page)',
        color: 'var(--text-1)',
        font: 'var(--type-label)',
        cursor: 'pointer',
        ...style,
      }}
      {...rest}
    />
  )
})

const alertTones = {
  info: { background: 'var(--hue-3-wash)', border: '1px solid var(--hue-3-line)', color: 'var(--text-1)' },
  warn: { background: 'var(--warn-wash)', border: '1px solid var(--warn-line)', color: 'var(--text-1)' },
  fail: { background: 'var(--fail-wash)', border: '1px solid var(--fail-line)', color: 'var(--text-1)' },
  success: { background: 'var(--hue-5-wash)', border: '1px solid var(--hue-5-line)', color: 'var(--text-1)' },
}

/**
 * Inline alert region.
 * @param {object} props
 * @param {'info'|'warn'|'fail'|'success'} [props.tone]
 * @param {React.ReactNode} props.children
 */
export function Alert({ tone = 'info', style, children }) {
  return (
    <div
      role={tone === 'fail' ? 'alert' : 'status'}
      style={{
        padding: 'var(--space-3)',
        borderRadius: 'var(--radius-soft)',
        font: 'var(--type-body)',
        display: 'flex',
        gap: 'var(--space-2)',
        alignItems: 'flex-start',
        ...alertTones[tone],
        ...style,
      }}
    >
      <span>{children}</span>
    </div>
  )
}

/**
 * Empty placeholder with optional action.
 * @param {object} props
 * @param {string} props.title
 * @param {string} [props.description]
 * @param {React.ReactNode} [props.action]
 */
export function EmptyState({ title, description, action }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: 'var(--space-2)',
        padding: 'var(--space-8) var(--space-4)',
      }}
    >
      <strong style={{ font: 'var(--type-heading)', color: 'var(--text-1)' }}>
        {title}
      </strong>
      {description ? (
        <p style={{ margin: 0, font: 'var(--type-body)', color: 'var(--text-2)', maxWidth: 420 }}>
          {description}
        </p>
      ) : null}
      {action ? <div style={{ marginTop: 'var(--space-2)' }}>{action}</div> : null}
    </div>
  )
}

/**
 * Loading placeholder block.
 * @param {object} props
 * @param {string} [props.label]
 * @param {number} [props.width]
 * @param {number} [props.height]
 */
export function Skeleton({ label = 'Loading', width = '100%', height = 16, style }) {
  return (
    <div
      role="status"
      aria-label={label}
      aria-busy="true"
      style={{
        width,
        height,
        borderRadius: 'var(--radius-soft)',
        background: 'var(--surface-selected)',
        ...style,
      }}
    />
  )
}

/**
 * Page header with title, description, and actions.
 * @param {object} props
 * @param {string} props.title
 * @param {string} [props.description]
 * @param {React.ReactNode} [props.actions]
 */
export function PageHeader({ title, description, actions }) {
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: 'var(--space-3)',
        marginBottom: 'var(--space-6)',
      }}
    >
      <div style={{ minWidth: 0, flex: '1 1 auto' }}>
        <h1 style={{ font: 'var(--type-heading-lg)', margin: 0, color: 'var(--text-1)' }}>
          {title}
        </h1>
        {description ? (
          <p style={{ margin: 'var(--space-1) 0 0', font: 'var(--type-body)', color: 'var(--text-2)' }}>
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div style={{ display: 'inline-flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>{actions}</div>
      ) : null}
    </div>
  )
}

/**
 * Large numeric stat.
 * @param {object} props
 * @param {string} props.label
 * @param {string|number} props.value
 * @param {string} [props.hint]
 */
export function Stat({ label, value, hint }) {
  return (
    <div style={{ display: 'grid', gap: 'var(--space-1)' }}>
      <span style={{ font: 'var(--type-label-sm)', color: 'var(--text-2)' }}>{label}</span>
      <strong style={{ font: 'var(--type-stat)', color: 'var(--text-1)', letterSpacing: 'var(--tracking-heading)' }}>
        {value}
      </strong>
      {hint ? (
        <span style={{ font: 'var(--type-body-sm)', color: 'var(--text-3)' }}>{hint}</span>
      ) : null}
    </div>
  )
}
