import { useEffect, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, ClipboardList, Funnel, ListChecks, Play, Timer, X } from 'lucide-react'
import { getStudentProgress, listStudentQuizzes } from '../api/client'
import { QuizFlow } from './CoursePage'
import Spinner from '../components/Spinner'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'

function QuizTile({ quiz, completed, score, onStart }) {
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-3.5 p-3.5">
        <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[var(--radius-md)] border bg-muted text-muted-foreground">
          {completed ? <CircleCheck className="h-[18px] w-[18px]" /> : <ClipboardList className="h-[18px] w-[18px]" />}
        </span>
        <div className="min-w-[140px] flex-1">
          <div className="font-bold">{quiz.title}</div>
          <div className="text-[0.8rem] text-muted-foreground">
            {quiz.subject || 'All topics'} · {quiz.question_count ?? (quiz.questions?.length ?? 0)} questions to explore
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {completed && (
            <span className="text-[0.82rem] font-bold text-[hsl(var(--success))]">{score}%</span>
          )}
          <Button onClick={onStart} className="gap-2 px-[18px] py-[9px] text-[0.88rem] font-semibold">
            <Play className="h-3.5 w-3.5" />
            <span>{completed ? 'Try Again' : 'Begin'}</span>
          </Button>
        </div>
      </CardContent>
    </Card>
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
      <section className="grid gap-3">
        <Card className="overflow-hidden p-0">
          <div className="flex items-center gap-3 border-b px-4 py-3.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActiveQuiz(null)}
              className="gap-1.5 text-[0.85rem] text-muted-foreground"
            >
              <X className="h-3.5 w-3.5" /> Back
            </Button>
              <span className="font-bold">{activeQuiz.title}</span>
          </div>
            <QuizFlow
              quiz={activeQuiz}
              studentId={studentId}
              onDone={() => {
                setActiveQuiz(null)
                queryClient.invalidateQueries({ queryKey: ['student-progress', studentId] })
              }}
            />
        </Card>
      </section>
    )
  }

  return (
    <section className="grid gap-3">
      <Card>
        <CardContent className="grid gap-2 p-4">
          <h1 className="m-0 inline-flex items-center gap-2 text-[1.2rem]">
            <ListChecks className="h-[22px] w-[22px]" />
            <span>My Tasks</span>
          </h1>
          <div className="text-[0.84rem] text-muted-foreground">Choose one task and take it step by step - there is no rush.</div>
          <div className="rounded-xl border bg-accent px-3 py-2.5 text-[0.86rem] text-foreground">Take a break anytime. We save your place for you.</div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        {[
          ['all', `Everything ${rows.length}`],
          ['pending', `To Do ${rows.filter((x) => !x.completed).length}`],
          ['done', `Finished ${rows.filter((x) => x.completed).length}`],
        ].map(([key, label]) => (
          <Button
            key={key}
            variant={filter === key ? 'default' : 'outline'}
            onClick={() => setFilter(key)}
            className="gap-2 rounded-full font-bold"
          >
            <Funnel className="h-4 w-4" />
            <span>{label}</span>
          </Button>
        ))}
      </div>

      {isLoading ? (
        <Card><CardContent className="flex justify-center p-6">
          <Spinner />
        </CardContent></Card>
      ) : visible.length === 0 ? (
        <Card><CardContent className="p-6 text-center text-muted-foreground">
          <Timer className="mx-auto h-[30px] w-[30px]" />
          <div className="mt-2">Nothing in this group right now. Try another group above.</div>
        </CardContent></Card>
      ) : (
        <div className="grid gap-2">
          {visible.map(({ quiz, completed, score }) => (
            <QuizTile key={quiz.id} quiz={quiz} completed={completed} score={score} onStart={() => setActiveQuiz(quiz)} />
          ))}
        </div>
      )}
    </section>
  )
}
