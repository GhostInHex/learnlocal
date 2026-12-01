import { useState, useEffect, useRef } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getStudentProgress, exportStudentWithPin, deleteStudent, downloadReportCard, getReportCardSms } from '../api/client'
import { FileZip, DownloadSimple, WarningCircle } from '@phosphor-icons/react'
import MasteryBadge from '../components/MasteryBadge'
import FormattedText from '../components/FormattedText'
import Spinner from '../components/Spinner'

const BASE = window.location.origin

const MASTERY_COLORS = {
  red:   { bar: 'var(--warn-mark)', bg: 'var(--warn-wash)' },
  amber: { bar: 'var(--color-warning)', bg: 'var(--surface-card)' },
  green: { bar: 'var(--hue-5-mark)', bg: 'var(--hue-5-wash)' },
  grey:  { bar: 'var(--text-3)', bg: 'var(--surface-card)' },
}

function masteryColor(val) {
  if (val === null || val === undefined) return 'grey'
  if (val < 0.40) return 'red'
  if (val < 0.75) return 'amber'
  return 'green'
}

function relativeTime(iso) {
  if (!iso) return '—'
  const diff = Date.now() - new Date(iso).getTime()
  if (diff < 60000) return 'Just now'
  if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago'
  if (diff < 86400000) return Math.floor(diff / 3600000) + 'h ago'
  return Math.floor(diff / 86400000) + 'd ago'
}

function MasteryBar({ topic, mastery, level }) {
  const key = masteryColor(mastery)
  const col = MASTERY_COLORS[key]
  return (
    <div className="t5-bar-wrap">
      <div className="t5-bar-top">
        <span className="t5-bar-topic">{topic}</span>
        <span className="t5-bar-pct">{Math.round(mastery * 100)}%</span>
      </div>
      <div className="t5-bar-track">
        <div className="t5-track-fill t5-track-fill-grow" style={{
          width: `${mastery * 100}%`,
          background: col.bar,
        }} />
      </div>
      <div className="t5-bar-level">{level}</div>
    </div>
  )
}

function ScoreSparkline({ quizzes, topic }) {
  const relevant = quizzes.filter(q => q.topic === topic).slice(0, 10).reverse()
  if (relevant.length === 0) return <span className="t5-spark-empty">Nothing yet</span>

  const W = 180, H = 46
  const PAD = 6
  const scoreValue = (raw) => {
    const n = Number(raw)
    if (!Number.isFinite(n)) return 0
    return Math.max(0, Math.min(1, n > 1 ? n / 100 : n))
  }
  const points = relevant.map((q, i) => {
    const x = PAD + (i / Math.max(relevant.length - 1, 1)) * (W - PAD * 2)
    const y = PAD + (1 - scoreValue(q.score)) * (H - PAD * 2)
    return { x, y, score: scoreValue(q.score) }
  })
  const pts = points.map(({ x, y }) => {
    return `${x},${y}`
  }).join(' ')

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="t5-spark">
      <rect x="0" y="0" width={W} height={H} rx="10" fill="var(--surface-card)" />
      <line x1={PAD} x2={W - PAD} y1={H / 2} y2={H / 2} stroke="var(--border-strong)" strokeWidth="1" />
      {points.length > 1 && <polyline points={pts} fill="none" stroke="var(--button-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
      {points.map(({ x, y, score }, i) => (
        <circle key={i} cx={x} cy={y} r={4} fill={score >= 0.75 ? 'var(--color-success)' : score >= 0.4 ? 'var(--button-primary)' : 'var(--color-danger)'} />
      ))}
    </svg>
  )
}

export default function StudentProgress() {
  const { studentId } = useParams()
  const navigate = useNavigate()
  const [reportLang, setReportLang] = useState('en')
  const [reportText, setReportText] = useState('')
  const [streaming, setStreaming] = useState(false)
  const abortRef = useRef(null)

  // Export and delete states
  const [exportOpen, setExportOpen] = useState(false)
  const [exportPin, setExportPin] = useState('')
  const [exportBusy, setExportBusy] = useState(false)
  const [exportError, setExportError] = useState('')
  const [deletePromptOpen, setDeletePromptOpen] = useState(false)
  const [deletePromptBusy, setDeletePromptBusy] = useState(false)
  const [deletePromptError, setDeletePromptError] = useState('')

  const { data: progress, isLoading, error } = useQuery({
    queryKey: ['student-progress', studentId],
    queryFn: () => getStudentProgress(studentId),
  })

  // Report card (parent one-pager) states
  const [cardBusy, setCardBusy] = useState(false)
  const [cardError, setCardError] = useState('')
  const [smsText, setSmsText] = useState('')
  const [smsBusy, setSmsBusy] = useState(false)

  // Export handler
  async function submitExport() {
    if (!exportPin) return
    setExportBusy(true)
    setExportError('')
    try {
      await exportStudentWithPin(studentId, exportPin)
      // Export successful, show delete confirmation
      setExportOpen(false)
      setExportPin('')
      setDeletePromptOpen(true)
    } catch (err) {
      setExportError(err.message || 'That download did not go through - shall we try again?')
    } finally {
      setExportBusy(false)
    }
  }

  // Delete confirmation handler
  async function confirmDeleteAfterExport() {
    setDeletePromptBusy(true)
    setDeletePromptError('')
    try {
      await deleteStudent(studentId)
      // Deletion successful, navigate back to dashboard
      navigate('/teacher?view=manage', { replace: true })
    } catch (err) {
      setDeletePromptError(err.message || 'That record stayed put - please try again in a moment.')
    } finally {
      setDeletePromptBusy(false)
    }
  }

  async function handleDownloadCard() {
    setCardBusy(true)
    setCardError('')
    try {
      await downloadReportCard(studentId, reportLang)
    } catch (err) {
      setCardError(err.message || 'The card did not download - please try again.')
    } finally {
      setCardBusy(false)
    }
  }

  async function handleCopySms() {
    setSmsBusy(true)
    try {
      const res = await getReportCardSms(studentId, reportLang)
      const text = res.sms || ''
      setSmsText(text)
      if (navigator.clipboard) await navigator.clipboard.writeText(text)
    } catch (_) {
      setSmsText('')
    } finally {
      setSmsBusy(false)
    }
  }

  async function handleGenerateReport() {    if (streaming) {
      abortRef.current?.abort()
      return
    }
    setReportText('')
    setStreaming(true)
    const controller = new AbortController()
    abortRef.current = controller

    try {
      const res = await fetch(
        `${BASE}/api/students/${studentId}/report?language=${encodeURIComponent(reportLang)}`,
        { signal: controller.signal }
      )
      if (!res.ok) { setStreaming(false); return }
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buf = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        const lines = buf.split('\n')
        buf = lines.pop()
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const ev = JSON.parse(line.slice(6))
            if (ev.type === 'token') setReportText(t => t + ev.content)
            if (ev.type === 'done') setStreaming(false)
          } catch (_) {}
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') setStreaming(false)
    } finally {
      setStreaming(false)
    }
  }

  if (isLoading) return (
    <div className="t5-sp-loading">
      <Spinner size={32} />
    </div>
  )

  if (error || !progress) return (
    <div className="t5-sp-error">
      We could not load this learner's page just now. <Link to="/teacher">← Go back</Link>
    </div>
  )

  const { student, mastery_by_topic, recent_quizzes, sessions, level } = progress

  return (
    <div className="t5-sp-page">

      <header className="t5-sp-bar">
        <Link to="/teacher" className="t5-sp-back">
          ← Back to class home
        </Link>
        <span className="t5-sp-who">
          {student.name} — Learning progress
        </span>
        <button
          type="button"
          onClick={() => setExportOpen(true)}
          className="t5-sp-export"
        >
          <DownloadSimple size={16} weight="bold" />
          Save Profile as a File
        </button>
        <MasteryBadge level={level} />
      </header>

      <main className="t5-sp-main">

        {/* Summary strip */}
        <div className="t5-sp-stats">
          {[
            ['Home language', student.language],
            ['Class level', student.grade_level],
            ['Age', student.age || '—'],
            ['Last here', relativeTime(student.last_active)],
            ['Topics explored', mastery_by_topic.length],
          ].map(([label, val]) => (
            <div key={label} className="t5-sp-card t5-sp-stat">
              <div className="t5-sp-stat-val">{val}</div>
              <div className="t5-sp-stat-label">{label}</div>
            </div>
          ))}
        </div>

        {/* Mastery bars */}
        <section className="t5-sp-card">
          <h2 className="t5-sp-head">How Each Topic Is Growing</h2>
          {mastery_by_topic.length === 0
            ? <p className="t5-sp-faint">No topics checked yet - learning will show up here soon.</p>
            : mastery_by_topic.map(m => (
                <MasteryBar key={m.topic} topic={m.topic} mastery={m.mastery} level={m.level} />
              ))
          }
        </section>

        {/* Quiz score sparklines */}
        {mastery_by_topic.length > 0 && recent_quizzes.length > 0 && (
          <section className="t5-sp-card">
            <h2 className="t5-sp-head">Recent Practice Scores (last 10 for each topic)</h2>
            {mastery_by_topic.map(m => (
              <div key={m.topic} className="t5-spark-row">
                <span className="t5-spark-topic">{m.topic}</span>
                <ScoreSparkline quizzes={recent_quizzes} topic={m.topic} />
              </div>
            ))}
          </section>
        )}

        {/* Session history */}
        <section className="t5-sp-card">
          <h2 className="t5-sp-head">Recent Learning Time</h2>
          {sessions.length === 0
            ? <p className="t5-sp-faint">No learning time yet - it will appear here.</p>
            : (
              <div className="t5-sp-table-wrap">
                <table className="t5-sp-table">
                  <thead>
                    <tr>
                      {['When', 'Messages shared', 'Topics covered'].map(h => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((s) => (
                      <tr key={s.id}>
                        <td className="t5-sp-dim">{relativeTime(s.started_at)}</td>
                        <td>{s.message_count}</td>
                        <td className="t5-sp-dim t5-sp-topics">
                          {(() => { try { return JSON.parse(s.topics_covered || '[]').join(', ') || '—' } catch { return '—' } })()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </section>

        {/* Parent report card */}
        <section className="t5-sp-card">
          <h2 className="t5-sp-head">Report Card for Home</h2>
          <p className="t5-sp-report-sub">
            A one-page summary to share with parents — works on paper, no internet needed.
          </p>
          <div className="t5-sp-btn-row">
            <button
              type="button"
              onClick={handleDownloadCard}
              disabled={cardBusy}
              className="t5-sp-btn t5-sp-btn-primary"
              style={{ opacity: cardBusy ? 0.7 : 1 }}
            >
              {cardBusy ? 'Preparing…' : 'Download Report Card (PDF)'}
            </button>
            <button
              type="button"
              onClick={handleCopySms}
              disabled={smsBusy}
              className="t5-sp-btn t5-sp-btn-ghost"
            >
              {smsBusy ? 'Copying…' : 'Copy SMS Summary'}
            </button>
          </div>
          {cardError && <p className="t5-sp-err">{cardError}</p>}
          {smsText && (
            <pre className="t5-sp-sms">{smsText}</pre>
          )}
        </section>

        {/* AI Report */}
        <section className="t5-sp-card">
          <h2 className="t5-sp-head">Progress Story</h2>
          <div className="t5-sp-lang-row">
            <select
              value={reportLang}
              onChange={e => setReportLang(e.target.value)}
              className="t5-sp-select"
            >
              {[['en','English'],['ar','Arabic'],['fr','French'],['sw','Swahili'],['so','Somali'],['am','Amharic']].map(([code, label]) => (
                <option key={code} value={code}>{label}</option>
              ))}
            </select>
            <button
              onClick={handleGenerateReport}
              className="t5-sp-btn t5-sp-btn-primary"
              style={{
                background: streaming ? 'var(--color-danger)' : 'var(--button-primary)',
              }}
            >
              {streaming ? 'Stop for now' : 'Write the Progress Story'}
            </button>
          </div>
          {(reportText || streaming) && (
            <div className="t5-sp-story">
              <FormattedText text={reportText} fontSize={14} headingSize={16} color="var(--text-1)" />
              {streaming && <span className="t5-sp-story-live"><Spinner size={14} /></span>}
            </div>
          )}
        </section>

      </main>

      {/* Export Modal */}
      {exportOpen && (
        <div className="modal-backdrop" style={{ position: 'fixed', inset: 0, background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', zIndex: 9999, padding: 16 }}>
          <div className="modal-panel" style={{ background: 'var(--surface-page)', borderRadius: 'var(--radius-frame)', padding: 24, width: '100%', maxWidth: 420, boxShadow: '0 18px 48px var(--elev-overlay)', display: 'grid', gap: 'var(--space-4)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <div style={{ background: 'var(--accent-wash)', color: 'var(--button-primary)', padding: 10, borderRadius: 'var(--radius-frame)', display: 'inline-flex' }}>                <DownloadSimple size={20} weight="duotone" />
              </div>
              <div>
                <h3 className="t5-sp-modal-h3">Save This Learner's Profile</h3>
                <div className="t5-sp-modal-sub">{student.name}</div>
              </div>
            </div>
            <p className="t5-sp-modal-p">Type the learner's PIN to download a protected ZIP file.</p>
            <input
              value={exportPin}
              onChange={(e) => setExportPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              maxLength={4}
              inputMode="numeric"
              placeholder="0000"
              className="t5-sp-pin"
            />
            {exportError && <div className="t5-sp-modal-err">{exportError}</div>}
            <div className="t5-sp-modal-btns">
              <button type="button" onClick={() => { setExportOpen(false); setExportPin(''); setExportError('') }} className="t5-sp-modal-btn t5-sp-modal-btn-ghost">Not now</button>
              <button type="button" onClick={submitExport} disabled={exportBusy || !exportPin} className="t5-sp-modal-btn t5-sp-modal-btn-primary" style={{ opacity: exportBusy || !exportPin ? 0.7 : 1 }}>
                {exportBusy ? 'Saving...' : 'Download ZIP'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletePromptOpen && (
        <div className="modal-backdrop" style={{ position: 'fixed', inset: 0, background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', zIndex: 10000, padding: 16 }}>
          <div className="modal-panel" style={{ background: 'var(--surface-page)', borderRadius: 'var(--radius-frame)', padding: 24, width: '100%', maxWidth: 420, boxShadow: '0 18px 48px var(--elev-overlay)', display: 'grid', gap: 'var(--space-4)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <div style={{ background: 'var(--fail-wash)', color: 'var(--fail-text)', padding: 10, borderRadius: 'var(--radius-frame)', display: 'inline-flex' }}>                <WarningCircle size={20} weight="duotone" />
              </div>
              <div>
                <h3 className="t5-sp-modal-h3">Remove this learner's record?</h3>
                <div className="t5-sp-modal-sub">{student.name}</div>
              </div>
            </div>
            <p className="t5-sp-modal-p">Your ZIP is saved on this device. Would you like to remove this learner's record here as well?</p>
            {deletePromptError && <div className="t5-sp-modal-err">{deletePromptError}</div>}
            <div className="t5-sp-modal-btns">
              <button type="button" onClick={() => { setDeletePromptOpen(false); setDeletePromptError(''); navigate('/teacher?view=manage', { replace: true }); }} className="t5-sp-modal-btn t5-sp-modal-btn-ghost" disabled={deletePromptBusy}>Keep It</button>
              <button type="button" onClick={confirmDeleteAfterExport} disabled={deletePromptBusy} className="t5-sp-modal-btn t5-sp-modal-btn-primary" style={{ opacity: deletePromptBusy ? 0.7 : 1 }}>
                {deletePromptBusy ? 'Removing...' : 'Remove Record'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}