import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createTeacherQuiz, listTeacherQuizzes, listStudents, createLiveGame } from '../api/client'
import { CircleCheck, ClipboardList, Hourglass, Rocket } from 'lucide-react'
import SubjectComboInput from '../components/SubjectComboInput'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Label } from '../components/ui/label'
import { RadioGroup, RadioGroupItem } from '../components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select'
import { Textarea } from '../components/ui/textarea'
import { cn } from '../lib/utils'

const BLANK_QUESTION = { question: '', options: ['', '', '', ''], correct_answer: '', explanation: '' }

function QuestionForm({ q, idx, onChange, onRemove }) {
  function updateOption(oi, val) {
    const opts = [...q.options]
    opts[oi] = val
    onChange({ ...q, options: opts })
  }

  return (
    <Card className="mb-4 bg-muted">
      <CardContent className="p-4">
        <div className="mb-2.5 flex justify-between">
          <span className="text-[0.9rem] font-semibold">Question {idx + 1}</span>
          {idx > 0 && (
            <Button variant="ghost" size="sm" onClick={onRemove} className="h-auto p-0 text-[0.85rem] text-destructive hover:text-destructive">
              Remove question
            </Button>
          )}
        </div>

        <Textarea
          value={q.question}
          onChange={e => onChange({ ...q, question: e.target.value })}
          placeholder="Write your question here"
          rows={2}
          className="mb-2.5 bg-card text-[0.9rem]"
        />

        <div className="mb-2.5">
          <div className="mb-1.5 text-[0.8rem] text-muted-foreground">Answer choices - select the one that is correct</div>
          <RadioGroup
            value={q.options.indexOf(q.correct_answer) >= 0 && q.correct_answer !== '' ? String(q.options.indexOf(q.correct_answer)) : undefined}
            onValueChange={(v) => onChange({ ...q, correct_answer: q.options[Number(v)] })}
            className="grid gap-1.5"
          >
            {q.options.map((opt, oi) => (
              <div key={oi} className="flex items-center gap-2">
                <RadioGroupItem
                  value={String(oi)}
                  id={`correct-${idx}-${oi}`}
                  title="Mark this as the correct answer"
                  className="shrink-0"
                />
                <Input
                  value={opt}
                  onChange={e => updateOption(oi, e.target.value)}
                  placeholder={`Option ${oi + 1}`}
                  className={cn('flex-1 bg-card text-[0.9rem]', q.correct_answer === opt && opt !== '' && 'border-[hsl(var(--success))]')}
                />
              </div>
            ))}
          </RadioGroup>
          {q.correct_answer && (
            <div className="mt-1 text-xs text-[hsl(var(--success))]">
              Correct answer: &quot;{q.correct_answer}&quot;
            </div>
          )}
        </div>

        <div>
          <div className="mb-1 text-[0.8rem] text-muted-foreground">Feedback to show after students answer</div>
          <Input
            value={q.explanation}
            onChange={e => onChange({ ...q, explanation: e.target.value })}
            placeholder="e.g. A fraction is part of a whole. Think about how the whole is shared out."
            className="bg-card text-[0.9rem]"
          />
        </div>
      </CardContent>
    </Card>
  )
}

function QuizPreview({ title, subject, questions }) {
  const valid = questions.filter(q => q.question && q.correct_answer && q.options.some(o => o))
  return (
    <Card className="bg-muted p-5 px-4">
      <div className="mb-1 font-bold">{title || '(No title yet)'}</div>
      {subject && <div className="mb-3 text-[0.85rem] text-muted-foreground">{subject}</div>}
      {valid.length === 0 ? (
        <p className="text-[0.85rem] text-muted-foreground">Finish at least one question and it will appear here.</p>
      ) : valid.map((q, i) => (
        <div key={i} className="mb-3.5">
          <div className="mb-1.5 text-[0.9rem] font-semibold">{i + 1}. {q.question}</div>
          <div className="flex flex-col gap-1">
            {q.options.filter(o => o).map((opt, oi) => (
              <div key={oi} className={cn(
                'flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-3 py-1.5 text-[0.85rem]',
                opt === q.correct_answer ? 'border-transparent bg-[#14532d] text-[#4ade80]' : 'border-border bg-card text-foreground'
              )}>
                <span>{opt}</span>
                {opt === q.correct_answer ? <CircleCheck className="h-3.5 w-3.5" /> : null}
              </div>
            ))}
          </div>
        </div>
      ))}
    </Card>
  )
}

export default function TeacherQuizBuilder({ embedded = false }) {
  const navigate = useNavigate()
  const qc = useQueryClient()

  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState('')
  const [assignedTo, setAssignedTo] = useState('all')
  const [questions, setQuestions] = useState([{ ...BLANK_QUESTION }])
  const [error, setError] = useState('')
  const [showPreview, setShowPreview] = useState(false)
  const [quizSearch, setQuizSearch] = useState('')
  const [launchingId, setLaunchingId] = useState(null)

  const { data: students } = useQuery({ queryKey: ['students'], queryFn: listStudents })
  const { data: quizzes, isLoading } = useQuery({
    queryKey: ['teacher-quizzes'],
    queryFn: listTeacherQuizzes,
    refetchInterval: 15000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  })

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

  const mutation = useMutation({
    mutationFn: createTeacherQuiz,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['teacher-quizzes'] })
      setTitle('')
      setSubject('')
      setAssignedTo('all')
      setQuestions([{ ...BLANK_QUESTION }])
      setError('')
    },
    onError: err => setError(err.message),
  })

  function updateQuestion(idx, updated) {
    setQuestions(qs => qs.map((q, i) => i === idx ? updated : q))
  }

  function addQuestion() {
    setQuestions(qs => [...qs, { ...BLANK_QUESTION }])
  }

  function removeQuestion(idx) {
    setQuestions(qs => qs.filter((_, i) => i !== idx))
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (!title.trim()) { setError('Your quiz needs a title.'); return }
    if (!subject.trim()) { setError('Please add a subject. Pick one from the list, or press Add to confirm a new subject.'); return }

    const valid = questions.filter(q => q.question.trim() && q.correct_answer && q.options.filter(o => o.trim()).length >= 2)
    if (valid.length === 0) {
      setError('Add at least one finished question. Each one needs the question itself, two or more choices, and a correct answer selected.')
      return
    }

    setError('')
    const cleanQuestions = valid.map(q => ({
      question: q.question.trim(),
      options: q.options.filter(o => o.trim()),
      correct_answer: q.correct_answer,
      explanation: q.explanation.trim(),
    }))

    mutation.mutate({ title: title.trim(), subject: subject.trim() || undefined, questions: cleanQuestions, assigned_to: assignedTo })
  }

  async function launchGame(quizId) {
    setLaunchingId(quizId)
    try {
      const result = await createLiveGame(quizId)
      navigate(`/teacher/live-quiz/${result.game_id}`)
    } catch (err) {
      alert(err.message || 'We could not start the live quiz.')
    } finally {
      setLaunchingId(null)
    }
  }

  const content = (
    <>
      {!embedded && (
        <header className="flex items-center gap-3 border-b bg-card px-5 py-3.5">
          <span className="text-[1.05rem] font-bold">Build a Quiz</span>
        </header>
      )}

      <main className={cn('mx-auto box-border grid w-full gap-6', embedded ? 'max-w-[1040px] p-0' : 'max-w-[900px] px-4 py-6')} style={{ gridTemplateColumns: showPreview ? '1fr 1fr' : '1fr' }}>
        {embedded && (
          <section className="col-[1/-1] flex items-center gap-2.5">
            <ClipboardList className="h-6 w-6 text-foreground" />
            <h1 className="m-0 text-[1.3rem] text-foreground">Build a Quiz</h1>
          </section>
        )}

        <div>
          {/* Builder form */}
          <Card className="mb-6">
            <CardContent className="p-5 px-4">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="m-0 text-base font-bold">Create a New Quiz</h2>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowPreview(p => !p)}
                  className="px-4 text-[0.85rem] text-muted-foreground"
                >
                  {showPreview ? 'Hide preview' : 'Show preview'}
                </Button>
              </div>

              <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
                <div>
                  <Label className="mb-1.5 block text-[0.85rem] text-muted-foreground">Give your quiz a title *</Label>
                  <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Quick Check on Fractions" required className="bg-muted text-base" />
                </div>

                <div>
                  <Label className="mb-1.5 block text-[0.85rem] text-muted-foreground">Subject *</Label>
                  <SubjectComboInput value={subject} onChange={setSubject} required error={error.startsWith('Subject') ? error : ''} />
                </div>

                <div>
                  <Label className="mb-1.5 block text-[0.85rem] text-muted-foreground">Who should take this quiz?</Label>
                  <Select value={assignedTo} onValueChange={setAssignedTo}>
                    <SelectTrigger className="cursor-pointer bg-muted text-base"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All students</SelectItem>
                      {(students || []).map(s => (
                        <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <div className="mb-3 text-[0.85rem] text-muted-foreground">Questions in this quiz</div>
                  {questions.map((q, idx) => (
                    <QuestionForm
                      key={idx}
                      q={q}
                      idx={idx}
                      onChange={updated => updateQuestion(idx, updated)}
                      onRemove={() => removeQuestion(idx)}
                    />
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={addQuestion}
                    className="w-full border-dashed py-2 text-[0.9rem] text-primary hover:text-primary"
                  >
                    + Add another question
                  </Button>
                </div>

                {error && <p className="m-0 text-[0.9rem] text-destructive">{error}</p>}
                {mutation.isSuccess && <p className="m-0 text-[0.9rem] text-[#4ade80]">Saved. Your students can take this quiz now.</p>}

                <Button
                  type="submit"
                  disabled={mutation.isPending}
                  className="min-h-11 p-3 text-base font-semibold"
                >
                  {mutation.isPending ? 'Saving…' : 'Save and Assign Quiz'}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Existing quizzes list */}
          <Card className="mb-6">
            <CardContent className="p-5 px-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="m-0 text-base font-bold">Quizzes You Have Made</h2>
                <Input
                  value={quizSearch}
                  onChange={(e) => setQuizSearch(e.target.value)}
                  placeholder="Search by title or teacher name..."
                  className="max-w-[320px] bg-muted text-[0.9rem]"
                />
              </div>
              {isLoading ? (
                <p className="text-muted-foreground">Loading…</p>
              ) : !quizzes?.length ? (
                <p className="text-muted-foreground">You have not made any quizzes yet.</p>
              ) : filteredQuizzes.length === 0 ? (
                <p className="text-muted-foreground">Nothing matches that search.</p>
              ) : filteredQuizzes.map((q) => (
                <div key={q.id} className="flex flex-wrap items-center gap-3 border-b py-3 last:border-b-0">
                  <div className="min-w-[120px] flex-1">
                    <div className="font-semibold">{q.title}</div>
                    <div className="text-[0.8rem] text-muted-foreground">
                      {q.subject || '—'} · {q.question_count} question{q.question_count !== 1 ? 's' : ''} · Made by {q.created_by_username || q.created_by_display_name || '-'}
                    </div>
                  </div>
                  <Badge variant="secondary" className="px-2 py-0.5 text-xs text-muted-foreground">
                    {q.assigned_to === 'all' ? 'All students' : `One student: ${q.assigned_to.slice(0, 8)}…`}
                  </Badge>
                  <Button
                    id={`launch-live-quiz-${q.id}`}
                    onClick={() => launchGame(q.id)}
                    disabled={launchingId === q.id}
                    size="sm"
                    className="min-h-9 gap-2 whitespace-nowrap px-3.5 text-[0.82rem] font-bold shadow-[0_2px_12px_rgba(181,84,44,0.28)]"
                  >
                    {launchingId === q.id ? <><Hourglass className="h-4 w-4" /><span>Starting…</span></> : <><Rocket className="h-4 w-4" /><span>Start as Live Quiz</span></>}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Preview pane */}
        {showPreview && (
          <div>
            <Card className="sticky top-5">
              <CardContent className="p-5 px-4">
                <h2 className="mb-0 mt-0 text-base font-bold">Student View</h2>
                <p className="mb-3 text-xs text-muted-foreground">
                  This is what your students will see. The correct answer for each question is shown in green.
                </p>
                <QuizPreview title={title} subject={subject} questions={questions} />
              </CardContent>
            </Card>
          </div>
        )}

      </main>
    </>
  )

  if (embedded) return content
  return <div className="page-shell">{content}</div>
}
