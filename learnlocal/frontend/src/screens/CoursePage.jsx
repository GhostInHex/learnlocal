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
    <span className="t5-badge" style={{ background: bg, color, border: `1px solid ${border}` }}>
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
      <div className="t5-result">
        <div className="t5-result-pct" style={{ color }}>{pct}%</div>
        <div className="t5-result-sub">{Math.round(result.score * questions.length)} of {questions.length} answered well</div>
        <div className="t5-result-msg">{message}</div>
        <button onClick={onDone} className="t5-btn-back">
          Back to My Learning
        </button>
      </div>
    )
  }

  return (
    <div className="t5-quiz">
      <div className="t5-quiz-progress">
        <span className="t5-quiz-count">{idx + 1} / {questions.length}</span>
        <div className="t5-quiz-track">
          <div className="t5-quiz-fill" style={{ width: `${((idx + 1) / questions.length) * 100}%` }} />
        </div>
      </div>

      <div className="t5-question">
        {question.question}
        <TtsButton text={question.question} language={language} panelId={`course-quiz-q-${idx}`} small />
      </div>

      <div className="t5-options">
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
              className="t5-option"
              style={{ background: bg, border: `1px solid ${border}`, color, cursor: confirmed ? 'default' : 'pointer' }}
            >
              <span>{opt}</span>
              {endIcon ? (
                <span className="t5-option-end">
                  {endIcon}
                  <span>{endLabel}</span>
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {confirmed && question.explanation && (
        <div className="t5-explain">
          <Lightbulb size={15} />
          <span>{question.explanation}</span>
        </div>
      )}

      {!confirmed ? (
        <button onClick={confirm} disabled={!sel} className="t5-quiz-btn" style={{ background: sel ? 'var(--button-primary)' : 'var(--text-3)', color: 'var(--text-inverse)', cursor: sel ? 'pointer' : 'default' }}>
          Check My Answer
        </button>
      ) : (
        <button onClick={next} className="t5-quiz-btn t5-quiz-btn-next" style={{ background: 'var(--button-primary)', color: 'var(--text-inverse)', cursor: 'pointer' }}>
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
    <div className="t5-course">
      {viewing && <MaterialViewer material={viewing} onClose={() => setViewing(null)} language={courseLanguage} />}

      <div className="surface-card t5-course-head">
        <div className="t5-course-title-row">
          <BookOpenText size={22} weight="duotone" />
          <h1 className="t5-course-h1">{decoded}</h1>
          <TtsButton text={decoded} language={courseLanguage} panelId="course-title" small />
        </div>
        <p className="t5-course-count">
          {materials.length} reading{materials.length !== 1 ? 's' : ''} and {quizzes.length} practice quiz{quizzes.length !== 1 ? 'zes' : ''} waiting for you
        </p>
        {subjectMastery.length > 0 ? (
          <div className="t5-mastery-list">
            {subjectMastery.map(m => {
              const pct = Math.round(m.mastery * 100)
              const bar = m.mastery < 0.40 ? 'var(--warn-mark)' : m.mastery < 0.75 ? 'var(--warn-mark)' : 'var(--hue-5-mark)'
              return (
                <div key={m.topic}>
                  <div className="t5-mrow-top">
                    <span className="t5-mrow-topic">{m.topic}</span>
                    <span className="t5-mrow-pct" style={{ color: bar }}>{pct}%</span>
                  </div>
                  <div className="t5-track">
                    <div className="t5-track-fill" style={{ width: `${pct}%`, background: bar }} />
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="t5-faint-line">You have not started here yet - begin anytime you like.</div>
        )}
      </div>

      <div className="t5-tabs">
        <button onClick={() => { setTab('materials'); setTakingQuiz(null) }} className={`t5-tab ${tab === 'materials' ? 't5-tab-on' : 't5-tab-off'}`}>
          <FileText size={16} />
          <span>Read & Learn {!matLoad && `(${materials.length})`}</span>
        </button>
        <button onClick={() => { setTab('quizzes'); setTakingQuiz(null) }} className={`t5-tab ${tab === 'quizzes' ? 't5-tab-on' : 't5-tab-off'}`}>
          <PencilSimpleLine size={16} />
          <span>Practice Quizzes {!quizLoad && `(${quizzes.length})`}</span>
        </button>
      </div>

      {tab === 'materials' && (
        matLoad ? (
          <p className="t5-muted-line">Getting things ready...</p>
        ) : materials.length === 0 ? (
          <div className="surface-card t5-empty t5-empty-roomy">
            <FileText size={34} />
            <div className="t5-empty-icon">No readings here yet - your teacher will add some soon.</div>
          </div>
        ) : (
          <div className="t5-grid-materials">
            {materials.map((m) => (
              <div key={m.id} className="surface-card t5-material-card">
                <div className="t5-material-top">
                  <span className="t5-material-title">{m.title}</span>
                  <TypeBadge path={m.file_path} />
                  <TtsButton text={m.title} language={courseLanguage} panelId={`course-material-${m.id}`} small />
                </div>
                {m.faiss_indexed ? <span className="t5-material-ready"><CheckCircle size={13} />Ready to explore with help</span> : null}
                <span className="t5-material-time">{relTime(m.created_at)}</span>
                <button onClick={() => setViewing(m)} className="t5-btn-open">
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
          <div className="surface-card t5-clip">
            <div className="t5-backbar-strong">
              <button onClick={() => setTakingQuiz(null)} className="t5-backbtn-strong">
                <X size={14} />
                <span>Back</span>
              </button>
              <span className="t5-backtitle">{takingQuiz.title}</span>
              <TtsButton text={takingQuiz.title} language={courseLanguage} panelId={`course-quiz-title-${takingQuiz.id}`} small />
            </div>
            <QuizFlow quiz={takingQuiz} studentId={studentId} onDone={() => setTakingQuiz(null)} language={courseLanguage} />
          </div>
        ) : quizLoad ? (
          <p className="t5-muted-line">Getting things ready...</p>
        ) : quizzes.length === 0 ? (
          <div className="surface-card t5-empty t5-empty-roomy">
            <ClipboardText size={34} />
            <div className="t5-empty-icon">No practice here yet - check back soon for something new.</div>
          </div>
        ) : (
          <div className="t5-quiz-rows">
            {quizzes.map((q) => (
              <div key={q.id} className="surface-card t5-quiz-row">
                <PencilSimpleLine size={20} />
                <div className="t5-quiz-row-main">
                  <div className="t5-quiz-row-title">{q.title}</div>
                  <div className="t5-quiz-row-sub">
                    {q.question_count} question{q.question_count !== 1 ? 's' : ''} · {q.assigned_to === 'all' ? 'For everyone' : 'Just for you'}
                  </div>
                </div>
                <TtsButton text={q.title} language={courseLanguage} panelId={`course-quiz-list-${q.id}`} small />
                <button onClick={() => setTakingQuiz(q)} className="t5-btn-start">                  <Play size={14} />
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