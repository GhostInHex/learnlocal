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
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontSize: '0.85rem' }}>
        <span style={{ color: 'var(--text-1)' }}>{topic}</span>
        <span style={{ color: 'var(--text-2)' }}>{Math.round(mastery * 100)}%</span>
      </div>
      <div style={{ height: 8, background: 'var(--border-strong)', borderRadius: 'var(--radius-inner)', overflow: 'hidden' }}>
        <div style={{
          height: '100%', width: `${mastery * 100}%`,
          background: col.bar, borderRadius: 'var(--radius-inner)', transition: 'width 0.5s',
        }} />
      </div>
      <div style={{ fontSize: '0.75rem', color: 'var(--text-3)', marginTop: 2 }}>{level}</div>
    </div>
  )
}

function ScoreSparkline({ quizzes, topic }) {
  const relevant = quizzes.filter(q => q.topic === topic).slice(0, 10).reverse()
  if (relevant.length === 0) return <span style={{ color: 'var(--text-3)', fontSize: '0.8rem' }}>Nothing yet</span>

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
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', maxWidth: '100%' }}>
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

  const sectionHead = { fontSize: '1rem', fontWeight: 500, color: 'var(--text-1)', marginBottom: 16, marginTop: 0 }
  const card = {
    background: 'var(--surface-page)',
    border: '1px solid var(--border-strong)',
    borderRadius: 'var(--radius-frame)',
    padding: 'var(--space-5) var(--space-4)',
    marginBottom: 24,
  }

  if (isLoading) return (
    <div style={{ minHeight: '100vh', background: 'var(--surface-canvas)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Spinner size={32} />
    </div>
  )

  if (error || !progress) return (
    <div style={{ minHeight: '100vh', background: 'var(--surface-canvas)', padding: 24, color: 'var(--color-danger)' }}>
      We could not load this learner's page just now. <Link to="/teacher">← Go back</Link>
    </div>
  )

  const { student, mastery_by_topic, recent_quizzes, sessions, level } = progress

  return (
    <div style={{ minHeight: '100vh', background: 'var(--surface-canvas)', color: 'var(--text-1)' }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

      <header style={{ padding: 'var(--space-4) var(--space-5)', borderBottom: '1px solid var(--border-strong)', background: 'var(--surface-page)', display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
        <Link to="/teacher" style={{ color: 'var(--text-2)', textDecoration: 'none', fontSize: '0.9rem', minHeight: 44, display: 'inline-flex', alignItems: 'center', paddingRight: 12 }}>
          ← Back to class home
        </Link>
        <span style={{ fontWeight: 500, fontSize: '1.05rem', flex: 1 }}>
          {student.name} — Learning progress
        </span>
        <button
          type="button"
          onClick={() => setExportOpen(true)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            padding: 'var(--space-2) var(--space-4)',
            minHeight: 40,
            background: 'var(--button-primary)',
            color: 'var(--text-inverse)',
            border: 'none',
            borderRadius: 'var(--radius-soft)',
            fontSize: '0.9rem',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          <DownloadSimple size={16} weight="bold" />
          Save Profile as a File
        </button>
        <MasteryBadge level={level} />
      </header>

      <main style={{ maxWidth: 860, margin: '0 auto', padding: 'var(--space-6) var(--space-4)' }}>

        {/* Summary strip */}
        <div style={{ display: 'flex', gap: 'var(--space-4)', marginBottom: 24, flexWrap: 'wrap' }}>
          {[
            ['Home language', student.language],
            ['Class level', student.grade_level],
            ['Age', student.age || '—'],
            ['Last here', relativeTime(student.last_active)],
            ['Topics explored', mastery_by_topic.length],
          ].map(([label, val]) => (
            <div key={label} style={{ ...card, padding: 'var(--space-4) var(--space-4)', marginBottom: 0, flex: 1, minWidth: 100, textAlign: 'center' }}>
              <div style={{ fontSize: '1.2rem', fontWeight: 500, color: 'var(--button-primary)' }}>{val}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-2)', marginTop: 2 }}>{label}</div>
            </div>
          ))}
        </div>

        {/* Mastery bars */}
        <section style={card}>
          <h2 style={sectionHead}>How Each Topic Is Growing</h2>
          {mastery_by_topic.length === 0
            ? <p style={{ color: 'var(--text-3)' }}>No topics checked yet - learning will show up here soon.</p>
            : mastery_by_topic.map(m => (
                <MasteryBar key={m.topic} topic={m.topic} mastery={m.mastery} level={m.level} />
              ))
          }
        </section>

        {/* Quiz score sparklines */}
        {mastery_by_topic.length > 0 && recent_quizzes.length > 0 && (
          <section style={card}>
            <h2 style={sectionHead}>Recent Practice Scores (last 10 for each topic)</h2>
            {mastery_by_topic.map(m => (
              <div key={m.topic} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)', marginBottom: 12 }}>
                <span style={{ width: 160, fontSize: '0.85rem', color: 'var(--text-2)', flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.topic}</span>
                <ScoreSparkline quizzes={recent_quizzes} topic={m.topic} />
              </div>
            ))}
          </section>
        )}

        {/* Session history */}
        <section style={card}>
          <h2 style={sectionHead}>Recent Learning Time</h2>
          {sessions.length === 0
            ? <p style={{ color: 'var(--text-3)' }}>No learning time yet - it will appear here.</p>
            : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-strong)' }}>
                      {['When', 'Messages shared', 'Topics covered'].map(h => (
                        <th key={h} style={{ padding: 'var(--space-2) var(--space-3)', textAlign: 'left', color: 'var(--text-2)', fontWeight: 500 }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((s, i) => (
                      <tr key={s.id} style={{ borderBottom: i < sessions.length - 1 ? '1px solid var(--border-strong)' : 'none' }}>
                        <td style={{ padding: 'var(--space-2) var(--space-3)', color: 'var(--text-2)' }}>{relativeTime(s.started_at)}</td>
                        <td style={{ padding: 'var(--space-2) var(--space-3)' }}>{s.message_count}</td>
                        <td style={{ padding: 'var(--space-2) var(--space-3)', color: 'var(--text-2)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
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
        <section style={card}>
          <h2 style={sectionHead}>Report Card for Home</h2>
          <p style={{ color: 'var(--text-2)', fontSize: '0.9rem', marginTop: 0 }}>
            A one-page summary to share with parents — works on paper, no internet needed.
          </p>
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleDownloadCard}
              disabled={cardBusy}
              style={{ padding: 'var(--space-2) var(--space-5)', minHeight: 40, background: 'var(--button-primary)', color: 'var(--text-inverse)', border: 'none', borderRadius: 'var(--radius-soft)', fontSize: '0.9rem', fontWeight: 500, cursor: 'pointer', opacity: cardBusy ? 0.7 : 1 }}
            >
              {cardBusy ? 'Preparing…' : 'Download Report Card (PDF)'}
            </button>
            <button
              type="button"
              onClick={handleCopySms}
              disabled={smsBusy}
              style={{ padding: 'var(--space-2) var(--space-5)', minHeight: 40, background: 'var(--surface-card)', color: 'var(--text-1)', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius-soft)', fontSize: '0.9rem', fontWeight: 500, cursor: 'pointer' }}
            >
              {smsBusy ? 'Copying…' : 'Copy SMS Summary'}
            </button>
          </div>
          {cardError && <p style={{ color: 'var(--color-danger)', fontSize: '0.85rem' }}>{cardError}</p>}
          {smsText && (
            <pre style={{ background: 'var(--surface-card)', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius-soft)', padding: 12, fontSize: '0.85rem', whiteSpace: 'pre-wrap', marginTop: 12 }}>{smsText}</pre>
          )}
        </section>

        {/* AI Report */}
        <section style={card}>
          <h2 style={sectionHead}>Progress Story</h2>
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              value={reportLang}
              onChange={e => setReportLang(e.target.value)}
              style={{ padding: 'var(--space-2) var(--space-3)', borderRadius: 'var(--radius-soft)', border: '1px solid var(--border-strong)', background: 'var(--surface-card)', color: 'var(--text-1)', fontSize: '0.9rem' }}
            >
              {[['en','English'],['ar','Arabic'],['fr','French'],['sw','Swahili'],['so','Somali'],['am','Amharic']].map(([code, label]) => (
                <option key={code} value={code}>{label}</option>
              ))}
            </select>
            <button
              onClick={handleGenerateReport}
              style={{
                padding: 'var(--space-2) var(--space-5)', minHeight: 40,
                background: streaming ? 'var(--color-danger)' : 'var(--button-primary)',
                color: 'var(--text-inverse)', border: 'none', borderRadius: 'var(--radius-soft)',
                fontSize: '0.9rem', fontWeight: 500, cursor: 'pointer',
              }}
            >
              {streaming ? 'Stop for now' : 'Write the Progress Story'}
            </button>
          </div>
          {(reportText || streaming) && (
            <div style={{
              background: 'var(--surface-card)',
              border: '1px solid var(--border-strong)',
              borderRadius: 'var(--radius-soft)',
              padding: 'var(--space-4)',
              fontSize: '0.9rem',
              lineHeight: 1.7,
              whiteSpace: 'normal',
              color: 'var(--text-1)',
              minHeight: 80,
            }}>
              <FormattedText text={reportText} fontSize={14} headingSize={16} color="var(--text-1)" />
              {streaming && <span style={{ display: 'inline-flex', marginLeft: 8, verticalAlign: 'middle' }}><Spinner size={14} /></span>}
            </div>
          )}
        </section>

      </main>

      {/* Export Modal */}
      {exportOpen && (
        <div className="modal-backdrop" style={{ position: 'fixed', inset: 0, background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', zIndex: 9999, padding: 16 }}>
          <div className="modal-panel" style={{ background: 'var(--surface-page)', borderRadius: 'var(--radius-frame)', padding: 24, width: '100%', maxWidth: 420, boxShadow: '0 18px 48px var(--elev-overlay)', display: 'grid', gap: 'var(--space-4)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <div style={{ background: 'var(--accent-wash)', color: 'var(--button-primary)', padding: 10, borderRadius: 'var(--radius-frame)', display: 'inline-flex' }}>
                <DownloadSimple size={20} weight="duotone" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Save This Learner's Profile</h3>
                <div style={{ color: 'var(--text-2)', fontSize: '0.85rem' }}>{student.name}</div>
              </div>
            </div>
            <p style={{ margin: 0, color: 'var(--text-2)', fontSize: '0.9rem' }}>Type the learner's PIN to download a protected ZIP file.</p>
            <input
              value={exportPin}
              onChange={(e) => setExportPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              maxLength={4}
              inputMode="numeric"
              placeholder="0000"
              style={{ border: '1px solid var(--border-strong)', borderRadius: 'var(--radius-soft)', padding: 'var(--space-2) var(--space-4)', fontSize: '1rem', fontWeight: 500, letterSpacing: 4, textAlign: 'center', background: 'var(--surface-card)', color: 'var(--text-1)' }}
            />
            {exportError && <div style={{ background: 'var(--warn-wash)', color: 'var(--warn-text)', borderRadius: 'var(--radius-frame)', padding: 10, fontSize: '0.85rem' }}>{exportError}</div>}
            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <button type="button" onClick={() => { setExportOpen(false); setExportPin(''); setExportError('') }} style={{ flex: 1, minHeight: 44, padding: 'var(--space-2) var(--space-4)', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius-soft)', background: 'var(--surface-card)', color: 'var(--text-1)', fontSize: '0.9rem', fontWeight: 500, cursor: 'pointer' }}>Not now</button>
              <button type="button" onClick={submitExport} disabled={exportBusy || !exportPin} style={{ flex: 1, minHeight: 44, padding: 'var(--space-2) var(--space-4)', borderRadius: 'var(--radius-soft)', border: 'none', background: 'var(--button-primary)', color: 'var(--text-inverse)', fontSize: '0.9rem', fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--space-2)', opacity: exportBusy || !exportPin ? 0.7 : 1 }}>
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
              <div style={{ background: 'var(--fail-wash)', color: 'var(--fail-text)', padding: 10, borderRadius: 'var(--radius-frame)', display: 'inline-flex' }}>
                <WarningCircle size={20} weight="duotone" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Remove this learner's record?</h3>
                <div style={{ color: 'var(--text-2)', fontSize: '0.85rem' }}>{student.name}</div>
              </div>
            </div>
            <p style={{ margin: 0, color: 'var(--text-2)', fontSize: '0.9rem' }}>Your ZIP is saved on this device. Would you like to remove this learner's record here as well?</p>
            {deletePromptError && <div style={{ background: 'var(--warn-wash)', color: 'var(--warn-text)', borderRadius: 'var(--radius-frame)', padding: 10, fontSize: '0.85rem' }}>{deletePromptError}</div>}
            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <button type="button" onClick={() => { setDeletePromptOpen(false); setDeletePromptError(''); navigate('/teacher?view=manage', { replace: true }); }} style={{ flex: 1, minHeight: 44, padding: 'var(--space-2) var(--space-4)', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius-soft)', background: 'var(--surface-card)', color: 'var(--text-1)', fontSize: '0.9rem', fontWeight: 500, cursor: 'pointer' }} disabled={deletePromptBusy}>Keep It</button>
              <button type="button" onClick={confirmDeleteAfterExport} disabled={deletePromptBusy} style={{ flex: 1, minHeight: 44, padding: 'var(--space-2) var(--space-4)', borderRadius: 'var(--radius-soft)', border: 'none', background: 'var(--button-primary)', color: 'var(--text-inverse)', fontSize: '0.9rem', fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: deletePromptBusy ? 0.7 : 1 }}>
                {deletePromptBusy ? 'Removing...' : 'Remove Record'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}