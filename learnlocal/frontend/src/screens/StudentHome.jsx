import { useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  BookOpen,
  CheckCircle,
  ChatsCircle,
  Flame,
  ListChecks,
  Play,
  Sparkle,
} from '@phosphor-icons/react'
import { getDailyPractice, getStudentProgress, getSubjects, listStudentQuizzes } from '../api/client'
import { QuizFlow } from './CoursePage'
import { ProductTour, useProductTour } from '../components/ProductTour'

const STUDENT_TOUR_STEPS = [
  {
    target: null,
    title: 'Welcome to your learning space',
    content: 'This is your home for learning. This short tour shows you where everything lives. Press Esc at any time to leave the tour.',
    placement: 'center',
  },
  {
    target: '[data-tour="student-learn"]',
    title: 'Learn',
    content: 'Everything lives on this one page now: your daily practice, your courses, your work, and how you are growing.',
    placement: 'right',
  },
  {
    target: '[data-tour="student-tools"]',
    title: 'Tools to help you',
    content: 'Study Help, Translate to Learn and Listen Live are here when you would like extra support, along with live quizzes with your class.',
    placement: 'right',
  },
  {
    target: '[data-tour="student-progress"]',
    title: 'See how you are growing',
    content: 'This band shows your subjects, your tasks, your understanding and your level. It grows a little more each time you learn.',
    placement: 'bottom',
  },
  {
    target: null,
    title: 'You are ready',
    content: 'Tap any card to begin. You can watch this tour again any time with the Replay tour button on this page.',
    placement: 'center',
  },
]

function SectionTitle({ children }) {
  return (
    <div
      style={{
        fontSize: '0.72rem',
        fontWeight: 500,
        letterSpacing: '0.09em',
        textTransform: 'uppercase',
        color: 'var(--text-2)',
        marginBottom: 4,
      }}
    >
      {children}
    </div>
  )
}

function SummaryCell({ label, value }) {
  return (
    <div style={{ background: 'var(--surface)', padding: 'var(--space-4) var(--space-4)' }}>
      <div
        style={{
          fontSize: '0.7rem',
          fontWeight: 500,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: 'var(--text-2)',
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 500,
          fontSize: '1.55rem',
          lineHeight: 1.15,
          marginTop: 4,
        }}
      >
        {value}
      </div>
    </div>
  )
}

function MasteryRow({ topic, value }) {
  const pct = Math.round(value * 100)
  return (
    <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
        <div style={{ fontWeight: 500 }}>{topic}</div>
        <div style={{ color: 'var(--text-2)', fontSize: '0.82rem' }}>{pct}%</div>
      </div>
      <div style={{ height: 8, borderRadius: 'var(--radius-soft)', background: 'var(--surface-selected)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: 'var(--accent)' }} />
      </div>
    </div>
  )
}

function QuizTile({ quiz, completed, score, onStart }) {
  return (
    <article className="surface-card" style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
      <span className="icon-only" style={{ width: 34, height: 34, flexShrink: 0 }}>
        {completed ? <CheckCircle size={18} weight="duotone" /> : <ListChecks size={18} weight="duotone" />}
      </span>
      <div style={{ flex: 1, minWidth: 140 }}>
        <div style={{ fontWeight: 500 }}>{quiz.title}</div>
        <div style={{ color: 'var(--text-2)', fontSize: '0.8rem' }}>
          {quiz.subject || 'All topics'} · {quiz.question_count ?? (quiz.questions?.length || 0)} questions to explore
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexShrink: 0 }}>
        {completed && (
          <span style={{ fontSize: '0.82rem', color: 'var(--success)', fontWeight: 500 }}>{score}%</span>
        )}
        <button
          onClick={onStart}
          style={{
            minHeight: 32, padding: '0 var(--space-4)', background: 'var(--button-primary)', color: 'var(--text-inverse)',
            border: 'none', borderRadius: 'var(--radius-soft)', fontWeight: 500,
            cursor: 'pointer', fontSize: '0.88rem',
            display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)',
          }}
        >
          <Play size={14} />
          <span>{completed ? 'Try Again' : 'Begin'}</span>
        </button>
      </div>
    </article>
  )
}

export default function StudentHome() {
  const { student, studentId } = useOutletContext()
  const queryClient = useQueryClient()
  const tour = useProductTour(STUDENT_TOUR_STEPS, {
    storageKey: 'learnlocal_tour_seen_student',
    autoStart: true,
    autoStartDelay: 900,
  })
  const [activeQuiz, setActiveQuiz] = useState(null)
  const { data: subjects = [] } = useQuery({ queryKey: ['subjects'], queryFn: getSubjects })
  const { data: progress } = useQuery({ queryKey: ['student-progress', studentId], queryFn: () => getStudentProgress(studentId) })
  const { data: quizzes = [] } = useQuery({
    queryKey: ['student-quizzes', studentId],
    queryFn: () => listStudentQuizzes(studentId),
    enabled: !!studentId,
  })
  const { data: daily } = useQuery({
    queryKey: ['daily-practice', studentId],
    queryFn: () => getDailyPractice(studentId),
    enabled: !!studentId,
    staleTime: 60000,
  })

  const masteryList = progress?.mastery_by_topic || []
  const masteryAvg = masteryList.length
    ? Math.round((masteryList.reduce((acc, item) => acc + item.mastery, 0) / masteryList.length) * 100)
    : null

  // ── My Work rows (same scoring as the assignments list) ──
  const attempts = progress?.recent_quizzes || []
  const rows = useMemo(
    () =>
      quizzes.map((quiz) => {
        const matching = attempts.filter(
          (a) => a.quiz_id === quiz.id || a.topic?.toLowerCase() === quiz.subject?.toLowerCase()
        )
        const summary = matching.find((a) => String(a.question_text || '').endsWith(':summary'))
        if (summary) {
          return { quiz, completed: true, score: Math.round((summary.score || 0) * 100) }
        }
        if (matching.length > 0) {
          const perQuestion = matching.filter((a) => !String(a.question_text || '').endsWith(':summary'))
          if (perQuestion.length > 0) {
            const correctCount = perQuestion.reduce((acc, a) => acc + (Number(a.correct) ? 1 : 0), 0)
            return { quiz, completed: true, score: Math.round((correctCount / perQuestion.length) * 100) }
          }
        }
        return { quiz, completed: false, score: null }
      }),
    [quizzes, attempts]
  )
  const pendingRows = rows.filter((r) => !r.completed)
  const doneRows = rows.filter((r) => r.completed)

  if (activeQuiz) {
    return (
      <section style={{ display: 'grid', gap: 'var(--space-3)' }}>
        <div className="surface-card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: 'var(--space-4) var(--space-4)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
            <button
              onClick={() => setActiveQuiz(null)}
              style={{ background: 'none', border: '1px solid var(--border)', color: 'var(--text-2)', borderRadius: 'var(--radius-soft)', padding: 'var(--space-2) var(--space-3)', cursor: 'pointer', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}
            >
              ← Back
            </button>
            <span style={{ fontWeight: 500 }}>{activeQuiz.title}</span>
          </div>
          <QuizFlow
            quiz={activeQuiz}
            studentId={studentId}
            onDone={() => {
              setActiveQuiz(null)
              queryClient.invalidateQueries({ queryKey: ['student-progress', studentId] })
            }}
          />
        </div>
      </section>
    )
  }

  const practiceQuestions = daily?.questions || []
  const weakTopics = daily?.weak_topics || []

  return (
    <section style={{ display: 'grid', gap: 'var(--space-8)' }}>
      <header style={{ display: 'grid', gap: 'var(--space-4)' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 'var(--space-4)',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div
              style={{
                fontSize: '0.72rem',
                fontWeight: 500,
                letterSpacing: '0.09em',
                textTransform: 'uppercase',
                color: 'var(--accent)',
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--space-2)',
              }}
            >
              <Sparkle size={14} weight="fill" />
              Your learning space
            </div>
            <h1 style={{ margin: 'var(--space-2) 0 var(--space-2)', fontSize: 20, lineHeight: 1.2, fontWeight: 500, color: 'var(--text-1)' }}>
              {student?.name || 'Learner'}
            </h1>
            <div style={{ color: 'var(--text-2)', fontSize: '0.92rem', maxWidth: 460 }}>
              Everything for today is right here - practise, courses, work, and how you are growing.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <button type="button" onClick={tour.start} className="pill-button" style={{ fontWeight: 500 }}>
              <Sparkle size={18} weight="duotone" />
              <span>Replay tour</span>
            </button>
            <Link to={`/session/${studentId}`} className="pill-button" style={{ fontWeight: 500 }}>
              <ChatsCircle size={18} weight="duotone" />
              <span>Ask the AI Tutor</span>
            </Link>
          </div>
        </div>
      </header>

      <div
        data-tour="student-progress"
        className="surface-card"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: 'var(--space-1)',
          background: 'var(--border)',
          overflow: 'hidden',
          padding: 0,
        }}
      >
        <SummaryCell label="My subjects" value={subjects.length} />
        <SummaryCell label="Tasks to do" value={pendingRows.length} />
        <SummaryCell label="Understanding" value={masteryAvg === null ? '—' : `${masteryAvg}%`} />
        <SummaryCell label="My level" value={progress?.level || '—'} />
      </div>

      {/* ── Today's Practice ── */}
      <div data-tour="student-learn">
        <SectionTitle>Today&apos;s Practice</SectionTitle>
        <div className="surface-card" style={{ padding: 16, display: 'grid', gap: 'var(--space-3)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <span className="icon-only" style={{ width: 44, height: 44, background: 'var(--surface-selected)', borderColor: 'transparent', color: 'var(--accent-strong)' }}>
              <Flame size={20} weight="duotone" />
            </span>
            <div style={{ flex: 1, minWidth: 160 }}>
              <div style={{ fontWeight: 500, fontSize: '0.98rem' }}>
                {daily ? `${practiceQuestions.length} questions picked for you` : 'Warming up your practice set…'}
              </div>
              <div style={{ color: 'var(--text-2)', fontSize: '0.83rem' }}>
                {daily?.streak_days > 0 ? `${daily.streak_days}-day streak — keep it going. ` : ''}
                {weakTopics.length > 0 ? `Focus today: ${weakTopics.slice(0, 2).join(', ')}.` : 'Fresh questions at your level.'}
              </div>
            </div>
            <Link to={`/student/${studentId}/practice`} className="pill-button primary" style={{ fontWeight: 500, flexShrink: 0 }}>
              <ListChecks size={18} weight="duotone" />
              <span>Start Practising</span>
            </Link>
          </div>
        </div>
      </div>

      {/* ── My Courses ── */}
      <div data-tour="student-courses">
        <SectionTitle>My Courses</SectionTitle>
        {subjects.length === 0 ? (
          <div style={{ color: 'var(--text-2)', fontSize: '0.88rem', paddingTop: 8 }}>
            Nothing here yet. Your teacher will add topics for you soon.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 'var(--space-2)' }}>
            {subjects.slice(0, 6).map((subject) => {
              const mastery = masteryList.find((item) => item.topic?.toLowerCase().includes(subject.toLowerCase()))?.mastery
              const percent = mastery === undefined ? null : Math.round(mastery * 100)
              return (
                <Link
                  key={subject}
                  to={`/student/${studentId}/course/${encodeURIComponent(subject)}`}
                  className="surface-card"
                  style={{ textDecoration: 'none', padding: 14, display: 'grid', gap: 'var(--space-2)' }}
                >
                  <span className="icon-only" style={{ width: 44, height: 44, background: 'var(--surface-selected)', borderColor: 'transparent', color: 'var(--accent-strong)' }}>
                    <BookOpen size={20} weight="duotone" />
                  </span>
                  <div style={{ fontWeight: 500 }}>{subject}</div>
                  <div style={{ color: 'var(--text-2)', fontSize: '0.82rem' }}>
                    {percent === null ? 'Ready when you are' : `${percent}% explored — tap to keep going`}
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>

      {/* ── My Progress + My Work side by side ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 'var(--space-6)', alignItems: 'start' }}>
      {/* ── My Progress (left) ── */}
      <div>
        <SectionTitle>My Progress</SectionTitle>
        <div className="surface-card" style={{ padding: 16, display: 'grid', gap: 'var(--space-2)' }}>
          {masteryList.length === 0 ? (
            <div style={{ color: 'var(--text-2)', fontSize: '0.88rem' }}>
              No progress to show yet — try a quiz and watch this grow.
            </div>
          ) : (
            masteryList.map((item) => (
              <MasteryRow key={item.topic} topic={item.topic} value={item.mastery} />
            ))
          )}
        </div>
      </div>

      <div>
        <SectionTitle>My Work</SectionTitle>
        {quizzes.length === 0 ? (
          <div style={{ color: 'var(--text-2)', fontSize: '0.88rem' }}>
            No tasks assigned yet — check back soon.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
            {pendingRows.map(({ quiz }) => (
              <QuizTile key={quiz.id} quiz={quiz} completed={false} score={null} onStart={() => setActiveQuiz(quiz)} />
            ))}
            {doneRows.length > 0 && (
              <details>
                <summary style={{ cursor: 'pointer', color: 'var(--text-2)', fontSize: '0.86rem', fontWeight: 500, padding: 'var(--space-2) 0' }}>
                  Finished ({doneRows.length}) — tap to look back
                </summary>
                <div style={{ display: 'grid', gap: 'var(--space-2)', marginTop: 8 }}>
                  {doneRows.map(({ quiz, score }) => (
                    <QuizTile key={quiz.id} quiz={quiz} completed score={score} onStart={() => setActiveQuiz(quiz)} />
                  ))}
                </div>
              </details>
            )}
          </div>
        )}
      </div>
      </div>

      <ProductTour {...tour.props} />
    </section>
  )
}