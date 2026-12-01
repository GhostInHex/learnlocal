import { useState } from 'react'
import { useParams, useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  ArrowSquareOut,
  BookOpenText,
  CheckCircle,
  ClipboardText,
  FileText,
  Lightbulb,
  PencilSimpleLine,
  Play,
  X,
  XCircle,
} from '@phosphor-icons/react'
import { getMaterialsBySubject, getQuizzesBySubject, submitQuiz, getStudentProgress } from '../api/client'
import MaterialViewer from '../components/MaterialViewer'
import TtsButton from '../components/TtsButton'
import { useTTS } from '../hooks/useTTS'

function fileExt(path) {
  return (path || '').split('.').pop().toLowerCase()
}

function fileLabel(path) {
  const ext = fileExt(path)
  if (ext === 'pdf') return { label: 'PDF', bg: 'var(--hue-4-wash)', color: 'var(--hue-4-label)', border: 'var(--hue-4-line)' }
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return { label: 'Image', bg: 'var(--hue-5-wash)', color: 'var(--hue-5-label)', border: 'var(--hue-5-line)' }
  return { label: 'Text', bg: 'var(--hue-5-wash)', color: 'var(--hue-5-label)', border: 'var(--hue-5-line)' }
}

function TypeBadge({ path }) {
  const { label, bg, color, border } = fileLabel(path)
  return (
    <span style={{ padding: 'var(--space-0-5) var(--space-2)', borderRadius: 'var(--radius-inner)', fontSize: '0.7rem', fontWeight: 500, background: bg, color, border: `1px solid ${border}` }}>
      {label}
    </span>
  )
}

export function QuizFlow({ quiz, studentId, onDone, language = 'en' }) {
  const [idx, setIdx] = useState(0)
  const [sel, setSel] = useState(null)
  const [confirmed, setConfirmed] = useState(false)
  const [answers, setAnswers] = useState([])
  const [result, setResult] = useState(null)
  const questions = quiz.questions || []
  const question = questions[idx]

  function confirm() {
    if (!sel || confirmed) return
    setConfirmed(true)
  }

  function next() {
    const updatedAnswers = [...answers, { question_id: question.question, answer: sel, correct_answer: question.correct_answer }]
    setAnswers(updatedAnswers)
    if (idx + 1 < questions.length) {
      setIdx((i) => i + 1)
      setSel(null)
      setConfirmed(false)
      return
    }

    submitQuiz({ student_id: studentId, topic: quiz.subject || quiz.title, answers: updatedAnswers })
      .then((r) => setResult(r))
      .catch(() =>
        setResult({
          score: updatedAnswers.filter((x) => x.answer === x.correct_answer).length / questions.length,
          new_level: 'intermediate',
          mastery: 0.5,
        })
      )
  }

  if (result) {
    const pct = Math.round(result.score * 100)
    const color = pct >= 75 ? 'var(--color-success)' : pct >= 40 ? 'var(--button-primary)' : 'var(--text-2)'
    const message = pct === 100
      ? 'Wow, you knew every one - amazing work!'
      : pct >= 75
        ? 'Great work - you are really getting this!'
        : pct >= 40
          ? 'Nice effort - you are growing. Look back when you feel ready.'
          : 'Good try - rest a little, then come back when you are ready.'

    return (
      <div style={{ padding: 'var(--space-8) var(--space-4)', textAlign: 'center', maxWidth: 460, margin: '0 auto' }}>
        <div style={{ fontSize: '3rem', fontWeight: 500, color, marginBottom: 6 }}>{pct}%</div>
        <div style={{ color: 'var(--text-2)', marginBottom: 20 }}>{Math.round(result.score * questions.length)} of {questions.length} answered well</div>
        <div style={{ fontSize: '1rem', color: 'var(--text-1)', marginBottom: 24 }}>{message}</div>
        <button onClick={onDone} style={{ minHeight: 44, padding: 'var(--space-3) var(--space-8)', background: 'var(--button-primary)', color: 'var(--text-inverse)', border: 'none', borderRadius: 'var(--radius-soft)', fontWeight: 500, cursor: 'pointer', fontSize: '0.95rem' }}>
          Back to My Learning
        </button>
      </div>
    )
  }

  return (
    <div style={{ padding: 'var(--space-5) var(--space-4)', maxWidth: 560, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 20 }}>
        <span style={{ fontSize: '0.8rem', color: 'var(--text-2)', whiteSpace: 'nowrap' }}>{idx + 1} / {questions.length}</span>
        <div style={{ flex: 1, height: 4, background: 'var(--border-strong)', borderRadius: 'var(--radius-inner)', overflow: 'hidden' }}>
          <div style={{ height: '100%', background: 'var(--button-primary)', width: `${((idx + 1) / questions.length) * 100}%`, transition: 'width 0.3s' }} />
        </div>
      </div>

      <div style={{ background: 'var(--surface-card)', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius-frame)', padding: 'var(--space-4)', marginBottom: 14, display: 'flex', alignItems: 'flex-start', gap: 'var(--space-2)' }}>
        <div style={{ fontWeight: 500, lineHeight: 1.5, flex: 1 }}>{question.question}</div>
        <TtsButton text={question.question} language={language} panelId={`course-quiz-q-${idx}`} small />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', marginBottom: 16 }}>
        {(question.options || []).map((opt, i) => {
          let bg = 'var(--surface-page)'
          let border = 'var(--border-strong)'
          let color = 'var(--text-1)'
          let endIcon = null
          let endLabel = null

          if (confirmed) {
            if (opt === question.correct_answer) {
              bg = 'var(--hue-5-wash)'
              border = 'var(--hue-5-line)'
              color = 'var(--hue-5-label)'
              endIcon = <CheckCircle size={20} weight="bold" />
              endLabel = 'You got it'
            } else if (opt === sel) {
              bg = 'var(--hue-3-wash)'
              border = 'var(--button-primary)'
              color = 'var(--text-1)'
              endIcon = <XCircle size={20} weight="bold" />
              endLabel = 'Let\'s look again'
            }
          } else if (opt === sel) {
            border = 'var(--button-primary)'
            bg = 'var(--surface-card)'
          }

          return (
            <button
              key={i}
              onClick={() => !confirmed && setSel(opt)}
              style={{ padding: 'var(--space-3) var(--space-4)', textAlign: 'left', background: bg, border: `1px solid ${border}`, color, borderRadius: 'var(--radius-soft)', fontSize: '0.92rem', cursor: confirmed ? 'default' : 'pointer', transition: 'all 0.12s', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}
            >
              <span>{opt}</span>
              {endIcon ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: '0.85rem', fontWeight: 500 }}>
                  {endIcon}
                  <span>{endLabel}</span>
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {confirmed && question.explanation && (
        <div style={{ background: 'var(--surface-card)', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius-soft)', padding: 'var(--space-2) var(--space-4)', fontSize: '0.85rem', color: 'var(--text-2)', marginBottom: 14, lineHeight: 1.6, display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <Lightbulb size={15} />
          <span>{question.explanation}</span>
        </div>
      )}

      {!confirmed ? (
        <button onClick={confirm} disabled={!sel} style={{ minHeight: 44, width: '100%', padding: 'var(--space-3)', background: sel ? 'var(--button-primary)' : 'var(--text-3)', color: 'var(--text-inverse)', border: 'none', borderRadius: 'var(--radius-soft)', fontWeight: 500, cursor: sel ? 'pointer' : 'default', fontSize: '0.95rem' }}>
          Check My Answer
        </button>
      ) : (
        <button onClick={next} style={{ minHeight: 44, width: '100%', padding: 'var(--space-3)', background: 'var(--button-primary)', color: 'var(--text-inverse)', border: 'none', borderRadius: 'var(--radius-soft)', fontWeight: 500, cursor: 'pointer', fontSize: '0.95rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--space-2)' }}>
          <span>{idx + 1 < questions.length ? 'Next Question' : 'See How I Did'}</span>
          {idx + 1 < questions.length && <ArrowRight size={14} />}
        </button>
      )}
    </div>
  )
}

export default function CoursePage() {
  const { subject } = useParams()
  const { studentId, student } = useOutletContext()
  const decoded = decodeURIComponent(subject)
  const [tab, setTab] = useState('materials')
  const [viewing, setViewing] = useState(null)
  const [takingQuiz, setTakingQuiz] = useState(null)
  const courseTts = useTTS()
  const courseLanguage = student?.language || 'en'

  const { data: materials = [], isLoading: matLoad } = useQuery({ queryKey: ['materials', decoded], queryFn: () => getMaterialsBySubject(decoded) })
  const { data: quizzes = [], isLoading: quizLoad } = useQuery({ queryKey: ['subject-quizzes', decoded, studentId], queryFn: () => getQuizzesBySubject(decoded, studentId) })
  const { data: progress } = useQuery({ queryKey: ['student-progress', studentId], queryFn: () => getStudentProgress(studentId) })

  const subjectMastery = (progress?.mastery_by_topic || []).filter(
    m => m.topic?.toLowerCase().includes(decoded.toLowerCase()) || decoded.toLowerCase().includes(m.topic?.toLowerCase())
  )

  function relTime(iso) {
    if (!iso) return ''
    const diff = Date.now() - new Date(iso).getTime()
    if (diff < 86400000) return 'Today'
    if (diff < 604800000) return Math.floor(diff / 86400000) + 'd ago'
    return Math.floor(diff / 604800000) + 'w ago'
  }

  return (
    <div style={{ padding: 'var(--space-6) var(--space-5)', maxWidth: 900, margin: '0 auto' }}>
      {viewing && <MaterialViewer material={viewing} onClose={() => setViewing(null)} language={courseLanguage} />}

      <div className="surface-card" style={{ padding: 20, marginBottom: 20 }}>
<div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-2)', marginBottom: 6 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)', flex: 1 }}>
            <BookOpenText size={22} weight="duotone" />
            <h1 style={{ fontSize: 20, lineHeight: 24, fontWeight: 500, margin: 0 }}>{decoded}</h1>
          </div>
          <TtsButton text={decoded} language={courseLanguage} panelId="course-title" small />
        </div>
        </div>
        <p style={{ color: 'var(--text-2)', fontSize: '0.88rem', margin: '0 0 var(--space-3)' }}>
          {materials.length} reading{materials.length !== 1 ? 's' : ''} and {quizzes.length} practice quiz{quizzes.length !== 1 ? 'zes' : ''} waiting for you
        </p>
        {subjectMastery.length > 0 ? (
          <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
            {subjectMastery.map(m => {
              const pct = Math.round(m.mastery * 100)
              const bar = m.mastery < 0.40 ? 'var(--warn-mark)' : m.mastery < 0.75 ? 'var(--warn-mark)' : 'var(--hue-5-mark)'
              return (
                <div key={m.topic}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: 3 }}>
                    <span style={{ color: 'var(--text-2)' }}>{m.topic}</span>
                    <span style={{ fontWeight: 500, color: bar }}>{pct}%</span>
                  </div>
                  <div style={{ height: 6, background: 'var(--border-strong)', borderRadius: 'var(--radius-inner)', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: bar, borderRadius: 'var(--radius-inner)', transition: 'width 0.4s' }} />
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div style={{ fontSize: '0.82rem', color: 'var(--text-3)' }}>You have not started here yet - begin anytime you like.</div>
        )}
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 18, flexWrap: 'wrap' }}>
        <button onClick={() => { setTab('materials'); setTakingQuiz(null) }} style={{ minHeight: 32, padding: 'var(--space-2) var(--space-4)', borderRadius: 'var(--radius-soft)', fontWeight: 500, background: tab === 'materials' ? 'var(--button-primary)' : 'transparent', color: tab === 'materials' ? 'var(--text-inverse)' : 'var(--text-2)', border: tab === 'materials' ? 'none' : '1px solid var(--border-strong)', cursor: 'pointer', fontSize: '0.88rem', display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <FileText size={16} />
          <span>Read & Learn {!matLoad && `(${materials.length})`}</span>
        </button>
        <button onClick={() => { setTab('quizzes'); setTakingQuiz(null) }} style={{ minHeight: 32, padding: 'var(--space-2) var(--space-4)', borderRadius: 'var(--radius-soft)', fontWeight: 500, background: tab === 'quizzes' ? 'var(--button-primary)' : 'transparent', color: tab === 'quizzes' ? 'var(--text-inverse)' : 'var(--text-2)', border: tab === 'quizzes' ? 'none' : '1px solid var(--border-strong)', cursor: 'pointer', fontSize: '0.88rem', display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <PencilSimpleLine size={16} />
          <span>Practice Quizzes {!quizLoad && `(${quizzes.length})`}</span>
        </button>
      </div>

      {tab === 'materials' && (
        matLoad ? (
          <p style={{ color: 'var(--text-2)' }}>Getting things ready...</p>
        ) : materials.length === 0 ? (
          <div className="surface-card" style={{ padding: 'var(--space-10)', textAlign: 'center', color: 'var(--text-2)' }}>
            <FileText size={34} />
            <div style={{ marginTop: 8 }}>No readings here yet - your teacher will add some soon.</div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 'var(--space-3)' }}>
            {materials.map((m) => (
              <div key={m.id} className="surface-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-2)' }}>
                  <span style={{ fontWeight: 500, fontSize: '0.92rem', flex: 1, lineHeight: 1.4 }}>{m.title}</span>
                  <TypeBadge path={m.file_path} />
                  <TtsButton text={m.title} language={courseLanguage} panelId={`course-material-${m.id}`} small />
                </div>
                {m.faiss_indexed ? <span style={{ fontSize: '0.72rem', color: 'var(--color-success)', display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}><CheckCircle size={13} />Ready to explore with help</span> : null}
                <span style={{ fontSize: '0.74rem', color: 'var(--text-3)' }}>{relTime(m.created_at)}</span>
                <button onClick={() => setViewing(m)} style={{ padding: 'var(--space-2)', background: 'var(--button-primary)', color: 'var(--text-inverse)', border: 'none', borderRadius: 'var(--radius-soft)', fontWeight: 500, cursor: 'pointer', fontSize: '0.88rem', marginTop: 'auto', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--space-2)' }}>
                  <ArrowSquareOut size={14} />
                  <span>Open</span>
                </button>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'quizzes' && (
        takingQuiz ? (
          <div className="surface-card" style={{ overflow: 'hidden' }}>
            <div style={{ padding: 'var(--space-4) var(--space-4)', borderBottom: '1px solid var(--border-strong)', display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
              <button onClick={() => setTakingQuiz(null)} style={{ background: 'none', border: '1px solid var(--border-strong)', color: 'var(--text-2)', borderRadius: 'var(--radius-soft)', padding: 'var(--space-2) var(--space-3)', cursor: 'pointer', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <X size={14} />
                <span>Back</span>
              </button>
              <span style={{ fontWeight: 500, flex: 1 }}>{takingQuiz.title}</span>
              <TtsButton text={takingQuiz.title} language={courseLanguage} panelId={`course-quiz-title-${takingQuiz.id}`} small />
            </div>
            <QuizFlow quiz={takingQuiz} studentId={studentId} onDone={() => setTakingQuiz(null)} language={courseLanguage} />
          </div>
        ) : quizLoad ? (
          <p style={{ color: 'var(--text-2)' }}>Getting things ready...</p>
        ) : quizzes.length === 0 ? (
          <div className="surface-card" style={{ padding: 'var(--space-10)', textAlign: 'center', color: 'var(--text-2)' }}>
            <ClipboardText size={34} />
            <div style={{ marginTop: 8 }}>No practice here yet - check back soon for something new.</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {quizzes.map((q) => (
              <div key={q.id} className="surface-card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
                <PencilSimpleLine size={20} />
                <div style={{ flex: 1, minWidth: 140 }}>
                  <div style={{ fontWeight: 500, marginBottom: 2 }}>{q.title}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-2)' }}>
                    {q.question_count} question{q.question_count !== 1 ? 's' : ''} · {q.assigned_to === 'all' ? 'For everyone' : 'Just for you'}
                  </div>
                </div>
                <TtsButton text={q.title} language={courseLanguage} panelId={`course-quiz-list-${q.id}`} small />
                <button onClick={() => setTakingQuiz(q)} style={{ padding: 'var(--space-2) var(--space-4)', background: 'var(--button-primary)', color: 'var(--text-inverse)', border: 'none', borderRadius: 'var(--radius-soft)', fontWeight: 500, cursor: 'pointer', fontSize: '0.88rem', flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                  <Play size={14} />
                  <span>Start Practice</span>
                </button>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  )
}