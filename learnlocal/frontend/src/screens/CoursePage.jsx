import { useState } from 'react'
import { useParams, useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenText,
  CircleCheck,
  CircleX,
  ClipboardList,
  FileText,
  Lightbulb,
  PencilLine,
  Play,
  X,
} from 'lucide-react'
import { getMaterialsBySubject, getQuizzesBySubject, submitQuiz, getStudentProgress } from '../api/client'
import MaterialViewer from '../components/MaterialViewer'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Progress } from '../components/ui/progress'
import { cn } from '../lib/utils'

function fileExt(path) {
  return (path || '').split('.').pop().toLowerCase()
}

function fileLabel(path) {
  const ext = fileExt(path)
  if (ext === 'pdf') return { label: 'PDF', bg: '#f6e2d3', color: '#9a4523', border: '#dfae8f' }
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return { label: 'Image', bg: '#e6ecd9', color: '#4f7d4a', border: '#b3c69c' }
  return { label: 'Text', bg: '#e6ecd9', color: '#4f7d4a', border: '#b3c69c' }
}

function TypeBadge({ path }) {
  const { label, bg, color, border } = fileLabel(path)
  return (
    <Badge variant="outline" className="shrink-0 rounded-[var(--radius-sm)] text-[0.7rem] font-bold" style={{ background: bg, color, borderColor: border }}>
      {label}
    </Badge>
  )
}

export function QuizFlow({ quiz, studentId, onDone }) {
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
    const color = pct >= 75 ? 'hsl(var(--success))' : pct >= 40 ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))'
    const message = pct === 100
      ? 'Wow, you knew every one - amazing work!'
      : pct >= 75
        ? 'Great work - you are really getting this!'
        : pct >= 40
          ? 'Nice effort - you are growing. Look back when you feel ready.'
          : 'Good try - rest a little, then come back when you are ready.'

    return (
      <div className="mx-auto max-w-[460px] px-4 py-7 text-center">
        <div className="mb-1.5 text-[3rem] font-extrabold" style={{ color }}>{pct}%</div>
        <div className="mb-5 text-muted-foreground">{Math.round(result.score * questions.length)} of {questions.length} answered well</div>
        <div className="mb-6 text-base text-foreground">{message}</div>
        <Button onClick={onDone} className="px-7 py-3 text-[0.95rem] font-semibold">
          Back to My Learning
        </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[560px] px-4 py-5">
      <div className="mb-5 flex items-center gap-2.5">
        <span className="whitespace-nowrap text-[0.8rem] text-muted-foreground">{idx + 1} / {questions.length}</span>
        <Progress value={((idx + 1) / questions.length) * 100} className="h-1 flex-1" />
      </div>

      <Card className="mb-3.5 bg-muted font-semibold leading-relaxed">
        <CardContent className="p-[18px]">
          {question.question}
        </CardContent>
      </Card>

      <div className="mb-4 flex flex-col gap-2">
        {(question.options || []).map((opt, i) => {
          let cls = 'border-border bg-card text-foreground'
          let endIcon = null
          let endLabel = null

          if (confirmed) {
            if (opt === question.correct_answer) {
              cls = 'border-[#2c9b7d] bg-[#0f2c23] text-[#7ddfbf]'
              endIcon = <CircleCheck className="h-5 w-5" />
              endLabel = 'You got it'
            } else if (opt === sel) {
              cls = 'border-primary bg-accent text-foreground'
              endIcon = <CircleX className="h-5 w-5" />
              endLabel = 'Let\'s look again'
            }
          } else if (opt === sel) {
            cls = 'border-primary bg-muted text-foreground'
          }

          return (
            <Button
              key={i}
              onClick={() => !confirmed && setSel(opt)}
              variant="outline"
              disabled={confirmed}
              className={cn('h-auto min-h-[48px] justify-between whitespace-normal border-2 px-3.5 py-3 text-left text-[0.92rem] font-normal', cls)}
            >
              <span>{opt}</span>
              {endIcon ? (
                <span className="inline-flex items-center gap-1.5 text-[0.85rem] font-bold">
                  {endIcon}
                  <span>{endLabel}</span>
                </span>
              ) : null}
            </Button>
          )
        })}
      </div>

      {confirmed && question.explanation && (
        <div className="mb-3.5 flex items-center gap-2 rounded-[var(--radius-md)] border bg-muted px-3.5 py-2.5 text-[0.85rem] leading-relaxed text-muted-foreground">
          <Lightbulb className="h-[15px] w-[15px] shrink-0" />
          <span>{question.explanation}</span>
        </div>
      )}

      {!confirmed ? (
        <Button onClick={confirm} disabled={!sel} className="w-full p-3 text-[0.95rem] font-semibold">
          Check My Answer
        </Button>
      ) : (
        <Button onClick={next} className="inline-flex w-full items-center justify-center gap-2 p-3 text-[0.95rem] font-semibold">
          <span>{idx + 1 < questions.length ? 'Next Question' : 'See How I Did'}</span>
          {idx + 1 < questions.length && <ArrowRight className="h-3.5 w-3.5" />}
        </Button>
      )}
    </div>
  )
}

export default function CoursePage() {
  const { subject } = useParams()
  const { studentId } = useOutletContext()
  const decoded = decodeURIComponent(subject)
  const [tab, setTab] = useState('materials')
  const [viewing, setViewing] = useState(null)
  const [takingQuiz, setTakingQuiz] = useState(null)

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
    <div className="mx-auto max-w-[900px] px-5 py-6">
      {viewing && <MaterialViewer material={viewing} onClose={() => setViewing(null)} />}

      <Card className="mb-5">
        <CardContent className="p-5">
          <div className="mb-1.5 inline-flex items-center gap-2">
            <BookOpenText className="h-[22px] w-[22px]" />
            <h1 className="m-0 text-[1.35rem] font-extrabold">{decoded}</h1>
          </div>
          <p className="mb-3 text-[0.88rem] text-muted-foreground">
            {materials.length} reading{materials.length !== 1 ? 's' : ''} and {quizzes.length} practice quiz{quizzes.length !== 1 ? 'zes' : ''} waiting for you
          </p>
          {subjectMastery.length > 0 ? (
            <div className="grid gap-2">
              {subjectMastery.map(m => {
                const pct = Math.round(m.mastery * 100)
                const bar = m.mastery < 0.40 ? '#FF9800' : m.mastery < 0.75 ? '#EF9F27' : '#639922'
                return (
                  <div key={m.topic}>
                    <div className="mb-[3px] flex justify-between text-[0.82rem]">
                      <span className="text-muted-foreground">{m.topic}</span>
                      <span className="font-semibold" style={{ color: bar }}>{pct}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded bg-border">
                      <div className="h-full rounded transition-all" style={{ width: `${pct}%`, background: bar }} />
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="text-[0.82rem] text-muted-foreground">You have not started here yet - begin anytime you like.</div>
          )}
        </CardContent>
      </Card>

      <div className="mb-[18px] flex flex-wrap gap-2">
        <Button onClick={() => { setTab('materials'); setTakingQuiz(null) }} variant={tab === 'materials' ? 'default' : 'outline'} className="gap-2 px-3.5 py-2 text-[0.88rem]">
          <FileText className="h-4 w-4" />
          <span>Read & Learn {!matLoad && `(${materials.length})`}</span>
        </Button>
        <Button onClick={() => { setTab('quizzes'); setTakingQuiz(null) }} variant={tab === 'quizzes' ? 'default' : 'outline'} className="gap-2 px-3.5 py-2 text-[0.88rem]">
          <PencilLine className="h-4 w-4" />
          <span>Practice Quizzes {!quizLoad && `(${quizzes.length})`}</span>
        </Button>
      </div>

      {tab === 'materials' && (
        matLoad ? (
          <p className="text-muted-foreground">Getting things ready...</p>
        ) : materials.length === 0 ? (
          <Card><CardContent className="p-9 text-center text-muted-foreground">
            <FileText className="mx-auto h-[34px] w-[34px]" />
            <div className="mt-2">No readings here yet - your teacher will add some soon.</div>
          </CardContent></Card>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
            {materials.map((m) => (
              <Card key={m.id} className="flex flex-col gap-2.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="flex-1 text-[0.92rem] font-bold leading-snug">{m.title}</span>
                  <TypeBadge path={m.file_path} />
                </div>
                {m.faiss_indexed ? <span className="inline-flex items-center gap-1.5 text-xs text-[hsl(var(--success))]"><CircleCheck className="h-[13px] w-[13px]" />Ready to explore with help</span> : null}
                <span className="text-xs text-muted-foreground">{relTime(m.created_at)}</span>
                <Button onClick={() => setViewing(m)} className="mt-auto gap-2 px-2.5 py-2 text-[0.88rem] font-semibold">
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  <span>Open</span>
                </Button>
              </Card>
            ))}
          </div>
        )
      )}

      {tab === 'quizzes' && (
        takingQuiz ? (
          <Card className="overflow-hidden p-0">
            <div className="flex items-center gap-3 border-b px-4 py-3.5">
              <Button onClick={() => setTakingQuiz(null)} variant="outline" size="sm" className="gap-1.5 text-[0.85rem] text-muted-foreground">
                <X className="h-3.5 w-3.5" />
                <span>Back</span>
              </Button>
              <span className="font-bold">{takingQuiz.title}</span>
            </div>
            <QuizFlow quiz={takingQuiz} studentId={studentId} onDone={() => setTakingQuiz(null)} />
          </Card>
        ) : quizLoad ? (
          <p className="text-muted-foreground">Getting things ready...</p>
        ) : quizzes.length === 0 ? (
          <Card><CardContent className="p-9 text-center text-muted-foreground">
            <ClipboardList className="mx-auto h-[34px] w-[34px]" />
            <div className="mt-2">No practice here yet - check back soon for something new.</div>
          </CardContent></Card>
        ) : (
          <div className="flex flex-col gap-2.5">
            {quizzes.map((q) => (
              <Card key={q.id}>
                <CardContent className="flex flex-wrap items-center gap-3.5 p-4">
                  <PencilLine className="h-5 w-5 shrink-0" />
                  <div className="min-w-[140px] flex-1">
                    <div className="mb-0.5 font-bold">{q.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {q.question_count} question{q.question_count !== 1 ? 's' : ''} · {q.assigned_to === 'all' ? 'For everyone' : 'Just for you'}
                    </div>
                  </div>
                  <Button onClick={() => setTakingQuiz(q)} className="shrink-0 gap-2 px-[18px] py-2 text-[0.88rem] font-semibold">
                    <Play className="h-3.5 w-3.5" />
                    <span>Start Practice</span>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      )}
    </div>
  )
}
