import { useEffect, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle, ClipboardText, FunnelSimple, ListChecks, Play, Timer, X } from '@phosphor-icons/react'
import { getStudentProgress, listStudentQuizzes } from '../api/client'
import { QuizFlow } from './CoursePage'
import Spinner from '../components/Spinner'

function QuizTile({ quiz, completed, score, onStart }) {
  return (
    <article className="surface-card t5-tile">
      <span className="icon-only t5-icon-sm-fixed">
        {completed ? <CheckCircle size={18} weight="duotone" /> : <ClipboardText size={18} weight="duotone" />}
      </span>
      <div className="t5-grow-lg">
        <div className="t5-name">{quiz.title}</div>
        <div className="t5-tile-sub">
          {quiz.subject || 'All topics'} · {quiz.question_count ?? (quiz.questions?.length ?? 0)} questions to explore
        </div>
      </div>
      <div className="t5-tile-side">
        {completed && (
          <span className="t5-tile-score">{score}%</span>
        )}
        <button
          onClick={onStart}
          className="t5-btn-primary-sm"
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
      <section className="t5-stack">
        <div className="surface-card t5-clip">
          <div className="t5-backbar">
            <button
                onClick={() => setActiveQuiz(null)}
              className="t5-backbtn"
            >
              <X size={14} /> Back
            </button>
              <span className="t5-backtitle">{activeQuiz.title}</span>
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
    <section className="t5-stack">
      <div className="surface-card t5-head t5-panel-soft">
        <h1 className="t5-title">
          <ListChecks size={22} weight="duotone" />
          <span>My Tasks</span>
        </h1>
        <div className="t5-sub">Choose one task and take it step by step - there is no rush.</div>
        <div className="tid-banner">Take a break anytime. We save your place for you.</div>
      </div>

      <div className="t5-filterbar">
        {[
          ['all', `Everything ${rows.length}`],
          ['pending', `To Do ${rows.filter((x) => !x.completed).length}`],
          ['done', `Finished ${rows.filter((x) => x.completed).length}`],
        ].map(([key, label]) => (
          <button
            key={key}
            className={`pill-button ${filter === key ? 't5-filter-on' : 't5-filter-off'}`}
            onClick={() => setFilter(key)}
          >
            <FunnelSimple size={16} weight="duotone" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="surface-card t5-loading-center">
          <Spinner />
        </div>
      ) : visible.length === 0 ? (
        <div className="surface-card t5-empty">
          <Timer size={30} weight="duotone" />
          <div className="t5-empty-icon">Nothing in this group right now. Try another group above.</div>
        </div>
      ) : (
        <div className="t5-list">
          {visible.map(({ quiz, completed, score }) => (
            <QuizTile key={quiz.id} quiz={quiz} completed={completed} score={score} onStart={() => setActiveQuiz(quiz)} />
          ))}
        </div>
      )}
    </section>
  )
}