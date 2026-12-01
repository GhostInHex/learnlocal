import { useEffect, useState } from 'react'
import {
  Bell, Warning, TrendDown,
  Copy, Eye, EyeSlash,
  Key, X, MagnifyingGlass,
} from '@phosphor-icons/react'
import FormattedText from '../../components/FormattedText'

// ── Helpers ─────────────────────────────────────────────────────

export function getISOWeekString() {
  const now = new Date()
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
  const dayNum = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7)
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`
}

export function useSecondsAgo(dataUpdatedAt) {
  const [secs, setSecs] = useState(0)
  useEffect(() => {
    if (!dataUpdatedAt) return
    const tick = () => setSecs(Math.floor((Date.now() - dataUpdatedAt) / 1000))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [dataUpdatedAt])
  return secs
}

export function relativeTime(isoString) {
  if (!isoString) return '—'
  // All DB timestamps are stored in UTC. Append 'Z' if no timezone suffix
  // so JavaScript Date parses them as UTC, not local time.
  const utc = /Z$|[+-]\d{2}:?\d{2}$/.test(isoString) ? isoString : isoString + 'Z'
  const d = new Date(utc)
  const now = new Date()
  if (now - d < 0) return 'Just now'
  const diffMs = now - d
  if (diffMs < 3600000) return 'Just now'
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const dDay = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const diffDays = Math.floor((today - dDay) / 86400000)
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays} days ago`
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function renderMarkdown(text) {
  if (!text) return null
  return <FormattedText text={text} compact fontSize={13} headingSize={15} color="var(--color-text)" />
}

// ── Alert helpers ────────────────────────────────────────────────

export const ALERT_META = {
  inactive_3_days: { label: 'Away for 3+ days', Icon: Bell,      color: 'var(--fail-mark)', bg: 'var(--fail-wash)' },
  stuck_on_topic:  { label: 'Needs help with a topic', Icon: Warning,   color: 'var(--warn-mark)', bg: 'var(--warn-wash)' },
  level_dropped:   { label: 'Progress dipped recently',    Icon: TrendDown, color: 'var(--fail-mark)', bg: 'var(--fail-wash)' },
}

export function AlertBadge({ type }) {
  const { label, Icon, color, bg } = ALERT_META[type] || { label: type, Icon: Warning, color: 'var(--text-3)', bg: 'var(--surface-card)' }
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '2px 8px', borderRadius: 'var(--radius-soft)',
      background: bg, color, fontSize: '0.78rem', fontWeight: 500,
    }}>
      <Icon size={12} weight="bold" />
      {label}
    </span>
  )
}

export function AlertDot({ alerts }) {
  if (!alerts?.length) return null
  const { Icon, color, bg, label } = ALERT_META[alerts[0]] || ALERT_META.stuck_on_topic
  return (
    <span title={alerts.map(a => ALERT_META[a]?.label || a).join(', ')} style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: 22, height: 22, borderRadius: 'var(--radius-full)',
      background: bg, color, flexShrink: 0,
    }}>
      <Icon size={13} weight="bold" />
    </span>
  )
}

export function SearchBox({ value, onChange, placeholder, style }) {
  return (
    <label style={{ position: 'relative', minWidth: 220, flex: '1 1 260px', maxWidth: 360, ...style }}>
      <MagnifyingGlass size={16} style={{ position: 'absolute', left: 12, top: 13, color: 'var(--color-text-muted)' }} />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="td-input"
        style={{
          padding: '9px 11px 9px 40px',
        }}
      />
    </label>
  )
}

export const ignoredSecretProps = {
  type: 'text',
  autoComplete: 'off',
  spellCheck: false,
  'data-lpignore': 'true',
  'data-1p-ignore': 'true',
  'data-form-type': 'other',
}

export function randomPassword() {
  return `teach-${Math.random().toString(36).slice(2, 8)}`
}

export function randomPin() {
  return String(Math.floor(1000 + Math.random() * 9000))
}

export function CopyButton({ value, label = 'Copy' }) {
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard?.writeText(value || '')}
      title={label}
      className="td-compact-btn"
      style={{ padding: '4px 8px' }}
    >
      <Copy size={13} />
      {label}
    </button>
  )
}

export function SecretCell({ value }) {
  const [visible, setVisible] = useState(false)
  return (
    <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
      <code style={{ fontFamily: 'inherit', color: 'var(--color-text)' }}>{visible ? value || '—' : '••••'}</code>
      <button type="button" onClick={() => setVisible((v) => !v)} title={visible ? 'Hide' : 'Show'} className="td-compact-btn" style={{ padding: 4 }}>
        {visible ? <EyeSlash size={13} /> : <Eye size={13} />}
      </button>
      {value && <CopyButton value={value} label="Copy" />}
    </span>
  )
}

export function ChangePasswordModal({ onClose, onSubmit }) {
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm_password: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!form.current_password || !form.new_password || !form.confirm_password) {
      setError('Please fill in all three fields.')
      return
    }
    if (form.new_password !== form.confirm_password) {
      setError('The new passwords you entered do not match.')
      return
    }
    if (form.new_password.length < 6) {
      setError('Your new password needs at least 6 characters.')
      return
    }
    setSaving(true)
    try {
      await onSubmit(form)
      onClose()
    } catch (err) {
      setError(err.message || 'We could not update your password.')
      setSaving(false)
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', padding: 18 }}>
      <form onSubmit={submit} style={{ width: '100%', maxWidth: 390, maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', padding: 18, display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Key size={20} weight="duotone" />
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Update Your Password</h2>
          <button type="button" onClick={onClose} style={{ marginLeft: 'auto', border: 'none', background: 'transparent', color: 'var(--color-text-muted)', cursor: 'pointer' }}>
            <X size={18} />
          </button>
        </div>
        {[
          ['current_password', 'Your current password'],
          ['new_password', 'Choose a new password'],
          ['confirm_password', 'Type the new password again'],
        ].map(([key, label]) => (
          <label key={key} style={{ display: 'grid', gap: 5, fontSize: '0.84rem', color: 'var(--color-text-muted)' }}>
            {label}
            <input
              {...ignoredSecretProps}
              name={`learnlocal_${key}`}
              value={form[key]}
              onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
              className="td-input"
              style={{ WebkitTextSecurity: 'disc' }}
            />
          </label>
        ))}
        {error && <div style={{ color: 'var(--danger)', fontSize: '0.84rem' }}>{error}</div>}
        <button type="submit" disabled={saving} className="td-cta-btn" style={{ justifyContent: 'center', minHeight: 44 }}>
          {saving ? 'Saving...' : 'Save New Password'}
        </button>
      </form>
    </div>
  )
}

export function ResetSecretModal({ kind, targetName, saving, error, onClose, onSubmit }) {
  const isPin = kind === 'pin'
  const [form, setForm] = useState({ value: '', confirm: '' })
  const [localError, setLocalError] = useState('')

  function updateValue(key, value) {
    setLocalError('')
    const next = isPin ? value.replace(/\D/g, '').slice(0, 4) : value
    setForm((current) => ({ ...current, [key]: next }))
  }

  async function submit(e) {
    e.preventDefault()
    setLocalError('')
    if (!form.value || !form.confirm) {
      setLocalError('Please fill in both fields.')
      return
    }
    if (form.value !== form.confirm) {
      setLocalError(isPin ? 'The two PINs do not match.' : 'The two passwords do not match.')
      return
    }
    if (isPin && !/^\d{4}$/.test(form.value)) {
      setLocalError('A PIN is exactly 4 numbers.')
      return
    }
    if (!isPin && form.value.length < 6) {
      setLocalError('The password needs at least 6 characters.')
      return
    }
    await onSubmit(form.value)
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 10001, background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <form onSubmit={submit} style={{ background: 'var(--color-surface)', borderRadius: 'var(--radius-frame)', padding: 24, width: '100%', maxWidth: 420, maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', boxShadow: '0 18px 48px var(--elev-overlay)', display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ background: 'var(--accent-wash)', color: 'var(--color-primary)', padding: 10, borderRadius: 'var(--radius-frame)', display: 'inline-flex' }}>
            <Key size={20} weight="duotone" />
          </div>
          <div style={{ minWidth: 0 }}>
            <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{isPin ? 'Choose a New Student PIN' : 'Choose a New Teacher Password'}</h3>
            <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{targetName}</div>
          </div>
          <button type="button" onClick={onClose} disabled={saving} style={{ marginLeft: 'auto', border: 'none', background: 'transparent', color: 'var(--color-text-muted)', cursor: saving ? 'default' : 'pointer', display: 'inline-flex' }}>
            <X size={18} />
          </button>
        </div>
        <label className="td-field">
          {isPin ? 'New PIN (4 numbers)' : 'New password'}
          <input
            {...ignoredSecretProps}
            value={form.value}
            onChange={(e) => updateValue('value', e.target.value)}
            inputMode={isPin ? 'numeric' : undefined}
            maxLength={isPin ? 4 : undefined}
            className="td-input"
            style={{ textAlign: isPin ? 'center' : 'left', letterSpacing: isPin ? 4 : 0, WebkitTextSecurity: 'disc' }}
          />
        </label>
        <label className="td-field">
          {isPin ? 'Type the PIN again' : 'Type the password again'}
          <input
            {...ignoredSecretProps}
            value={form.confirm}
            onChange={(e) => updateValue('confirm', e.target.value)}
            inputMode={isPin ? 'numeric' : undefined}
            maxLength={isPin ? 4 : undefined}
            className="td-input"
            style={{ textAlign: isPin ? 'center' : 'left', letterSpacing: isPin ? 4 : 0, WebkitTextSecurity: 'disc' }}
          />
        </label>
        {(localError || error) && <div style={{ color: 'var(--danger)', fontSize: '0.86rem' }}>{localError || error}</div>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" onClick={onClose} disabled={saving} className="td-refresh-btn" style={{ flex: '1 1 150px', minHeight: 44, justifyContent: 'center' }}>Cancel</button>
          <button type="submit" disabled={saving} className="td-cta-btn" style={{ flex: '1 1 150px', minHeight: 44, justifyContent: 'center', opacity: saving ? 0.72 : 1 }}>
            {saving ? 'Saving...' : isPin ? 'Save New PIN' : 'Save New Password'}
          </button>
        </div>
      </form>
    </div>
  )
}
