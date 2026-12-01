import { useEffect, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle, ClipboardText, FunnelSimple, ListChecks, Play, Timer, X } from '@phosphor-icons/react'
import { getStudentProgress, listStudentQuizzes } from '../api/client'
import { QuizFlow } from './CoursePage'
import Spinner from '../components/Spinner'

function QuizTile({ quiz, completed, score, onStart }) {
  return (
    <article className="surface-card" style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
      <span className="icon-only" style={{ width: 34, height: 34, flexShrink: 0 }}>
        {completed ? <CheckCircle size={18} weight="duotone" /> : <ClipboardText size={18} weight="duotone" />}
      </span>
      <div style={{ flex: 1, minWidth: 140 }}>
        <div style={{ fontWeight: 500 }}>{quiz.title}</div>
        <div style={{ color: 'var(--text-2)', fontSize: '0.8rem' }}>
          {quiz.subject || 'All topics'} · {quiz.question_count ?? (quiz.questions?.length ?? 0)} questions to explore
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

export default function AssignmentsPage() {
  const { studentId } = useOutletContext()
  const [filter, setFilter] = useState('all')
  const [activeQuiz, setActiveQuiz] = useState(null)
  const queryClient = useQueryClient()

  const { data: quizzes = [], isLoading } = useQuery({
    queryKey: ['student-quizzes', studentId],
    queryFn: () => listStudentQuizzes(studentId),
    enabled: !!studentId,
  })
  const { data: progress } = useQuery({
    queryKey: ['student-progress', studentId],
    queryFn: () => getStudentProgress(studentId),
    refetchOnMount: 'always',
  })

  useEffect(() => {
    if (!activeQuiz) {
      queryClient.invalidateQueries({ queryKey: ['student-progress', studentId] })
    }
  }, [activeQuiz, queryClient, studentId])

  const attempts = progress?.recent_quizzes || []

  const rows = useMemo(
    () =>
      quizzes.map((quiz) => {
        const matching = attempts.filter(
          (a) => a.quiz_id === quiz.id || a.topic?.toLowerCase() === quiz.subject?.toLowerCase()
        )

        const summary = matching.find((a) => String(a.question_text || '').endsWith(':summary'))
        if (summary) {
          return {
            quiz,
            completed: true,
            score: Math.round((summary.score || 0) * 100),
          }
        }

        if (matching.length > 0) {
          const perQuestion = matching.filter((a) => !String(a.question_text || '').endsWith(':summary'))
          if (perQuestion.length > 0) {
            const correctCount = perQuestion.reduce((acc, a) => acc + (Number(a.correct) ? 1 : 0), 0)
            const score = Math.round((correctCount / perQuestion.length) * 100)
            return { quiz, completed: true, score }
          }
        }

        return { quiz, completed: false, score: null }
      }),
    [quizzes, attempts]
  )

  const visible = rows.filter((item) => {
    if (filter === 'done') return item.completed
    if (filter === 'pending') return !item.completed
    return true
  })

  if (activeQuiz) {
    return (
      <section style={{ display: 'grid', gap: 'var(--space-3)' }}>
        <div className="surface-card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: 'var(--space-4) var(--space-4)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
            <button
                onClick={() => setActiveQuiz(null)}
              style={{ background: 'none', border: '1px solid var(--border)', color: 'var(--text-2)', borderRadius: 'var(--radius-soft)', padding: 'var(--space-2) var(--space-3)', cursor: 'pointer', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}
            >
              <X size={14} /> Back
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

  return (
    <section style={{ display: 'grid', gap: 'var(--space-3)' }}>
      <div className="surface-card" style={{ padding: 16, display: 'grid', gap: 'var(--space-2)' }}>
        <h1 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 20, lineHeight: 1.2, fontWeight: 500 }}>
          <ListChecks size={22} weight="duotone" />
          <span>My Tasks</span>
        </h1>
        <div style={{ color: 'var(--text-2)', fontSize: '0.84rem' }}>Choose one task and take it step by step - there is no rush.</div>
        <div className="tid-banner">Take a break anytime. We save your place for you.</div>
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
        {[
          ['all', `Everything ${rows.length}`],
          ['pending', `To Do ${rows.filter((x) => !x.completed).length}`],
          ['done', `Finished ${rows.filter((x) => x.completed).length}`],
        ].map(([key, label]) => (
          <button
            key={key}
            className="pill-button"
            onClick={() => setFilter(key)}
            style={{
              background: filter === key ? 'var(--surface-selected)' : 'var(--surface)',
              borderColor: filter === key ? 'var(--accent)' : 'var(--border)',
              fontWeight: 500,
            }}
          >
            <FunnelSimple size={16} weight="duotone" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="surface-card" style={{ padding: 24, display: 'flex', justifyContent: 'center' }}>
          <Spinner />
        </div>
      ) : visible.length === 0 ? (
        <div className="surface-card" style={{ padding: 24, color: 'var(--text-2)', textAlign: 'center' }}>
          <Timer size={30} weight="duotone" />
          <div style={{ marginTop: 8 }}>Nothing in this group right now. Try another group above.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
          {visible.map(({ quiz, completed, score }) => (
            <QuizTile key={quiz.id} quiz={quiz} completed={completed} score={score} onStart={() => setActiveQuiz(quiz)} />
          ))}
        </div>
      )}
    </section>
  )
}