import { useState, useEffect, useMemo, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Bell, Warning, TrendDown,
  Sparkle, X, ArrowRight, ArrowClockwise,
  UploadSimple, Plus, CalendarDots, Moon, Radio, Student, Sun,
  SignOut, Key, Eye, EyeSlash, Copy, ShieldCheck, UserPlus, MagnifyingGlass,
  WifiHigh, QrCode, CheckCircle, WarningCircle, ClipboardText, ChalkboardTeacher, FileText,
  FileZip, DownloadSimple,
} from '@phosphor-icons/react'
import {
  getTeacherStudents, getTeacherHeatmap, downloadWeeklyReport, downloadReportCard,
  listMaterials, listTeacherQuizzes, teacherChat, getHealth,
  getTeacherSettings, updateTeacherSettings,
  changeTeacherPassword, logoutTeacher,
  listAdminTeachers, createAdminTeacher, updateAdminTeacher,
  resetAdminTeacherPassword, deactivateAdminTeacher,
  listAdminStudents, resetAdminStudentPin, createAdminStudent,
  exportStudentWithPin, importStudentArchive, deleteStudent,
  getNetworkStatus, refreshNetworkStatus, getNetworkQrData, getNetworkQrUrl,
} from '../api/client'
import { feature1 } from '../api/client'
import MasteryBadge from '../components/MasteryBadge'
import TopicHeatmap from '../components/TopicHeatmap'
import NetworkStatusPill from '../components/NetworkStatusPill'
import TeacherCalendarModal from '../components/TeacherCalendarModal'
import FormattedText from '../components/FormattedText'
import Spinner from '../components/Spinner'
import LanguageSelect from '../components/LanguageSelect'
import { useTheme } from '../context/ThemeContext'
import { useAuth } from '../context/AuthContext'
import { ProductTour, useProductTour } from '../components/ProductTour'
import MaterialUpload from './MaterialUpload'
import TeacherQuizBuilder from './TeacherQuizBuilder'
import DiagnosticsPanel from './DiagnosticsPanel'
import LiveClassTeacherPanel from './LiveClassTeacherPanel'
import TeacherHackathonTools from '../components/TeacherHackathonTools'
import TeacherCopilot from '../components/TeacherCopilot'

const GRADE_LEVELS = ['Pre-K', 'K', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th']

// ── Helpers ─────────────────────────────────────────────────────

function getISOWeekString() {
  const now = new Date()
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
  const dayNum = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7)
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`
}

function useSecondsAgo(dataUpdatedAt) {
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

function relativeTime(isoString) {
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

function renderMarkdown(text) {
  if (!text) return null
  return <FormattedText text={text} compact fontSize={13} headingSize={15} color="var(--color-text)" />
}

// ── Alert helpers ────────────────────────────────────────────────

const ALERT_META = {
  inactive_3_days: { label: 'Away for 3+ days', Icon: Bell,      color: 'var(--fail-mark)', bg: 'var(--fail-wash)' },
  stuck_on_topic:  { label: 'Needs help with a topic', Icon: Warning,   color: 'var(--warn-mark)', bg: 'var(--warn-wash)' },
  level_dropped:   { label: 'Progress dipped recently',    Icon: TrendDown, color: 'var(--fail-mark)', bg: 'var(--fail-wash)' },
}

function AlertBadge({ type }) {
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

function AlertDot({ alerts }) {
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

// ── Shared button styles (module scope — safe: instantiated before first render) ──

const refreshBtnStyle = {
  padding: '8px 12px', borderRadius: 'var(--radius-soft)',
  background: 'var(--color-surface-2)', border: '1px solid var(--color-border)',
  color: 'var(--color-text-muted)', fontSize: '0.82rem', cursor: 'pointer',
  display: 'inline-flex', alignItems: 'center', gap: 5,
}

const ctaBtnStyle = {
  padding: '8px 12px', borderRadius: 'var(--radius-soft)',
  background: 'var(--color-primary)', border: 'none',
  color: 'var(--text-inverse)', fontSize: '0.82rem', cursor: 'pointer',
  display: 'inline-flex', alignItems: 'center', gap: 5,
  textDecoration: 'none',
}

function SearchBox({ value, onChange, placeholder, style }) {
  return (
    <label style={{ position: 'relative', minWidth: 220, flex: '1 1 260px', maxWidth: 360, ...style }}>
      <MagnifyingGlass size={16} style={{ position: 'absolute', left: 12, top: 13, color: 'var(--color-text-muted)' }} />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        style={{
          minHeight: 44,
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-soft)',
          padding: '9px 11px 9px 40px',
          background: 'var(--color-surface-2)',
          color: 'var(--color-text)',
          width: '100%',
          boxSizing: 'border-box',
        }}
      />
    </label>
  )
}

const ignoredSecretProps = {
  type: 'text',
  autoComplete: 'off',
  spellCheck: false,
  'data-lpignore': 'true',
  'data-1p-ignore': 'true',
  'data-form-type': 'other',
}

function randomPassword() {
  return `teach-${Math.random().toString(36).slice(2, 8)}`
}

function randomPin() {
  return String(Math.floor(1000 + Math.random() * 9000))
}

function CopyButton({ value, label = 'Copy' }) {
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard?.writeText(value || '')}
      title={label}
      style={{ ...refreshBtnStyle, padding: '4px 8px', minHeight: 32 }}
    >
      <Copy size={13} />
      {label}
    </button>
  )
}

function SecretCell({ value }) {
  const [visible, setVisible] = useState(false)
  return (
    <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
      <code style={{ fontFamily: 'inherit', color: 'var(--color-text)' }}>{visible ? value || '—' : '••••'}</code>
      <button type="button" onClick={() => setVisible((v) => !v)} title={visible ? 'Hide' : 'Show'} style={{ ...refreshBtnStyle, padding: 4, minHeight: 32 }}>
        {visible ? <EyeSlash size={13} /> : <Eye size={13} />}
      </button>
      {value && <CopyButton value={value} label="Copy" />}
    </span>
  )
}

function ConnectStudentsView({ isMobile = false }) {
  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [qrVersion, setQrVersion] = useState(() => Date.now())
  const [qrSrc, setQrSrc] = useState('')

  async function load({ refresh = false, quiet = false } = {}) {
    if (!quiet) {
      setError('')
      refresh ? setRefreshing(true) : setLoading(true)
    }
    try {
      const data = refresh ? await refreshNetworkStatus() : await getNetworkStatus()
      setStatus(data)
      const nextQrVersion = Date.now()
      setQrVersion(nextQrVersion)
      try {
        const qr = await getNetworkQrData(nextQrVersion)
        setQrSrc(qr.data_url)
      } catch (_) {
        setQrSrc(getNetworkQrUrl(nextQrVersion))
      }
    } catch (err) {
      if (!quiet) setError(err.message || 'We could not load the connection details.')
    } finally {
      if (!quiet) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }

  useEffect(() => {
    let active = true
    const safeLoad = async (options) => {
      if (!active) return
      await load(options)
    }
    safeLoad()
    const id = setInterval(() => safeLoad({ quiet: true }), 5000)
    return () => {
      active = false
      clearInterval(id)
    }
  }, [])

  const fallbackUrl = status?.connect_url || status?.server_url || 'http://192.168.137.1:8000'
  const url = fallbackUrl.endsWith('/') ? fallbackUrl : `${fallbackUrl}/`
  const mdnsUrl = status?.mdns_url || `http://learnlocal.local:${status?.port || 8000}/`
  const connectionUrls = Array.from(new Set([url, mdnsUrl].filter(Boolean)))
  // HTTPS URL for microphone-dependent features (Live Class personal mode, teacher broadcast)
  const httpsUrl = url.replace(/^http:/, 'https:').replace(/:(\d+)\//, ':8443/')
  const portalActive = !!status?.captive_portal_active
  const connectedCount = Number(status?.network_client_count ?? status?.student_count ?? 0)
  const studentLabel = connectedCount === 1 ? 'student' : 'students'
  const qrSize = isMobile ? 'min(244px, 72vw)' : 'min(292px, 38vh)'

  async function copyUrl(value) {
    try {
      await navigator.clipboard?.writeText(value)
      setCopied(value)
      setTimeout(() => setCopied(''), 1800)
    } catch (_) {}
  }

  return (
    <main style={{ padding: isMobile ? '16px' : '24px 22px', background: 'transparent', color: 'var(--color-text)', minHeight: '100vh', overflowY: 'auto', display: 'grid', placeItems: isMobile ? 'start stretch' : 'center', boxSizing: 'border-box' }}>
      <section style={{ width: '100%', maxWidth: 1080, margin: '0 auto', display: 'grid', gap: 24, justifyItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'center', flexWrap: 'wrap' }}>
          <span style={{ width: 42, height: 42, borderRadius: 'var(--radius-frame)', background: 'var(--accent-soft)', color: 'var(--color-primary)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
            <WifiHigh size={23} weight="duotone" />
          </span>
          <h1 style={{ margin: 0, fontSize: '1.35rem', color: 'var(--color-text)' }}>Get Students Connected to LearnLocal</h1>
        </div>

        {error && (
          <div style={{ width: '100%', border: '1px solid var(--danger)', color: 'var(--danger)', borderRadius: 'var(--radius-frame)', padding: 12, background: 'var(--color-surface)' }}>
            {error}
          </div>
        )}

        <div style={{ width: '100%', display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'minmax(300px, 360px) minmax(360px, 1fr)', gap: isMobile ? 16 : 28, alignItems: 'center', justifyContent: 'center' }}>

          <div style={{ display: 'grid', gap: 14, justifyItems: 'center', alignContent: 'center', minWidth: 0 }}>
            <div style={{ border: '6px solid var(--accent)', borderRadius: 'var(--radius-frame)', padding: 0, background: 'var(--surface-raised)', width: qrSize, height: qrSize, display: 'grid', placeItems: 'center', boxSizing: 'border-box', overflow: 'hidden' }}>
              {loading ? <Spinner /> : <img src={qrSrc || getNetworkQrUrl(qrVersion)} alt="LearnLocal connection QR code" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }} />}
            </div>
            <div style={{ fontSize: '0.86rem', color: 'var(--color-text-muted)' }}>Point a phone or tablet camera at this code to join</div>

            <div style={{ width: '100%', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', background: 'var(--color-surface)', padding: 14, display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, color: portalActive ? 'var(--color-success)' : 'var(--warn-text)', fontWeight: 500, lineHeight: 1.35 }}>
                {portalActive ? <CheckCircle size={20} weight="fill" style={{ flexShrink: 0, marginTop: 1 }} /> : <WarningCircle size={20} weight="fill" style={{ flexShrink: 0, marginTop: 1 }} />}
                <span>
                  {portalActive
                    ? 'Auto-connect is on - LearnLocal opens by itself when students join the WiFi'
                    : 'Auto-connect needs admin rights - restart LearnLocal as administrator to switch it on'}
                </span>
              </div>
              <div style={{ paddingLeft: 30, color: 'var(--color-text-muted)', fontSize: '0.9rem', lineHeight: 1.4 }}>
                {connectedCount} {studentLabel} connected to the LearnLocal network
              </div>
            </div>

            <button type="button" onClick={() => load({ refresh: true })} disabled={refreshing} style={{ ...ctaBtnStyle, minHeight: 44, justifyContent: 'center', minWidth: 180, opacity: refreshing ? 0.72 : 1 }}>
              {refreshing ? <Spinner size={14} color="var(--text-inverse)" /> : <ArrowClockwise size={15} />}
              {refreshing ? 'Checking...' : 'Check connection again'}
            </button>
          </div>

          <div style={{ width: '100%', display: 'grid', gap: 14, alignContent: 'center', minWidth: 0 }}>
            <div style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 12, color: 'var(--color-text-muted)', fontSize: '0.82rem', fontWeight: 500 }}>
              <span style={{ height: 1, background: 'var(--color-border)' }} />
              <span>or type the address yourself</span>
              <span style={{ height: 1, background: 'var(--color-border)' }} />
            </div>

            <div style={{ width: '100%', display: 'grid', gap: 10 }}>
              {connectionUrls.map((value) => (
                <div key={value} style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'minmax(0, 1fr) auto', alignItems: 'center', gap: 8, width: '100%' }}>
                  <code style={{ fontSize: isMobile ? '1rem' : '1.22rem', fontWeight: 500, color: 'var(--color-text)', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', padding: '12px 12px', wordBreak: 'break-all' }}>
                    {value}
                  </code>
                  <button type="button" onClick={() => copyUrl(value)} style={{ ...refreshBtnStyle, minHeight: 44, justifyContent: 'center' }}>
                    <Copy size={15} />
                    {copied === value ? 'Copied' : 'Copy'}
                  </button>
                </div>
              ))}
            </div>

            <div style={{ color: 'var(--color-text-muted)', fontSize: '0.84rem', lineHeight: 1.5 }}>
              Start with the numeric address - it keeps students signed in reliably. The learnlocal.local address is a handy alternative, though it may not load on some iPhone, iPad, or hotspot networks.
            </div>

            <ol style={{ margin: 0, paddingLeft: 22, lineHeight: 1.65, color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>
              <li>Join the same WiFi network as your teacher (or the "LearnLocal" hotspot) on your device</li>
              <li>Scan the QR code above, or enter the address in your browser</li>
              <li>Sign in with your account, or create one if you are new</li>
              <li>Tap "Add to Home Screen" to save the LearnLocal app</li>
            </ol>
          </div>
        </div>
      </section>
    </main>
  )
}

function ChangePasswordModal({ onClose }) {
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
      await changeTeacherPassword(form)
      onClose()
    } catch (err) {
      setError(err.message || 'We could not update your password.')
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', padding: 18 }}>
      <form className="modal-panel" onSubmit={submit} style={{ width: '100%', maxWidth: 390, maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', padding: 18, display: 'grid', gap: 12 }}>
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
              style={{ minHeight: 44, border: '1px solid var(--color-border)', borderRadius: 'var(--radius-soft)', padding: '9px 11px', background: 'var(--color-surface-2)', color: 'var(--color-text)', WebkitTextSecurity: 'disc' }}
            />
          </label>
        ))}
        {error && <div style={{ color: 'var(--danger)', fontSize: '0.84rem' }}>{error}</div>}
        <button type="submit" disabled={saving} style={{ ...ctaBtnStyle, justifyContent: 'center', minHeight: 44 }}>
          {saving ? 'Saving...' : 'Save New Password'}
        </button>
      </form>
    </div>
  )
}

function ResetSecretModal({ kind, targetName, saving, error, onClose, onSubmit }) {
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
    <div className="modal-backdrop" style={{ position: 'fixed', inset: 0, zIndex: 10001, background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <form className="modal-panel" onSubmit={submit} style={{ background: 'var(--color-surface)', borderRadius: 'var(--radius-frame)', padding: 24, width: '100%', maxWidth: 420, maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', boxShadow: '0 18px 48px var(--elev-overlay)', display: 'grid', gap: 16 }}>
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
        <label style={{ display: 'grid', gap: 6, color: 'var(--color-text-muted)', fontSize: '0.84rem', fontWeight: 500 }}>
          {isPin ? 'New PIN (4 numbers)' : 'New password'}
          <input
            {...ignoredSecretProps}
            value={form.value}
            onChange={(e) => updateValue('value', e.target.value)}
            inputMode={isPin ? 'numeric' : undefined}
            maxLength={isPin ? 4 : undefined}
            style={{ minHeight: 44, border: '1px solid var(--color-border)', borderRadius: 'var(--radius-soft)', padding: '9px 11px', background: 'var(--color-surface-2)', color: 'var(--color-text)', width: '100%', boxSizing: 'border-box', textAlign: isPin ? 'center' : 'left', letterSpacing: isPin ? 4 : 0, WebkitTextSecurity: 'disc' }}
          />
        </label>
        <label style={{ display: 'grid', gap: 6, color: 'var(--color-text-muted)', fontSize: '0.84rem', fontWeight: 500 }}>
          {isPin ? 'Type the PIN again' : 'Type the password again'}
          <input
            {...ignoredSecretProps}
            value={form.confirm}
            onChange={(e) => updateValue('confirm', e.target.value)}
            inputMode={isPin ? 'numeric' : undefined}
            maxLength={isPin ? 4 : undefined}
            style={{ minHeight: 44, border: '1px solid var(--color-border)', borderRadius: 'var(--radius-soft)', padding: '9px 11px', background: 'var(--color-surface-2)', color: 'var(--color-text)', width: '100%', boxSizing: 'border-box', textAlign: isPin ? 'center' : 'left', letterSpacing: isPin ? 4 : 0, WebkitTextSecurity: 'disc' }}
          />
        </label>
        {(localError || error) && <div style={{ color: 'var(--danger)', fontSize: '0.86rem' }}>{localError || error}</div>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" onClick={onClose} disabled={saving} style={{ ...refreshBtnStyle, flex: '1 1 150px', minHeight: 44, justifyContent: 'center' }}>Cancel</button>
          <button type="submit" disabled={saving} style={{ ...ctaBtnStyle, flex: '1 1 150px', minHeight: 44, justifyContent: 'center', opacity: saving ? 0.72 : 1 }}>
            {saving ? 'Saving...' : isPin ? 'Save New PIN' : 'Save New Password'}
          </button>
        </div>
      </form>
    </div>
  )
}

function AdminManagement({ currentTeacher, allLanguages = [], isMobile = false }) {
  const [teachers, setTeachers] = useState([])
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({ display_name: '', username: '', password: randomPassword(), is_admin: false })
  const [teacherSearch, setTeacherSearch] = useState('')
  const [studentSearch, setStudentSearch] = useState('')
  const [studentForm, setStudentForm] = useState({ name: '', username: '', pin: randomPin(), grade_level: '7th', language: 'en' })
  const [studentError, setStudentError] = useState('')
  const [studentNotice, setStudentNotice] = useState('')
  const [exportOpen, setExportOpen] = useState(false)
  const [exportTarget, setExportTarget] = useState(null)
  const [exportPin, setExportPin] = useState('')
  const [exportError, setExportError] = useState('')
  const [exportBusy, setExportBusy] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importFile, setImportFile] = useState(null)
  const [importPin, setImportPin] = useState('')
  const [importError, setImportError] = useState('')
  const [importBusy, setImportBusy] = useState(false)
  const importFileInputRef = useRef(null)
  const [deletePromptOpen, setDeletePromptOpen] = useState(false)
  const [deletePromptTarget, setDeletePromptTarget] = useState(null)
  const [deletePromptBusy, setDeletePromptBusy] = useState(false)
  const [deletePromptError, setDeletePromptError] = useState('')
  const [resetModal, setResetModal] = useState(null)
  const [resetSaving, setResetSaving] = useState(false)
  const [resetError, setResetError] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [teacherRows, studentRows] = await Promise.all([listAdminTeachers(), listAdminStudents()])
      setTeachers(teacherRows)
      setStudents(studentRows)
    } catch (err) {
      setError(err.message || 'We could not load the user lists.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  async function addTeacher(e) {
    e.preventDefault()
    setError('')
    setNotice('')
    try {
      const created = await createAdminTeacher(form)
      setNotice(`Teacher account ready for ${created.display_name || created.username}. Password: ${form.password}`)
      setForm({ display_name: '', username: '', password: randomPassword(), is_admin: false })
      await load()
    } catch (err) {
      setError(err.message || 'We could not add that teacher.')
    }
  }

  function resetTeacher(teacher) {
    setNotice('')
    setError('')
    setResetError('')
    setResetModal({ kind: 'password', target: teacher })
  }

  async function toggleAdmin(teacher) {
    try {
      await updateAdminTeacher(teacher.id, { is_admin: !teacher.is_admin })
      await load()
    } catch (err) {
      setError(err.message || 'We could not change that role.')
    }
  }

  async function deactivateTeacherAccount(teacher) {
    try {
      await deactivateAdminTeacher(teacher.id)
      await load()
    } catch (err) {
      setError(err.message || 'We could not deactivate that account.')
    }
  }

  function resetPin(student) {
    setNotice('')
    setError('')
    setResetError('')
    setResetModal({ kind: 'pin', target: student })
  }

  async function submitResetSecret(value) {
    if (!resetModal) return
    setResetSaving(true)
    setResetError('')
    try {
      if (resetModal.kind === 'password') {
        await resetAdminTeacherPassword(resetModal.target.id, value)
        setNotice(`New password set for ${resetModal.target.display_name || resetModal.target.username}.`)
      } else {
        await resetAdminStudentPin(resetModal.target.id, value)
        setNotice(`New PIN set for ${resetModal.target.name || resetModal.target.username}.`)
      }
      setResetModal(null)
      await load()
    } catch (err) {
      setResetError(err.message || (resetModal.kind === 'password' ? 'We could not set a new password.' : 'We could not set a new PIN.'))
    } finally {
      setResetSaving(false)
    }
  }

  function openExport(student) {
    setExportTarget(student)
    setExportPin('')
    setExportError('')
    setExportOpen(true)
  }

  async function submitExport() {
    if (!exportTarget || !exportPin) return
    setExportBusy(true)
    setExportError('')
    try {
      await exportStudentWithPin(exportTarget.id, exportPin)
      setExportOpen(false)
      setExportTarget(null)
      setExportPin('')
      setDeletePromptTarget(exportTarget)
      setDeletePromptError('')
      setDeletePromptOpen(true)
    } catch (err) {
      setExportError(err.message || 'We could not prepare that download.')
    } finally {
      setExportBusy(false)
    }
  }

  async function confirmDeleteAfterExport() {
    if (!deletePromptTarget) return
    setDeletePromptBusy(true)
    setDeletePromptError('')
    try {
      await deleteStudent(deletePromptTarget.id)
      setDeletePromptOpen(false)
      setDeletePromptTarget(null)
      setNotice(`Removed ${deletePromptTarget.name || deletePromptTarget.username} after the download finished.`)
      await load()
    } catch (err) {
      setDeletePromptError(err.message || 'We could not remove that record.')
    } finally {
      setDeletePromptBusy(false)
    }
  }

  function openImportPicker() {
    importFileInputRef.current?.click()
  }

  function handleImportFileSelect(file) {
    if (!file) return
    setImportFile(file)
    setImportPin('')
    setImportError('')
    setImportOpen(true)
  }

  async function submitImport() {
    if (!importFile || !importPin) return
    setImportBusy(true)
    setImportError('')
    try {
      await importStudentArchive({ file: importFile, pin: importPin })
      setStudentNotice(`Student profile restored from ${importFile.name}.`)
      setImportOpen(false)
      setImportFile(null)
      setImportPin('')
      await load()
    } catch (err) {
      setImportError(err.message || 'We could not restore that profile.')
    } finally {
      setImportBusy(false)
    }
  }

  async function addStudent(e) {
    e.preventDefault()
    setStudentError('')
    setStudentNotice('')
    try {
      const created = await createAdminStudent(studentForm)
      setStudentNotice(`Student account ready for ${created.name} (${created.username}). PIN: ${studentForm.pin}`)
      setStudentForm({ name: '', username: '', pin: randomPin(), grade_level: '7th', language: 'en' })
      await load()
    } catch (err) {
      setStudentError(err.message || 'We could not add that student.')
    }
  }

  const teacherRows = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase()
    if (!q) return teachers
    return teachers.filter((teacher) => [
      teacher.display_name,
      teacher.username,
      teacher.is_admin ? 'admin' : 'teacher',
      teacher.is_active ? 'active' : 'inactive',
    ].some((value) => String(value || '').toLowerCase().includes(q)))
  }, [teachers, teacherSearch])

  const studentRows = useMemo(() => {
    const q = studentSearch.trim().toLowerCase()
    if (!q) return students
    return students.filter((student) => [
      student.name,
      student.username,
      student.pin_visible,
      student.grade_level,
      student.language,
    ].some((value) => String(value || '').toLowerCase().includes(q)))
  }, [students, studentSearch])

  const inputBase = {
    minHeight: 44,
    border: '1px solid var(--color-border)',
    borderRadius: 'var(--radius-soft)',
    padding: '9px 11px',
    background: 'var(--color-surface-2)',
    color: 'var(--color-text)',
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
  }
  const fieldStyle = { display: 'grid', gap: 6, color: 'var(--color-text-muted)', fontSize: '0.82rem', fontWeight: 500 }
  const tableWrap = { overflowX: 'auto', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', background: 'var(--color-surface)' }
  const th = { padding: '12px 16px', textAlign: 'left', color: 'var(--color-text-muted)', fontSize: '0.78rem', borderBottom: '1px solid var(--color-border)', whiteSpace: 'nowrap', fontWeight: 500 }
  const td = { padding: '12px 16px', borderBottom: '1px solid var(--color-border)', whiteSpace: 'nowrap', fontSize: '0.86rem', verticalAlign: 'middle' }
  const actionCell = { ...td, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', minWidth: 520 }
  const compactBtn = { ...refreshBtnStyle, minHeight: 32, padding: '7px 12px', borderRadius: 'var(--radius-soft)' }
  const sectionHeaderStyle = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }

  return (
    <main style={{ maxWidth: 1180, margin: '0 auto', padding: '24px 16px', display: 'grid', gap: 22 }}>
      <input
        ref={importFileInputRef}
        type="file"
        accept=".zip"
        onChange={(e) => handleImportFileSelect(e.target.files?.[0] || null)}
        style={{ display: 'none' }}
      />
      {resetModal && (
        <ResetSecretModal
          kind={resetModal.kind}
          targetName={resetModal.kind === 'password'
            ? (resetModal.target.display_name || resetModal.target.username || 'Teacher')
            : (resetModal.target.name || resetModal.target.username || 'Student')}
          saving={resetSaving}
          error={resetError}
          onClose={() => {
            if (resetSaving) return
            setResetModal(null)
            setResetError('')
          }}
          onSubmit={submitResetSecret}
        />
      )}
      <section style={{ display: 'grid', gap: 10 }}>
        <h1 style={{ margin: 0, fontSize: '1.3rem', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={24} weight="duotone" />
          Manage Teachers and Students
        </h1>
        {notice && (
          <div style={{ border: '1px solid var(--color-success)', borderRadius: 'var(--radius-frame)', padding: 10, color: 'var(--color-success)', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>{notice}</span>
            <CopyButton value={notice.split(': ').pop()} label="Copy these details" />
          </div>
        )}
        {error && <div style={{ color: 'var(--danger)' }}>{error}</div>}
      </section>

      <h2 style={{ margin: 0, fontSize: '1.1rem', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        <UserPlus size={20} weight="duotone" />
        Add a Teacher Account
      </h2>

      <form
        onSubmit={addTeacher}
        style={{
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-frame)',
          background: 'var(--color-surface)',
          padding: 16,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'end',
        }}
      >
        <label style={{ ...fieldStyle, flex: '1 1 220px', minWidth: 0 }}>
          Name shown in the app
          <input value={form.display_name} onChange={(e) => setForm((f) => ({ ...f, display_name: e.target.value }))} style={inputBase} />
        </label>
        <label style={{ ...fieldStyle, flex: '1 1 220px', minWidth: 0 }}>
          Username
          <input value={form.username} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} style={inputBase} />
        </label>
        <label style={{ ...fieldStyle, flex: '1.2 1 320px', minWidth: 0 }}>
          Password
          <span style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 8, minWidth: 0 }}>
            <input value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} style={inputBase} />
            <button type="button" onClick={() => setForm((f) => ({ ...f, password: randomPassword() }))} style={compactBtn}>Auto-generate</button>
          </span>
        </label>
        <div style={{ ...fieldStyle, flex: '0 1 260px', minWidth: 220 }}>
          Role
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-soft)', overflow: 'hidden', minHeight: 44 }}>
            {[
              [false, 'Teacher'],
              [true, 'Admin'],
            ].map(([value, label]) => (
              <button
                key={label}
                type="button"
                onClick={() => setForm((f) => ({ ...f, is_admin: value }))}
                style={{
                  border: 'none',
                  borderRight: value ? 'none' : '1px solid var(--color-border)',
                  background: form.is_admin === value ? 'var(--color-primary)' : 'var(--color-surface-2)',
                  color: form.is_admin === value ? 'var(--text-inverse)' : 'var(--color-text-muted)',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <button type="submit" style={{ ...ctaBtnStyle, minHeight: 44, justifyContent: 'center', fontWeight: 500, flex: '0 0 190px' }}>
          <UserPlus size={15} />
          Create Account
        </button>
      </form>

      {/* ── Add Student ─────────────────────────────────────────── */}
      <section style={{ display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <UserPlus size={20} weight="duotone" />
            Add a Student Account
          </h2>
          <button type="button" onClick={openImportPicker} style={{ ...ctaBtnStyle, minHeight: 32, display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 500 }}>
            <FileZip size={16} weight="duotone" />
            Restore Student Data
          </button>
        </div>
        {studentNotice && (
          <div style={{ border: '1px solid var(--color-success)', borderRadius: 'var(--radius-frame)', padding: 10, color: 'var(--color-success)', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>{studentNotice}</span>
            <CopyButton value={studentNotice.split(': ').pop()} label="Copy these details" />
          </div>
        )}
        {studentError && <div style={{ color: 'var(--danger)', fontSize: '0.86rem' }}>{studentError}</div>}
      </section>

      <form
        onSubmit={addStudent}
        style={{
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-frame)',
          background: 'var(--color-surface)',
          padding: 16,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'end',
        }}
      >
        <label style={{ ...fieldStyle, flex: '1 1 220px', minWidth: 0 }}>
          Student's full name
          <input
            value={studentForm.name}
            onChange={(e) => setStudentForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="Type the student's name"
            style={inputBase}
          />
        </label>
        <label style={{ ...fieldStyle, flex: '1 1 200px', minWidth: 0 }}>
          Username
          <input
            value={studentForm.username}
            onChange={(e) => setStudentForm((f) => ({ ...f, username: e.target.value }))}
            placeholder="student123"
            style={inputBase}
          />
        </label>
        <label style={{ ...fieldStyle, flex: '1 1 220px', minWidth: 0 }}>
          Sign-in PIN (4 numbers)
          <span style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 8 }}>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={studentForm.pin}
              onChange={(e) => setStudentForm((f) => ({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
              style={inputBase}
            />
            <button type="button" onClick={() => setStudentForm((f) => ({ ...f, pin: randomPin() }))} style={compactBtn}>Auto-generate</button>
          </span>
        </label>
        <label style={{ ...fieldStyle, flex: '0 1 160px', minWidth: 0 }}>
          Grade
          <select
            value={studentForm.grade_level}
            onChange={(e) => setStudentForm((f) => ({ ...f, grade_level: e.target.value }))}
            style={inputBase}
          >
            {GRADE_LEVELS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
        <label style={{ ...fieldStyle, flex: '0 1 200px', minWidth: 0 }}>
          Language
          <LanguageSelect
            languages={allLanguages.length > 0 ? allLanguages : [{ code: 'en', name: 'English', flag: 'GB', group: 'top' }]}
            value={studentForm.language}
            onChange={(e) => setStudentForm((f) => ({ ...f, language: e.target.value }))}
            format="code"
            style={inputBase}
          />
        </label>
        <button type="submit" style={{ ...ctaBtnStyle, minHeight: 44, justifyContent: 'center', fontWeight: 500, flex: '0 0 190px' }}>
          <UserPlus size={15} />
          Create Account
        </button>
      </form>

      {loading ? <Spinner /> : (
        <>
          <section style={{ display: 'grid', gap: 10 }}>
            <div style={sectionHeaderStyle}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Teachers</h2>
                <div style={{ color: 'var(--color-text-muted)', fontSize: '0.82rem', marginTop: 3 }}>
                  {teacherRows.length} of {teachers.length} shown
                </div>
              </div>
              <SearchBox value={teacherSearch} onChange={setTeacherSearch} placeholder="Find a teacher by name..." />
            </div>
            <div style={tableWrap}>
              {isMobile ? (
                <div style={{ display: 'grid', gap: 10, padding: 10 }}>
                  {teacherRows.length === 0 ? (
                    <div style={{ padding: 18, color: 'var(--color-text-muted)', textAlign: 'center' }}>No teacher matches that search.</div>
                  ) : teacherRows.map((teacher) => (
                    <article key={teacher.id} style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', background: 'var(--color-surface-2)', padding: 12, display: 'grid', gap: 10, opacity: teacher.is_active ? 1 : 0.55 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 500, wordBreak: 'break-word' }}>{teacher.display_name || teacher.username}</div>
                          <div style={{ color: 'var(--color-text-muted)', fontSize: '0.82rem', marginTop: 2 }}>{teacher.username}</div>
                        </div>
                        <span style={{ fontSize: 'var(--type-label-sm)', fontWeight: 500, color: 'var(--color-primary)', background: 'var(--accent-soft)', borderRadius: 'var(--radius-full)', padding: '4px 8px', flexShrink: 0 }}>{teacher.is_admin ? 'Admin' : 'Teacher'}</span>
                      </div>
                      <div style={{ display: 'grid', gap: 8, fontSize: '0.86rem' }}>
                        <div><span style={{ color: 'var(--color-text-muted)' }}>Starting password: </span><SecretCell value={teacher.initial_password} /></div>
                        <div><span style={{ color: 'var(--color-text-muted)' }}>Last signed in: </span>{relativeTime(teacher.last_login)}</div>
                      </div>
                      <div style={{ display: 'grid', gap: 8 }}>
                        <button type="button" onClick={() => resetTeacher(teacher)} style={{ ...compactBtn, justifyContent: 'center' }}>Set New Password</button>
                        <button type="button" onClick={() => toggleAdmin(teacher)} style={{ ...compactBtn, justifyContent: 'center' }}>{teacher.is_admin ? 'Remove Admin Access' : 'Give Admin Access'}</button>
                        <button
                          type="button"
                          disabled={teacher.id === currentTeacher?.teacher_id || !teacher.is_active}
                          onClick={() => deactivateTeacherAccount(teacher)}
                          style={{ ...compactBtn, justifyContent: 'center', opacity: teacher.id === currentTeacher?.teacher_id || !teacher.is_active ? 0.45 : 1 }}
                        >
                          Deactivate
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 820 }}>
              <thead>
                <tr>{['Name', 'Username', 'Starting Password', 'Role', 'Last Signed In', 'Actions'].map((h) => <th key={h} style={th}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {teacherRows.length === 0 ? (
                  <tr><td colSpan={6} style={{ ...td, color: 'var(--color-text-muted)', textAlign: 'center' }}>No teacher matches that search.</td></tr>
                ) : teacherRows.map((teacher) => (
                  <tr key={teacher.id} style={{ opacity: teacher.is_active ? 1 : 0.55 }}>
                    <td style={td}>{teacher.display_name || '—'}</td>
                    <td style={td}>{teacher.username}</td>
                    <td style={td}><SecretCell value={teacher.initial_password} /></td>
                    <td style={td}>{teacher.is_admin ? 'Admin' : 'Teacher'}</td>
                    <td style={td}>{relativeTime(teacher.last_login)}</td>
                    <td style={actionCell}>
                      <button type="button" onClick={() => resetTeacher(teacher)} style={compactBtn}>Set New Password</button>
                      <button type="button" onClick={() => toggleAdmin(teacher)} style={{ ...compactBtn, minWidth: 128, justifyContent: 'center' }}>{teacher.is_admin ? 'Remove Admin Access' : 'Give Admin Access'}</button>
                      <button
                        type="button"
                        disabled={teacher.id === currentTeacher?.teacher_id || !teacher.is_active}
                        onClick={() => deactivateTeacherAccount(teacher)}
                        style={{ ...compactBtn, opacity: teacher.id === currentTeacher?.teacher_id || !teacher.is_active ? 0.45 : 1 }}
                      >
                        Deactivate
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
              )}
            </div>
          </section>

          <section style={{ display: 'grid', gap: 10 }}>
            <div style={sectionHeaderStyle}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Students (Admin View)</h2>
                <div style={{ color: 'var(--color-text-muted)', fontSize: '0.82rem', marginTop: 3 }}>
                  {studentRows.length} of {students.length} shown
                </div>
              </div>
              <SearchBox value={studentSearch} onChange={setStudentSearch} placeholder="Find a student by name..." />
            </div>
            <div style={tableWrap}>
              {isMobile ? (
                <div style={{ display: 'grid', gap: 10, padding: 10 }}>
                  {studentRows.length === 0 ? (
                    <div style={{ padding: 18, color: 'var(--color-text-muted)', textAlign: 'center' }}>No student matches that search.</div>
                  ) : studentRows.map((student) => (
                    <article key={student.id} style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', background: 'var(--color-surface-2)', padding: 12, display: 'grid', gap: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 500, wordBreak: 'break-word' }}>{student.name}</div>
                          <div style={{ color: 'var(--color-text-muted)', fontSize: '0.82rem', marginTop: 2 }}>{student.username || 'No username set'}</div>
                        </div>
                        <span style={{ fontSize: 'var(--type-label-sm)', fontWeight: 500, color: 'var(--color-primary)', background: 'var(--accent-soft)', borderRadius: 'var(--radius-full)', padding: '4px 8px', flexShrink: 0 }}>{student.grade_level}</span>
                      </div>
                      <div style={{ display: 'grid', gap: 8, fontSize: '0.86rem' }}>
                        <div><span style={{ color: 'var(--color-text-muted)' }}>PIN: </span><SecretCell value={student.pin_visible} /></div>
                        <div><span style={{ color: 'var(--color-text-muted)' }}>Language: </span>{student.language}</div>
                        <div><span style={{ color: 'var(--color-text-muted)' }}>Last in class: </span>{relativeTime(student.last_active)}</div>
                      </div>
                      <div style={{ display: 'grid', gap: 8 }}>
                        <button type="button" onClick={() => resetPin(student)} style={{ ...compactBtn, justifyContent: 'center' }}>Set New PIN</button>
                        <button type="button" onClick={() => openExport(student)} style={{ ...compactBtn, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                          <DownloadSimple size={14} weight="bold" />
                          Download Student Data
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 820 }}>
                <thead>
                  <tr>{['Name', 'Username', 'PIN', 'Grade', 'Language', 'Last in Class', 'Actions'].map((h) => <th key={h} style={th}>{h}</th>)}</tr>
                </thead>
                <tbody>
                  {studentRows.length === 0 ? (
                    <tr><td colSpan={7} style={{ ...td, color: 'var(--color-text-muted)', textAlign: 'center' }}>No student matches that search.</td></tr>
                  ) : studentRows.map((student) => (
                    <tr key={student.id}>
                      <td style={td}>{student.name}</td>
                      <td style={td}>{student.username || '—'}</td>
                      <td style={td}><SecretCell value={student.pin_visible} /></td>
                      <td style={td}>{student.grade_level}</td>
                      <td style={td}>{student.language}</td>
                      <td style={td}>{relativeTime(student.last_active)}</td>
                      <td style={td}>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button type="button" onClick={() => resetPin(student)} style={compactBtn}>Set New PIN</button>
                          <button type="button" onClick={() => openExport(student)} style={{ ...compactBtn, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <DownloadSimple size={14} weight="bold" />
                            Download Student Data
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              )}
            </div>
          </section>

          {exportOpen && (
            <div className="modal-backdrop" style={{ position: 'fixed', inset: 0, background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', zIndex: 9999, padding: 16 }}>
              <div className="modal-panel" style={{ background: 'var(--color-surface)', borderRadius: 'var(--radius-frame)', padding: 24, width: '100%', maxWidth: 420, maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', boxShadow: '0 18px 48px var(--elev-overlay)', display: 'grid', gap: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ background: 'var(--accent-wash)', color: 'var(--color-primary)', padding: 10, borderRadius: 'var(--radius-frame)', display: 'inline-flex' }}>
                    <DownloadSimple size={20} weight="duotone" />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Download Student Data</h3>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>{exportTarget?.name || exportTarget?.username || 'Selected student'}</div>
                  </div>
                </div>
                <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>Enter this student's PIN to download their encrypted ZIP file.</p>
                <input
                  value={exportPin}
                  onChange={(e) => setExportPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  maxLength={4}
                  inputMode="numeric"
                  placeholder="0000"
                  style={{ ...inputBase, textAlign: 'center', letterSpacing: 4, fontSize: '1rem', fontWeight: 500 }}
                />
                {exportError && <div style={{ background: 'var(--warn-wash)', color: 'var(--warn-text)', borderRadius: 'var(--radius-frame)', padding: 10, fontSize: '0.85rem' }}>{exportError}</div>}
                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" onClick={() => { setExportOpen(false); setExportTarget(null); setExportPin(''); setExportError('') }} style={{ ...refreshBtnStyle, flex: 1, minHeight: 44 }}>Cancel</button>
                  <button type="button" onClick={submitExport} disabled={exportBusy || !exportPin} style={{ ...ctaBtnStyle, flex: 1, minHeight: 44, justifyContent: 'center', opacity: exportBusy || !exportPin ? 0.7 : 1 }}>
                    {exportBusy ? 'Preparing...' : 'Download ZIP'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {importOpen && (
            <div className="modal-backdrop" style={{ position: 'fixed', inset: 0, background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', zIndex: 9999, padding: 16 }}>
              <div className="modal-panel" style={{ background: 'var(--color-surface)', borderRadius: 'var(--radius-frame)', padding: 24, width: '100%', maxWidth: 420, maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', boxShadow: '0 18px 48px var(--elev-overlay)', display: 'grid', gap: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ background: 'var(--accent-wash)', color: 'var(--color-primary)', padding: 10, borderRadius: 'var(--radius-frame)', display: 'inline-flex' }}>
                    <FileZip size={20} weight="duotone" />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Restore Student Data</h3>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>{importFile?.name || 'ZIP file chosen'}</div>
                  </div>
                </div>
                <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>Enter the PIN this student used in the file you are restoring.</p>
                <input
                  value={importPin}
                  onChange={(e) => setImportPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  maxLength={4}
                  inputMode="numeric"
                  placeholder="0000"
                  style={{ ...inputBase, textAlign: 'center', letterSpacing: 4, fontSize: '1rem', fontWeight: 500 }}
                />
                {importError && <div style={{ background: 'var(--warn-wash)', color: 'var(--warn-text)', borderRadius: 'var(--radius-frame)', padding: 10, fontSize: '0.85rem' }}>{importError}</div>}
                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" onClick={() => { setImportOpen(false); setImportFile(null); setImportPin(''); setImportError('') }} style={{ ...refreshBtnStyle, flex: 1, minHeight: 44 }}>Cancel</button>
                  <button type="button" onClick={submitImport} disabled={importBusy || !importPin} style={{ ...ctaBtnStyle, flex: 1, minHeight: 44, justifyContent: 'center', opacity: importBusy || !importPin ? 0.7 : 1 }}>
                    {importBusy ? 'Restoring...' : 'Restore ZIP'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {deletePromptOpen && (
            <div className="modal-backdrop" style={{ position: 'fixed', inset: 0, background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', zIndex: 10000, padding: 16 }}>
              <div className="modal-panel" style={{ background: 'var(--color-surface)', borderRadius: 'var(--radius-frame)', padding: 24, width: '100%', maxWidth: 420, maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', boxShadow: '0 18px 48px var(--elev-overlay)', display: 'grid', gap: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ background: 'var(--fail-wash)', color: 'var(--fail-text)', padding: 10, borderRadius: 'var(--radius-frame)', display: 'inline-flex' }}>
                    <WarningCircle size={20} weight="duotone" />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Remove this student record?</h3>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>{deletePromptTarget?.name || deletePromptTarget?.username || 'Selected student'}</div>
                  </div>
                </div>
                <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>The ZIP file is downloaded. Would you like to remove this student's record from LearnLocal now?</p>
                {deletePromptError && <div style={{ background: 'var(--warn-wash)', color: 'var(--warn-text)', borderRadius: 'var(--radius-frame)', padding: 10, fontSize: '0.85rem' }}>{deletePromptError}</div>}
                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" onClick={() => { setDeletePromptOpen(false); setDeletePromptTarget(null); setDeletePromptError('') }} style={{ ...refreshBtnStyle, flex: 1, minHeight: 44 }} disabled={deletePromptBusy}>Keep the Record</button>
                  <button type="button" onClick={confirmDeleteAfterExport} disabled={deletePromptBusy} style={{ ...ctaBtnStyle, flex: 1, minHeight: 44, justifyContent: 'center', background: 'var(--color-primary)', opacity: deletePromptBusy ? 0.7 : 1 }}>
                    {deletePromptBusy ? 'Removing...' : 'Delete It'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </main>
  )
}

// ── Main component ───────────────────────────────────────────────

const TEACHER_TOUR_STEPS = [
  {
    target: null,
    title: 'Welcome to LearnLocal',
    content: 'This is your classroom home. This tour takes about 30 seconds and shows the things you will use every day. Press Esc at any time to leave the tour.',
    placement: 'center',
  },
  {
    target: '[data-tour="teacher-glance"]',
    title: 'Class at a Glance',
    content: 'How many students are in your class, how many could use a check-in, and how many topics you have covered so far.',
    placement: 'bottom',
  },
  {
    target: '[data-tour="teacher-topics"]',
    title: 'How Each Topic Is Landing',
    content: 'Each square is one student and one topic. Greener means the idea has landed well. Paler squares show where a little more practice will help.',
    placement: 'top',
  },
  {
    target: '[data-tour="teacher-nav-materials"]',
    title: 'Teaching Materials',
    content: 'Add PDFs, pictures and notes here. Your class can open them straight away, and the tutor can draw on them during lessons.',
    placement: 'right',
  },
  {
    target: '[data-tour="teacher-nav-quiz"]',
    title: 'Build a Quiz',
    content: 'Make short quizzes for your class and share them with everyone, or just with a few students.',
    placement: 'right',
  },
  {
    target: '[data-tour="teacher-nav-access"]',
    title: 'Student Access',
    content: 'Your QR code and class link live here. Students scan the code or open the link, type their PIN, and they are in.',
    placement: 'right',
  },
  {
    target: '[data-tour="teacher-nav-people"]',
    title: 'People',
    content: 'Add teachers and students here, and help anyone who has forgotten their PIN.',
    placement: 'right',
  },
  {
    target: null,
    title: 'You are all set',
    content: 'That is the whole tour. You can replay it any time with the Replay tour button at the top of this page.',
    placement: 'center',
  },
]

export default function TeacherDashboard({ initialView = 'overview' }) {
  const navigate = useNavigate()
  const { theme, toggleTheme } = useTheme()
  const { teacher, clearTeacher } = useAuth()
  const tour = useProductTour(TEACHER_TOUR_STEPS, {
    storageKey: 'learnlocal_tour_seen_teacher',
    autoStart: true,
    autoStartDelay: 1100,
  })
  const [view, setView] = useState(initialView)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [materialSearch, setMaterialSearch] = useState('')
  const [quizSearch, setQuizSearch] = useState('')
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth)
  const [menuOpen, setMenuOpen] = useState(false)
  const isMobile = viewportWidth < 980
  const sidebarWidth = viewportWidth < 1180 ? 260 : 296

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    setView(initialView)
  }, [initialView])

  // ── Queries ──
  const { data: students, isLoading, error, dataUpdatedAt } = useQuery({
    queryKey: ['teacher-students'],
    queryFn: getTeacherStudents,
    refetchInterval: 10000,
    staleTime: 5000,
  })
  const { data: heatmapData } = useQuery({
    queryKey: ['teacher-heatmap'],
    queryFn: getTeacherHeatmap,
    refetchInterval: 10000,
    staleTime: 5000,
  })
  const { data: materials, refetch: refetchMaterials } = useQuery({
    queryKey: ['teacher-materials'],
    queryFn: listMaterials,
    refetchInterval: 30000,
    staleTime: 10000,
  })
  const { data: quizzes, refetch: refetchQuizzes } = useQuery({
    queryKey: ['teacher-quizzes'],
    queryFn: listTeacherQuizzes,
    refetchInterval: 30000,
    staleTime: 10000,
  })

  const secsAgo = useSecondsAgo(dataUpdatedAt)
  const allStudents = students || []
  const alertedStudents = allStudents.filter(s => s.alerts?.length > 0)
  const filteredMaterials = useMemo(() => {
    const q = materialSearch.trim().toLowerCase()
    const rows = materials || []
    if (!q) return rows
    return rows.filter((material) => [
      material.title,
      material.subject,
      material.uploaded_by_username,
      material.uploaded_by_display_name,
      material.uploaded_by,
    ].some((value) => String(value || '').toLowerCase().includes(q)))
  }, [materials, materialSearch])
  const filteredQuizzes = useMemo(() => {
    const q = quizSearch.trim().toLowerCase()
    const rows = quizzes || []
    if (!q) return rows
    return rows.filter((quiz) => [
      quiz.title,
      quiz.subject,
      quiz.created_by_username,
      quiz.created_by_display_name,
      quiz.created_by,
    ].some((value) => String(value || '').toLowerCase().includes(q)))
  }, [quizzes, quizSearch])

  // ── Report state ──
  const [selectedWeek, setSelectedWeek] = useState(getISOWeekString)
  const [reportLoading, setReportLoading] = useState(false)
  const [reportToast, setReportToast] = useState(null) // { type: 'ok'|'error', message: string }
  const [cardsLoading, setCardsLoading] = useState(false)

  // ── Calendar modal ──
  const [calendarOpen, setCalendarOpen] = useState(false)

  // ── Report language setting; shares the platform language catalog for future System Language expansion ──
  const { data: teacherSettings } = useQuery({ queryKey: ['teacher-settings'], queryFn: getTeacherSettings, staleTime: 60000 })
  const [masterLang, setMasterLang] = useState('en')
  const [masterLangName, setMasterLangName] = useState('English')
  const [langSaved, setLangSaved] = useState(false)
  const canUpdateSettings = !!teacher?.is_admin && teacherSettings?.can_update !== false
  useEffect(() => {
    if (teacherSettings) {
      setMasterLang(teacherSettings.master_language || 'en')
      setMasterLangName(teacherSettings.master_language_name || 'English')
    }
  }, [teacherSettings])

  // Fetch full language list from Feature 1 (same source used by students)
  const { data: allLanguages = [] } = useQuery({
    queryKey: ['feature1-languages'],
    queryFn: feature1.getLanguages,
    staleTime: Infinity,
  })

  async function handleLangChange(code) {
    if (!canUpdateSettings) return
    const lang = allLanguages.find(l => l.code === code)
    if (!lang) return
    setMasterLang(code)
    setMasterLangName(lang.name)
    try {
      await updateTeacherSettings({ master_language: code, master_language_name: lang.name })
      setLangSaved(true)
      setTimeout(() => setLangSaved(false), 2000)
    } catch { /* silent */ }
  }

  // ── AI Chat state ──
  const [chatOpen, setChatOpen] = useState(false)
  const [chatMessages, setChatMessages] = useState([
    {
      role: 'assistant',
      content: "Hello, I am your LearnLocal Assistant. Ask me about your class, your students, or any feature in the app - I am happy to help.",
    },
  ])
  const [chatInput, setChatInput] = useState('')
  const [chatStreaming, setChatStreaming] = useState(false)
  const [modelPref, setModelPref] = useState('fast')
  const [e4bAvailable, setE4bAvailable] = useState(false)
  const chatEndRef = useRef(null)
  const chatPanelRef = useRef(null)
  const chatBtnRef = useRef(null)

  // Inject animation keyframes once
  useEffect(() => {
    if (!document.getElementById('ol-chat-style')) {
      const s = document.createElement('style')
      s.id = 'ol-chat-style'
      s.textContent = `
        @keyframes olSlideUp { from { opacity:0; transform:translateY(10px) } to { opacity:1; transform:translateY(0) } }
      `
      document.head.appendChild(s)
    }
  }, [])

  // Check e4b availability on mount
  useEffect(() => {
    getHealth().then(h => setE4bAvailable(!!h.e4b_available)).catch(() => {})
  }, [])

  // Auto-scroll chat on new messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  // Close chat panel on outside click
  useEffect(() => {
    if (!chatOpen) return
    const handler = (e) => {
      if (!chatPanelRef.current?.contains(e.target) && !chatBtnRef.current?.contains(e.target)) {
        setChatOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [chatOpen])

  // ── Handlers ──

  async function handleDownloadReport() {    setReportLoading(true)
    setReportToast(null)
    try {
      await downloadWeeklyReport(selectedWeek || undefined)
      setReportToast({ type: 'ok', message: 'Your report is ready in Downloads' })
      setTimeout(() => setReportToast(null), 3000)
    } catch (err) {
      setReportToast({ type: 'error', message: err.message || 'We could not create that report.' })
    } finally {
      setReportLoading(false)
    }
  }

  async function handleDownloadAllCards() {
    if (cardsLoading || allStudents.length === 0) return
    setCardsLoading(true)
    setReportToast(null)
    let done = 0
    try {
      for (const s of allStudents) {
        try {
          await downloadReportCard(s.id)
          done += 1
        } catch (_) {}
        await new Promise(r => setTimeout(r, 300))
      }
      setReportToast({ type: 'ok', message: `Saved ${done} of ${allStudents.length} report cards` })
      setTimeout(() => setReportToast(null), 4000)
    } finally {
      setCardsLoading(false)
    }
  }

  async function handleSignOut() {
    try { await logoutTeacher() } catch (_) {}
    clearTeacher()
    navigate('/login', { replace: true })
  }

  async function sendChatMessage() {
    if (!chatInput.trim() || chatStreaming) return
    const userMsg = chatInput.trim()
    const historySnapshot = [...chatMessages]
    setChatInput('')
    setChatMessages(prev => [
      ...prev,
      { role: 'user', content: userMsg },
      { role: 'assistant', content: '', streaming: true },
    ])
    setChatStreaming(true)

    try {
      await teacherChat(
        { message: userMsg, history: historySnapshot.slice(-10), model_preference: modelPref },
        (event) => {
          if (event.type === 'token') {
            setChatMessages(prev => {
              const updated = [...prev]
              const last = updated[updated.length - 1]
              updated[updated.length - 1] = { ...last, content: last.content + event.content }
              return updated
            })
          } else if (event.type === 'model_switch') {
            setChatMessages(prev => {
              const updated = [...prev]
              const last = updated[updated.length - 1]
              updated[updated.length - 1] = { ...last, content: '' }
              return updated
            })
          }
        },
        () => {
          setChatMessages(prev => {
            const updated = [...prev]
            updated[updated.length - 1] = { ...updated[updated.length - 1], streaming: false }
            return updated
          })
          setChatStreaming(false)
        }
      )
    } catch {
      setChatMessages(prev => {
        const updated = [...prev]
        updated[updated.length - 1] = {
          role: 'assistant',
          content: 'Sorry, I could not answer just then. Please try again in a moment.',
          streaming: false,
        }
        return updated
      })
      setChatStreaming(false)
    }
  }

  // ── Styles ──

  const metricCardStyle = {
    background: 'var(--color-surface)',
    border: '1px solid var(--color-border)',
    borderRadius: 'var(--radius-frame)',
    padding: '24px 16px',
    textAlign: 'center',
    flex: 1,
    minWidth: 0,
  }

  const sectionHeadStyle = {
    fontSize: '1rem',
    fontWeight: 500,
    color: 'var(--color-text)',
    marginBottom: '16px',
    marginTop: 0,
  }

  const sidebarNavStyle = (active = false) => ({
    width: '100%',
    minHeight: 44,
    borderRadius: 'var(--radius-frame)',
    border: 'none',
    borderLeft: `3px solid ${active ? 'var(--accent)' : 'transparent'}`,
    background: active ? 'var(--accent-soft)' : 'transparent',
    color: active ? 'var(--accent-strong)' : 'var(--text)',
    padding: '9px 12px 9px 12px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 11,
    textDecoration: 'none',
    textAlign: 'left',
    fontSize: '0.95rem',
    fontWeight: 500,
    boxSizing: 'border-box',
  })

  const sidebarIconStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: 'none',
    background: 'transparent',
    color: 'inherit',
    flexShrink: 0,
  }

  const sidebarSectionStyle = {
    borderTop: '1px solid var(--border)',
    padding: '16px 2px 2px',
    display: 'grid',
    gap: 10,
  }

  // ── Render ──

  return (
    <div className="app-shell" style={{ height: isMobile ? 'auto' : '100vh', overflow: isMobile ? 'visible' : 'hidden', color: 'var(--color-text)' }}>
      {isMobile && (
        <header style={{ padding: '16px 24px', borderBottom: '1px solid var(--color-border)', background: 'var(--color-surface)', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', position: 'sticky', top: 0, zIndex: 100 }}>
          <button
            type="button"
            onClick={() => setMenuOpen(o => !o)}
            style={{ padding: '8px 12px', border: 'none', background: 'transparent', color: 'var(--color-text)', cursor: 'pointer', minHeight: 44, minWidth: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 500, fontSize: '1.1rem', color: 'var(--color-text)' }}>Your Classroom</div>
            <div style={{ fontSize: 'var(--type-label-sm)', color: 'var(--color-text-muted)', marginTop: 2 }}>{teacher?.display_name || teacher?.username || 'Teacher'}</div>
          </div>
          <button type="button" onClick={() => setView('connect')} style={{ padding: '8px 16px', minHeight: 44, background: 'var(--color-primary)', border: 'none', borderRadius: 'var(--radius-soft)', color: 'var(--accent-contrast)', fontSize: '0.9rem', fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
            <QrCode size={16} weight="duotone" />
            Get Students Online
          </button>
        </header>
      )}

      {isMobile && menuOpen && (
        <>
          <div onClick={() => setMenuOpen(false)} style={{ position: 'fixed', inset: 0, background: 'var(--surface-overlay)', zIndex: 150 }} />
          <aside className="student-sidebar-scroll" style={{ position: 'fixed', top: 0, left: 0, width: '84vw', height: '100vh', background: 'var(--color-bg)', borderRight: '1px solid var(--color-border)', padding: '24px 16px 16px', display: 'flex', flexDirection: 'column', gap: '16px', zIndex: 160, overflowY: 'auto', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '2px 8px 4px' }}><img src="/icons/icon.svg" alt="LearnLocal" style={{ width: 40, height: 40, display: 'block', objectFit: 'contain' }} /><span style={{ display: 'grid', gap: 1 }}><span style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: '1.18rem', lineHeight: 1.1 }}>LearnLocal</span><span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Teacher home</span></span></div>
            <div style={{ padding: '13px 8px', display: 'flex', alignItems: 'center', gap: 12, borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
              <span style={{ width: 44, height: 44, borderRadius: 'var(--radius-full)', background: 'var(--accent)', color: 'var(--text-inverse)', display: 'grid', placeItems: 'center', fontWeight: 500, fontSize: '1.2rem', flexShrink: 0 }}>{(teacher?.display_name || teacher?.username || 'T').slice(0, 1).toUpperCase()}</span>
              <div style={{ minWidth: 0 }}><div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{teacher?.display_name || teacher?.username || 'Teacher'}</div><div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>{teacher?.is_admin ? 'Teacher with admin access' : 'Teacher'}</div></div>
            </div>
            <NetworkStatusPill variant="inline" fullWidth dropdownAlign="left" />
            <div style={{ display: 'grid', gap: 3 }}>
              <button type="button" onClick={() => { setView('overview'); setMenuOpen(false); }} style={sidebarNavStyle(view === 'overview')}><span style={sidebarIconStyle}><Student size={22} weight="duotone" /></span><span>Class Overview</span></button>
              {teacher?.is_admin && (<button type="button" data-tour="teacher-nav-people" onClick={() => { setView('manage'); setMenuOpen(false); }} style={sidebarNavStyle(view === 'manage')}><span style={sidebarIconStyle}><ShieldCheck size={22} weight="duotone" /></span><span>People</span></button>)}
              {teacher?.is_admin && (<button type="button" onClick={() => { setView('diagnostics'); setMenuOpen(false); }} style={sidebarNavStyle(view === 'diagnostics')}><span style={sidebarIconStyle}><ClipboardText size={22} weight="duotone" /></span><span>System Health</span></button>)}
              <button type="button" data-tour="teacher-nav-access" onClick={() => { setView('connect'); setMenuOpen(false); }} style={sidebarNavStyle(view === 'connect')}><span style={sidebarIconStyle}><WifiHigh size={22} weight="duotone" /></span><span>Student Access</span></button>
              <button type="button" data-tour="teacher-nav-materials" onClick={() => { setView('materials'); setMenuOpen(false); }} style={sidebarNavStyle(view === 'materials')}><span style={sidebarIconStyle}><UploadSimple size={22} weight="duotone" /></span><span>Teaching Materials</span></button>
              <button type="button" data-tour="teacher-nav-quiz" onClick={() => { setView('quiz-builder'); setMenuOpen(false); }} style={sidebarNavStyle(view === 'quiz-builder')}><span style={sidebarIconStyle}><Plus size={22} weight="duotone" /></span><span>Build a Quiz</span></button>
              <button type="button" onClick={() => { setView('live-class'); setMenuOpen(false); }} style={sidebarNavStyle(view === 'live-class')}><span style={sidebarIconStyle}><Radio size={22} weight="duotone" /></span><span>Teach Live</span></button>
              <button type="button" onClick={() => { setCalendarOpen(true); setMenuOpen(false); }} style={sidebarNavStyle(false)}><span style={sidebarIconStyle}><CalendarDots size={22} weight="duotone" /></span><span>Plan a Lesson</span></button>
              <div style={sidebarSectionStyle}>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 500 }}>Language for Reports</span>
                <LanguageSelect
                  languages={allLanguages}
                  value={masterLang}
                  onChange={e => handleLangChange(e.target.value)}
                  disabled={!canUpdateSettings}
                  format="code"
                  style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-soft)', padding: '8px 12px', fontSize: '0.82rem', background: 'var(--surface-soft)', color: 'var(--text)', minHeight: 32, cursor: canUpdateSettings ? 'pointer' : 'not-allowed', opacity: canUpdateSettings ? 1 : 0.62, width: '100%', boxSizing: 'border-box' }}
                />
                {langSaved && <span style={{ fontSize: '0.78rem', color: 'var(--success)', fontWeight: 500 }}>Saved</span>}
              </div>
              <div style={sidebarSectionStyle}>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 500 }}>Class Report by Week</span>
                <input type="week" value={selectedWeek} onChange={e => setSelectedWeek(e.target.value)} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-soft)', padding: '8px 12px', fontSize: '0.82rem', background: 'var(--surface-soft)', color: 'var(--text)', minHeight: 32, cursor: 'pointer', width: '100%', boxSizing: 'border-box' }} />
                <button type="button" onClick={handleDownloadReport} disabled={reportLoading} style={{ ...ctaBtnStyle, justifyContent: 'center', minHeight: 44, fontWeight: 500, opacity: reportLoading ? 0.72 : 1 }}>{reportLoading && <Spinner size={14} color="var(--text-inverse)" />}{reportLoading ? 'Preparing…' : 'Download Report'}</button>
                <button type="button" onClick={handleDownloadAllCards} disabled={cardsLoading || allStudents.length === 0} title="Download one PDF report card per student" style={{ ...ctaBtnStyle, justifyContent: 'center', minHeight: 44, fontWeight: 500, background: 'var(--surface-soft)', color: 'var(--text)', border: '1px solid var(--border)', opacity: cardsLoading ? 0.72 : 1 }}>{cardsLoading ? 'Saving cards…' : `Print All Report Cards (${allStudents.length})`}</button>
              </div>
            </div>
            <div style={{ marginTop: 'auto', display: 'grid', gap: 10 }}>
              <button type="button" onClick={toggleTheme} className="pill-button">{theme === 'dark' ? <Sun size={18} weight="duotone" /> : <Moon size={18} weight="duotone" />}<span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span></button>
              <button type="button" onClick={() => setPasswordOpen(true)} className="pill-button"><Key size={18} weight="duotone" /><span>Update Password</span></button>
              <button type="button" onClick={handleSignOut} className="pill-button"><SignOut size={18} weight="duotone" /><span>Sign Out</span></button>
            </div>
            {passwordOpen && <ChangePasswordModal onClose={() => setPasswordOpen(false)} />}
            <span style={{ fontSize: 'var(--type-label-sm)', color: 'var(--text-muted)', textAlign: 'center', opacity: 0.7 }}>{dataUpdatedAt ? (secsAgo < 5 ? 'Up to date' : `Refreshed ${secsAgo}s ago`) : (isLoading ? 'Loading...' : '—')}</span>
          </aside>
        </>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : `${sidebarWidth}px minmax(0, 1fr)`, height: isMobile ? 'auto' : '100vh' }}>
        {!isMobile && (
          <aside className="student-sidebar-scroll" style={{ height: '100vh', minHeight: 0, background: 'var(--color-bg)', borderRight: '1px solid var(--color-border)', padding: '24px 16px 16px', display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '2px 8px 4px' }}><img src="/icons/icon.svg" alt="LearnLocal" style={{ width: 40, height: 40, display: 'block', objectFit: 'contain' }} /><span style={{ display: 'grid', gap: 1 }}><span style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: '1.18rem', lineHeight: 1.1 }}>LearnLocal</span><span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Teacher home</span></span></div>
            <div style={{ padding: '13px 8px', display: 'flex', alignItems: 'center', gap: 12, borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
              <span style={{ width: 44, height: 44, borderRadius: 'var(--radius-full)', background: 'var(--accent)', color: 'var(--text-inverse)', display: 'grid', placeItems: 'center', fontWeight: 500, fontSize: '1.2rem', flexShrink: 0 }}>{(teacher?.display_name || teacher?.username || 'T').slice(0, 1).toUpperCase()}</span>
              <div style={{ minWidth: 0 }}><div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{teacher?.display_name || teacher?.username || 'Teacher'}</div><div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>{teacher?.is_admin ? 'Teacher with admin access' : 'Teacher'}</div></div>
            </div>
            <NetworkStatusPill variant="inline" fullWidth dropdownAlign="left" />
            <div style={{ display: 'grid', gap: 3 }}>
            <button type="button" onClick={() => setView('overview')} style={sidebarNavStyle(view === 'overview')}><span style={sidebarIconStyle}><Student size={22} weight="duotone" /></span><span>Class Overview</span></button>
              {teacher?.is_admin && (<button type="button" data-tour="teacher-nav-people" onClick={() => setView('manage')} style={sidebarNavStyle(view === 'manage')}><span style={sidebarIconStyle}><ShieldCheck size={22} weight="duotone" /></span><span>People</span></button>)}
              {teacher?.is_admin && (<button type="button" onClick={() => setView('diagnostics')} style={sidebarNavStyle(view === 'diagnostics')}><span style={sidebarIconStyle}><ClipboardText size={22} weight="duotone" /></span><span>System Health</span></button>)}
              <button type="button" data-tour="teacher-nav-access" onClick={() => setView('connect')} style={sidebarNavStyle(view === 'connect')}><span style={sidebarIconStyle}><WifiHigh size={22} weight="duotone" /></span><span>Student Access</span></button>
              <button type="button" data-tour="teacher-nav-materials" onClick={() => setView('materials')} style={sidebarNavStyle(view === 'materials')}><span style={sidebarIconStyle}><UploadSimple size={22} weight="duotone" /></span><span>Teaching Materials</span></button>
              <button type="button" data-tour="teacher-nav-quiz" onClick={() => setView('quiz-builder')} style={sidebarNavStyle(view === 'quiz-builder')}><span style={sidebarIconStyle}><Plus size={22} weight="duotone" /></span><span>Build a Quiz</span></button>
              <button type="button" onClick={() => setView('live-class')} style={sidebarNavStyle(view === 'live-class')}><span style={sidebarIconStyle}><Radio size={22} weight="duotone" /></span><span>Teach Live</span></button>
              <button type="button" onClick={() => setCalendarOpen(true)} style={sidebarNavStyle(false)}><span style={sidebarIconStyle}><CalendarDots size={22} weight="duotone" /></span><span>Plan a Lesson</span></button>
              <div style={sidebarSectionStyle}>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 500 }}>Language for Reports</span>
                <LanguageSelect
                  languages={allLanguages}
                  value={masterLang}
                  onChange={e => handleLangChange(e.target.value)}
                  disabled={!canUpdateSettings}
                  format="code"
                  style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-soft)', padding: '8px 12px', fontSize: '0.82rem', background: 'var(--surface-soft)', color: 'var(--text)', minHeight: 32, cursor: canUpdateSettings ? 'pointer' : 'not-allowed', opacity: canUpdateSettings ? 1 : 0.62, width: '100%', boxSizing: 'border-box' }}
                />
                {langSaved && <span style={{ fontSize: '0.78rem', color: 'var(--success)', fontWeight: 500 }}>Saved</span>}
              </div>
              <div style={sidebarSectionStyle}>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 500 }}>Class Report by Week</span>
                <input type="week" value={selectedWeek} onChange={e => setSelectedWeek(e.target.value)} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-soft)', padding: '8px 12px', fontSize: '0.82rem', background: 'var(--surface-soft)', color: 'var(--text)', minHeight: 32, cursor: 'pointer', width: '100%', boxSizing: 'border-box' }} />
                <button type="button" onClick={handleDownloadReport} disabled={reportLoading} style={{ ...ctaBtnStyle, justifyContent: 'center', minHeight: 44, fontWeight: 500, opacity: reportLoading ? 0.72 : 1 }}>{reportLoading && <Spinner size={14} color="var(--text-inverse)" />}{reportLoading ? 'Preparing…' : 'Download Report'}</button>
                <button type="button" onClick={handleDownloadAllCards} disabled={cardsLoading || allStudents.length === 0} title="Download one PDF report card per student" style={{ ...ctaBtnStyle, justifyContent: 'center', minHeight: 44, fontWeight: 500, background: 'var(--surface-soft)', color: 'var(--text)', border: '1px solid var(--border)', opacity: cardsLoading ? 0.72 : 1 }}>{cardsLoading ? 'Saving cards…' : `Print All Report Cards (${allStudents.length})`}</button>
              </div>
            </div>
            <div style={{ marginTop: 'auto', display: 'grid', gap: 10 }}>
              <button type="button" onClick={toggleTheme} className="pill-button">{theme === 'dark' ? <Sun size={18} weight="duotone" /> : <Moon size={18} weight="duotone" />}<span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span></button>
              <button type="button" onClick={() => setPasswordOpen(true)} className="pill-button"><Key size={18} weight="duotone" /><span>Update Password</span></button>
              <button type="button" onClick={handleSignOut} className="pill-button"><SignOut size={18} weight="duotone" /><span>Sign Out</span></button>
            </div>
            {passwordOpen && <ChangePasswordModal onClose={() => setPasswordOpen(false)} />}
            <span style={{ fontSize: 'var(--type-label-sm)', color: 'var(--text-muted)', textAlign: 'center', opacity: 0.7 }}>{dataUpdatedAt ? (secsAgo < 5 ? 'Up to date' : `Refreshed ${secsAgo}s ago`) : (isLoading ? 'Loading...' : '—')}</span>
          </aside>
        )}

        <main style={{ minWidth: 0, minHeight: 0, height: isMobile ? 'auto' : '100vh', overflowY: isMobile ? 'visible' : 'auto', padding: isMobile ? '20px 16px' : '32px 20px', boxSizing: 'border-box' }}>
          {view === 'manage' && teacher?.is_admin ? (
            <AdminManagement currentTeacher={teacher} allLanguages={allLanguages} isMobile={isMobile} />
          ) : view === 'diagnostics' && teacher?.is_admin ? (
            <DiagnosticsPanel />
          ) : view === 'connect' ? (
            <ConnectStudentsView isMobile={isMobile} />
          ) : view === 'materials' ? (
            <MaterialUpload embedded />
          ) : view === 'quiz-builder' ? (
            <TeacherQuizBuilder embedded />
          ) : view === 'live-class' ? (
            <LiveClassTeacherPanel onEnd={() => setView('overview')} />
          ) : (
            <div style={{ maxWidth: '960px', margin: '0 auto' }}>
              <section style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap', marginBottom: 22 }}>
                <div>
                  <h1 style={{ margin: 0, fontSize: isMobile ? '1.2rem' : '1.35rem', color: 'var(--color-text)' }}>Class at a Glance</h1>
                  <p style={{ margin: '4px 0 0', color: 'var(--color-text-muted)', fontSize: isMobile ? '0.85rem' : '0.9rem' }}>Your students, materials, and quizzes, plus the link and QR code to get everyone in.</p>
                </div>
                {isMobile && <button type="button" onClick={() => setView('connect')} style={{ ...ctaBtnStyle, minHeight: 44, fontWeight: 500, whiteSpace: 'nowrap' }}><QrCode size={16} weight="duotone" />Connect Students</button>}
                <button type="button" onClick={tour.start} className="pill-button" style={{ fontWeight: 500, whiteSpace: 'nowrap' }}><Sparkle size={16} weight="duotone" />Replay tour</button>
              </section>

              {error && <p style={{ color: 'var(--danger)', marginBottom: 16 }}>We could not load your dashboard: {error.message}</p>}

              <div data-tour="teacher-glance" style={{ display: 'flex', gap: isMobile ? '12px' : '16px', marginBottom: isMobile ? '24px' : '28px', flexWrap: 'wrap' }}>
                <div style={metricCardStyle}><div style={{ fontSize: '2rem', fontWeight: 500, color: 'var(--color-primary)' }}>{isLoading ? '—' : allStudents.length}</div><div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginTop: 4 }}>Students in class</div></div>
                <div style={metricCardStyle}><div style={{ fontSize: '2rem', fontWeight: 500, color: alertedStudents.length > 0 ? 'var(--warn-mark)' : 'var(--color-success)' }}>{isLoading ? '—' : alertedStudents.length}</div><div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginTop: 4 }}>Students to check in on</div></div>
                <div style={metricCardStyle}><div style={{ fontSize: '2rem', fontWeight: 500, color: 'var(--color-primary)' }}>{isLoading ? '—' : (heatmapData?.topics?.length ?? '—')}</div><div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginTop: 4 }}>Topics covered so far</div></div>
              </div>

              <TeacherHackathonTools students={allStudents} />

              {alertedStudents.length > 0 && (
                <section style={{ marginBottom: isMobile ? '24px' : '32px' }}>
                  <h2 style={sectionHeadStyle}>Worth a Check-In</h2>
                  <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', overflow: 'hidden' }}>
                    {alertedStudents.map((student, i) => (
                      <div key={student.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px 16px', flexWrap: 'wrap', borderBottom: i < alertedStudents.length - 1 ? '1px solid var(--color-border)' : 'none' }}>
                        <AlertDot alerts={student.alerts} />
                        <Link to={`/teacher/student/${student.id}`} style={{ fontWeight: 500, flex: 1, minWidth: 80, color: 'var(--color-text)', textDecoration: 'none' }}>{student.name}</Link>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{student.alerts.map(a => <AlertBadge key={a} type={a} />)}</div>
                        <span style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>{Math.round((student.mastery_avg || 0) * 100)}% average mastery</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section data-tour="teacher-topics" style={{ marginBottom: isMobile ? '24px' : '32px' }}>
                <h2 style={sectionHeadStyle}>How Each Topic Is Landing</h2>
                <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', padding: '24px 16px' }}>{isLoading ? <p style={{ color: 'var(--color-text-muted)' }}>Loading...</p> : heatmapData ? <HeatmapFromApi data={heatmapData} /> : <TopicHeatmap students={allStudents} />}<HeatmapLegend /></div>
              </section>

              <TeacherCopilot />

              <section style={{ marginBottom: isMobile ? '24px' : '32px' }}>
                <div style={{ display: isMobile ? 'grid' : 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap', gridTemplateColumns: isMobile ? '1fr' : undefined }}>
                  <h2 style={{ ...sectionHeadStyle, marginBottom: 0 }}>Teaching Materials</h2>
                  <SearchBox value={materialSearch} onChange={setMaterialSearch} placeholder="Search by title or who added it..." />
                  <div style={{ display: 'flex', gap: 8 }}><button type="button" onClick={() => refetchMaterials()} style={refreshBtnStyle}><ArrowClockwise size={14} /> Refresh</button><button type="button" onClick={() => setView('materials')} style={ctaBtnStyle}><UploadSimple size={14} /> Add New</button></div>
                </div>
                {isMobile && (
                  <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', overflow: 'hidden' }}>
                    {!materials || materials.length === 0 ? (
                      <div style={{ padding: '32px 24px', textAlign: 'center', color: 'var(--color-text-muted)' }}><FileText size={32} weight="duotone" color="var(--color-primary)" style={{ marginBottom: 8 }} /><div style={{ fontWeight: 500, marginBottom: 6, color: 'var(--color-text)' }}>Nothing here yet</div><div style={{ fontSize: '0.85rem', marginBottom: 16, maxWidth: 340, margin: '0 auto 16px' }}>Add PDFs or images and the tutor will draw on them in lessons with your class.</div><button type="button" onClick={() => setView('materials')} style={{ ...ctaBtnStyle, display: 'inline-flex' }}><UploadSimple size={14} /> Add your first file</button></div>
                    ) : (
                      <div style={{ display: 'grid', gap: 10, padding: 10 }}>
                        {filteredMaterials.length === 0 ? <div style={{ padding: 18, textAlign: 'center', color: 'var(--color-text-muted)' }}>Nothing matches that search.</div> : filteredMaterials.slice(0, 8).map((m) => (
                          <article key={m.id} style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', background: 'var(--color-surface-2)', padding: 12, display: 'grid', gap: 8 }}>
                            <div style={{ fontWeight: 500, wordBreak: 'break-word' }}>{m.title}</div>
                            <div style={{ color: 'var(--color-text-muted)', fontSize: '0.84rem' }}>{m.subject || 'General'} - {m.page_count || 1} page{(m.page_count || 1) === 1 ? '' : 's'}</div>
                            <div style={{ color: 'var(--color-text-muted)', fontSize: '0.82rem' }}>{m.uploaded_by_username || m.uploaded_by_display_name || '-'} - {relativeTime(m.created_at)}</div>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', overflow: 'hidden', display: isMobile ? 'none' : 'block' }}>
                  {!materials || materials.length === 0 ? <div style={{ padding: '32px 24px', textAlign: 'center', color: 'var(--color-text-muted)' }}><FileText size={32} weight="duotone" color="var(--color-primary)" style={{ marginBottom: 8 }} /><div style={{ fontWeight: 500, marginBottom: 6, color: 'var(--color-text)' }}>Nothing here yet</div><div style={{ fontSize: '0.85rem', marginBottom: 16, maxWidth: 340, margin: '0 auto 16px' }}>Add PDFs or images and the tutor will draw on them in lessons with your class.</div><button type="button" onClick={() => setView('materials')} style={{ ...ctaBtnStyle, display: 'inline-flex' }}><UploadSimple size={14} /> Add your first file</button></div> : <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: isMobile ? '100%' : 760 }}><thead><tr style={{ borderBottom: '1px solid var(--color-border)' }}>{['Title', 'Subject', 'Pages', 'Added by', 'Added'].map(h => <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.8rem', color: 'var(--color-text-muted)', fontWeight: 500, whiteSpace: isMobile ? 'normal' : 'nowrap' }}>{h}</th>)}</tr></thead><tbody>{filteredMaterials.length === 0 ? <tr><td colSpan={5} style={{ padding: '16px 16px', textAlign: 'center', color: 'var(--color-text-muted)' }}>Nothing matches that search.</td></tr> : filteredMaterials.slice(0, 8).map((m, i) => <tr key={m.id} style={{ borderBottom: i < Math.min(filteredMaterials.length, 8) - 1 ? '1px solid var(--color-border)' : 'none' }}><td style={{ padding: '12px 16px', fontWeight: 500, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.title}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)' }}>{m.subject || '—'}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)' }}>{m.page_count || 1}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>{m.uploaded_by_username || m.uploaded_by_display_name || '-'}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>{relativeTime(m.created_at)}</td></tr>)}</tbody></table>}
                </div>
              </section>

              <section style={{ marginBottom: isMobile ? '24px' : '32px' }}>
                <div style={{ display: isMobile ? 'grid' : 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap', gridTemplateColumns: isMobile ? '1fr' : undefined }}>
                  <h2 style={{ ...sectionHeadStyle, marginBottom: 0 }}>Your Quizzes</h2>
                  <SearchBox value={quizSearch} onChange={setQuizSearch} placeholder="Search by title or who made it..." />
                  <div style={{ display: 'flex', gap: 8 }}><button type="button" onClick={() => refetchQuizzes()} style={refreshBtnStyle}><ArrowClockwise size={14} /> Refresh</button><button type="button" onClick={() => setView('quiz-builder')} style={ctaBtnStyle}><Plus size={14} /> New Quiz</button></div>
                </div>
                {isMobile && (
                  <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', overflow: 'hidden' }}>
                    {!quizzes || quizzes.length === 0 ? (
                      <div style={{ padding: '32px 24px', textAlign: 'center', color: 'var(--color-text-muted)' }}><ClipboardText size={32} weight="duotone" color="var(--color-primary)" style={{ marginBottom: 8 }} /><div style={{ fontWeight: 500, marginBottom: 6, color: 'var(--color-text)' }}>No quizzes created yet</div><div style={{ fontSize: '0.85rem', marginBottom: 16, maxWidth: 340, margin: '0 auto 16px' }}>Build short quizzes to help your class practise and remember what you have covered.</div><button type="button" onClick={() => setView('quiz-builder')} style={{ ...ctaBtnStyle, display: 'inline-flex' }}><Plus size={14} /> Build your first quiz</button></div>
                    ) : (
                      <div style={{ display: 'grid', gap: 10, padding: 10 }}>
                        {filteredQuizzes.length === 0 ? <div style={{ padding: 18, textAlign: 'center', color: 'var(--color-text-muted)' }}>Nothing matches that search.</div> : filteredQuizzes.slice(0, 8).map((q) => (
                          <article key={q.id} style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', background: 'var(--color-surface-2)', padding: 12, display: 'grid', gap: 8 }}>
                            <div style={{ fontWeight: 500, wordBreak: 'break-word' }}>{q.title}</div>
                            <div style={{ color: 'var(--color-text-muted)', fontSize: '0.84rem' }}>{q.subject || 'General'} - {Array.isArray(q.questions) ? q.questions.length : 'No'} questions</div>
                            <div style={{ color: 'var(--color-text-muted)', fontSize: '0.82rem' }}>Made by {q.created_by_username || q.created_by_display_name || '-'} - {q.assigned_to === 'all' ? 'For all students' : 'For selected students'}</div>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', overflow: 'auto', display: isMobile ? 'none' : 'block' }}>
                  {!quizzes || quizzes.length === 0 ? <div style={{ padding: '32px 24px', textAlign: 'center', color: 'var(--color-text-muted)' }}><ClipboardText size={32} weight="duotone" color="var(--color-primary)" style={{ marginBottom: 8 }} /><div style={{ fontWeight: 500, marginBottom: 6, color: 'var(--color-text)' }}>No quizzes created yet</div><div style={{ fontSize: '0.85rem', marginBottom: 16, maxWidth: 340, margin: '0 auto 16px' }}>Build short quizzes to help your class practise and remember what you have covered.</div><button type="button" onClick={() => setView('quiz-builder')} style={{ ...ctaBtnStyle, display: 'inline-flex' }}><Plus size={14} /> Build your first quiz</button></div> : <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: isMobile ? '100%' : 760 }}><thead><tr style={{ borderBottom: '1px solid var(--color-border)' }}>{['Title', 'Subject', 'Questions', 'Made by', 'Given to'].map(h => <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.8rem', color: 'var(--color-text-muted)', fontWeight: 500, whiteSpace: isMobile ? 'normal' : 'nowrap' }}>{h}</th>)}</tr></thead><tbody>{filteredQuizzes.length === 0 ? <tr><td colSpan={5} style={{ padding: '16px 16px', textAlign: 'center', color: 'var(--color-text-muted)' }}>Nothing matches that search.</td></tr> : filteredQuizzes.slice(0, 8).map((q, i) => <tr key={q.id} style={{ borderBottom: i < Math.min(filteredQuizzes.length, 8) - 1 ? '1px solid var(--color-border)' : 'none' }}><td style={{ padding: '12px 16px', fontWeight: 500, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{q.title}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)' }}>{q.subject || '—'}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)' }}>{Array.isArray(q.questions) ? q.questions.length : '—'}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>{q.created_by_username || q.created_by_display_name || '-'}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)' }}>{q.assigned_to === 'all' ? 'All students' : 'Selected students'}</td></tr>)}</tbody></table>}
                </div>
              </section>

              <section>
                <h2 style={sectionHeadStyle}>Everyone in Your Class</h2>
                {isMobile && (
                  <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', overflow: 'hidden' }}>
                    {isLoading ? <p style={{ padding: 16, color: 'var(--color-text-muted)' }}>Loading...</p> : allStudents.length === 0 ? <div style={{ padding: '40px 24px', textAlign: 'center', color: 'var(--color-text-muted)' }}><ChalkboardTeacher size={36} weight="duotone" color="var(--color-primary)" style={{ marginBottom: 10 }} /><div style={{ fontWeight: 500, fontSize: '1.05rem', marginBottom: 8, color: 'var(--color-text)' }}>Your class list is empty</div><div style={{ fontSize: '0.9rem', maxWidth: 380, margin: '0 auto', lineHeight: 1.6 }}>Open Student Access to share the QR code and address for your classroom hotspot.</div></div> : (
                      <div style={{ display: 'grid', gap: 10, padding: 10 }}>
                        {allStudents.map((s) => (
                          <button key={s.id} type="button" onClick={() => navigate(`/teacher/student/${s.id}`)} style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', background: 'var(--color-surface-2)', padding: 12, display: 'grid', gap: 8, textAlign: 'left', cursor: 'pointer', color: 'var(--color-text)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <AlertDot alerts={s.alerts} />
                              <span style={{ fontWeight: 500, flex: 1, minWidth: 0, wordBreak: 'break-word' }}>{s.name}</span>
                              {s.mastery_summary?.length > 0 ? <MasteryBadge level={s.mastery_summary[0]?.level} /> : null}
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, color: 'var(--color-text-muted)', fontSize: '0.84rem' }}>
                              <span>{s.language}</span>
                              <span>Grade {s.grade_level}</span>
                              <span>{Math.round((s.mastery_avg || 0) * 100)}% average mastery</span>
                            </div>
                            <div style={{ color: 'var(--color-text-muted)', fontSize: '0.82rem' }}>{relativeTime(s.last_active)}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', overflow: 'hidden', overflowX: 'auto', display: isMobile ? 'none' : 'block' }}>
                  {isLoading ? <p style={{ padding: 16, color: 'var(--color-text-muted)' }}>Loading...</p> : allStudents.length === 0 ? <div style={{ padding: '40px 24px', textAlign: 'center', color: 'var(--color-text-muted)' }}><ChalkboardTeacher size={36} weight="duotone" color="var(--color-primary)" style={{ marginBottom: 10 }} /><div style={{ fontWeight: 500, fontSize: '1.05rem', marginBottom: 8, color: 'var(--color-text)' }}>Your class list is empty</div><div style={{ fontSize: '0.9rem', maxWidth: 380, margin: '0 auto', lineHeight: 1.6 }}>Open Student Access to share the QR code and address for your classroom hotspot.</div></div> : <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 540 }}><thead><tr style={{ borderBottom: '1px solid var(--color-border)' }}>{['', 'Name', 'Language', 'Grade', 'Average Mastery', 'Current Level', 'Last Active'].map(h => <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.8rem', color: 'var(--color-text-muted)', fontWeight: 500, whiteSpace: 'nowrap' }}>{h}</th>)}</tr></thead><tbody>{allStudents.map((s, i) => <tr key={s.id} onClick={() => navigate(`/teacher/student/${s.id}`)} style={{ borderBottom: i < allStudents.length - 1 ? '1px solid var(--color-border)' : 'none', cursor: 'pointer' }} onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-2)' }} onMouseLeave={e => { e.currentTarget.style.background = '' }}><td style={{ padding: '12px 8px 12px 16px', width: 30 }}><AlertDot alerts={s.alerts} /></td><td style={{ padding: '12px 16px', fontWeight: 500, whiteSpace: 'nowrap' }}>{s.name}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)' }}>{s.language}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)' }}>{s.grade_level}</td><td style={{ padding: '12px 16px' }}>{Math.round((s.mastery_avg || 0) * 100)}%</td><td style={{ padding: '12px 16px' }}>{s.mastery_summary?.length > 0 ? <MasteryBadge level={s.mastery_summary[0]?.level} /> : <span style={{ color: 'var(--color-text-hint)' }}>—</span>}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>{relativeTime(s.last_active)}</td></tr>)}</tbody></table>}
                </div>
              </section>
            </div>
          )}
        </main>
      </div>

      {calendarOpen && <TeacherCalendarModal onClose={() => setCalendarOpen(false)} />}

      <ProductTour {...tour.props} />

      <button ref={chatBtnRef} onClick={() => setChatOpen(o => !o)} title="LearnLocal Assistant" style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 1000, width: 56, height: 44, borderRadius: 'var(--radius-full)', background: 'var(--color-primary)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-inverse)', boxShadow: 'var(--elev-overlay)', transition: 'transform 0.15s, box-shadow 0.15s' }} onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.07)'; e.currentTarget.style.boxShadow = 'var(--elev-overlay)' }} onMouseLeave={e => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = 'var(--elev-overlay)' }}>
        <Sparkle size={24} weight="fill" />
      </button>

      {reportToast && (
        <div style={{
          position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)',
          zIndex: 1100, display: 'flex', alignItems: 'center', gap: 10,
          background: reportToast.type === 'ok' ? 'var(--success)' : 'var(--danger)',
          color: 'var(--text-inverse)', borderRadius: 'var(--radius-frame)', padding: '11px 16px',
          boxShadow: '0 4px 20px var(--elev-overlay)', fontSize: '0.9rem', fontWeight: 500,
          maxWidth: 380, animation: 'olSlideUp 0.2s ease-out',
        }}>
          <span style={{ flex: 1 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {reportToast.type === 'ok' ? <CheckCircle size={16} weight="fill" /> : <WarningCircle size={16} weight="fill" />}
              <span>{reportToast.message}</span>
            </span>
          </span>
          {reportToast.type === 'error' && (
            <button onClick={() => setReportToast(null)} style={{ background: 'color-mix(in srgb, var(--text-inverse) 20%, transparent)', border: 'none', color: 'var(--text-inverse)', borderRadius: 'var(--radius-soft)', width: 24, height: 24, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: '1rem' }}>×</button>
          )}
        </div>
      )}

      {chatOpen && (
        <div ref={chatPanelRef} style={{ position: 'fixed', bottom: isMobile ? 82 : 90, right: isMobile ? 12 : 24, left: isMobile ? 12 : 'auto', zIndex: 999, width: isMobile ? 'auto' : 380, height: isMobile ? 'min(520px, calc(100dvh - 112px))' : 520, background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', boxShadow: '0 8px 32px var(--elev-overlay)', display: 'flex', flexDirection: 'column', animation: 'olSlideUp 0.2s ease-out' }}>
          <div style={{ height: 48, display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', borderBottom: '1px solid var(--color-border)', flexShrink: 0, background: 'var(--color-surface)', borderRadius: '16px 16px 0 0' }}>
            <Sparkle size={18} weight="fill" color="var(--color-primary)" />
            <span style={{ fontWeight: 500, fontSize: '0.9rem', flex: 1, color: 'var(--color-text)' }}>LearnLocal Assistant</span>
            {e4bAvailable && (<div style={{ display: 'flex', borderRadius: 'var(--radius-frame)', border: '1px solid var(--color-border)', overflow: 'hidden', fontSize: '0.73rem' }}>{['fast', 'deep'].map(mode => (<button key={mode} onClick={() => setModelPref(mode)} style={{ padding: '3px 11px', border: 'none', cursor: 'pointer', fontWeight: 500, background: modelPref === mode ? 'var(--color-primary)' : 'transparent', color: modelPref === mode ? 'var(--text-inverse)' : 'var(--color-text-muted)', textTransform: 'capitalize' }}>{mode.charAt(0).toUpperCase() + mode.slice(1)}</button>))}</div>)}
            <button onClick={() => setChatOpen(false)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', padding: 4 }}><X size={18} /></button>
          </div>
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px 12px 4px' }}>{chatMessages.map((msg, i) => (<div key={i} style={{ background: msg.role === 'user' ? 'var(--accent-soft)' : 'var(--color-surface-2)', borderRadius: 'var(--radius-soft)', padding: '12px 12px', marginBottom: 8, fontSize: '0.87rem', lineHeight: 1.55, color: 'var(--color-text)', wordBreak: 'break-word' }}>{msg.role === 'assistant' && !msg.content && msg.streaming ? <span style={{ color: 'var(--color-primary)', display: 'inline-flex', alignItems: 'center' }}><Spinner size={16} /></span> : msg.role === 'assistant' ? renderMarkdown(msg.content) : msg.content}</div>))}<div ref={chatEndRef} /></div>
          <div style={{ height: 44, display: 'flex', alignItems: 'center', borderTop: '1px solid var(--color-border)', padding: '0 8px 0 16px', flexShrink: 0, gap: 6, background: 'var(--color-surface)', borderRadius: '0 0 16px 16px' }}>
            <input value={chatInput} onChange={e => setChatInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage() } }} disabled={chatStreaming} placeholder="Ask about your class..." style={{ flex: 1, border: 'none', outline: 'none', fontSize: '0.87rem', background: 'transparent', color: 'var(--color-text)' }} />
            <button onClick={sendChatMessage} disabled={chatStreaming || !chatInput.trim()} style={{ width: 36, height: 36, borderRadius: 'var(--radius-full)', border: 'none', background: chatInput.trim() && !chatStreaming ? 'var(--color-primary)' : 'var(--color-surface-2)', color: 'var(--text-inverse)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'background 0.15s', cursor: chatInput.trim() && !chatStreaming ? 'pointer' : 'default' }}><ArrowRight size={16} weight="bold" /></button>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Heatmap legend ───────────────────────────────────────────────

function HeatmapLegend() {
  const items = [
    { color: 'var(--fail-mark)', label: 'Needs support (0–39%)' },
    { color: 'var(--warn-mark)', label: 'Developing (40–74%)' },
    { color: 'var(--hue-5-mark)', label: 'Advanced (75–100%)' },
    { color: 'var(--text-3)', label: 'No data yet' },
  ]
  return (
    <div style={{
      display: 'flex', gap: 16, flexWrap: 'wrap',
      marginTop: 14, paddingTop: 12,
      borderTop: '1px solid var(--color-border)',
    }}>
      {items.map(({ color, label }) => (
        <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
          <span style={{ width: 13, height: 13, borderRadius: 'var(--radius-frame)', background: color, flexShrink: 0, display: 'inline-block' }} />
          {label}
        </div>
      ))}
    </div>
  )
}

// ── HeatmapFromApi ───────────────────────────────────────────────

function HeatmapFromApi({ data }) {
  const { topics, students, grid } = data

  if (!topics?.length) {
    return (
      <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--color-text-hint)', fontSize: '0.9rem' }}>
        No topic results yet. Students will show up here once they have taken their first quiz.
      </div>
    )
  }

  const COLOR_MAP = { red: 'var(--fail-mark)', amber: 'var(--warn-mark)', green: 'var(--hue-5-mark)', grey: 'var(--text-3)' }
  const COL_W = 72

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', tableLayout: 'fixed', width: 'max-content' }}>
        <thead>
          <tr>
            <th style={{
              width: 130, minWidth: 130, padding: '8px 12px 8px 0',
              textAlign: 'left', fontSize: '0.72rem', color: 'var(--color-text-muted)',
              fontWeight: 500, borderBottom: '2px solid var(--color-border)',
            }}>
              Student
            </th>
            {topics.map(t => (
              <th key={t} style={{
                width: COL_W, minWidth: COL_W, maxWidth: COL_W,
                padding: '8px 4px', textAlign: 'center',
                fontSize: 'var(--type-label-sm)', color: 'var(--color-text-muted)', fontWeight: 500,
                borderBottom: '2px solid var(--color-border)',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }} title={t}>
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {students.map((s, ri) => (
            <tr key={s.id}>
              <td style={{
                padding: '4px 12px 4px 0', fontSize: '0.8rem',
                color: 'var(--color-text-muted)', fontWeight: 500,
                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                maxWidth: 130, borderBottom: '1px solid var(--color-border)',
              }} title={s.name}>
                {s.name}
              </td>
              {grid[ri]?.map((cell, ci) => {
                const pct = cell?.value != null ? Math.round((cell.value || 0) * 100) : null
                return (
                  <td key={ci}
                    title={`${s.name} — ${topics[ci]}: ${pct !== null ? pct + '%' : 'no data'}`}
                    style={{
                      height: 34, textAlign: 'center', verticalAlign: 'middle',
                      background: COLOR_MAP[cell?.color || 'grey'],
                      border: '2px solid var(--color-surface)',
                      fontSize: '0.68rem', fontWeight: 500,
                      color: 'var(--text-inverse)',
                      cursor: 'default',
                      borderRadius: 'var(--radius-inner)',
                    }}
                  >
                    {pct !== null ? `${pct}%` : ''}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
