import { useEffect, useRef, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  CircleCheck,
  Flame,
  Lightbulb,
  Mic,
  Square,
} from 'lucide-react'
import {
  getDailyPractice,
  getHintLadder,
  submitDailyPractice,
  submitFluencyCheck,
} from '../api/client'
import { enqueueOfflineEvent, getOfflineBundle, saveOfflineBundle } from '../lib/offlineStore'
import { Alert, AlertDescription } from '../components/ui/alert'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Label } from '../components/ui/label'
import { Progress } from '../components/ui/progress'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs'
import { Textarea } from '../components/ui/textarea'
import { cn } from '../lib/utils'

const FLUENCY_PASSAGES = [
  'The sun rises in the east and warms the fields. Farmers water the crops so every plant grows strong and green.',
  'Fractions show equal parts of a whole. When we share one mango equally among four friends, each friend gets one fourth.',
  'Water moves in a cycle from rivers to clouds and back as rain. Clean water keeps our village healthy.',
]

export default function DailyPracticePage() {
  const { student, studentId } = useOutletContext()
  const [tab, setTab] = useState('practice')
  const [idx, setIdx] = useState(0)
  const [answers, setAnswers] = useState({})
  const [hintStep, setHintStep] = useState(0)
  const [hintText, setHintText] = useState('')
  const [hintLoading, setHintLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  // Fluency state
  const [passageIdx, setPassageIdx] = useState(0)
  const [spokenText, setSpokenText] = useState('')
  const [recording, setRecording] = useState(false)
  const [fluencyResult, setFluencyResult] = useState(null)
  const [fluencyLoading, setFluencyLoading] = useState(false)
  const mediaRecRef = useRef(null)
  const chunksRef = useRef([])
  const startTimeRef = useRef(0)

  const { data: practice, isLoading } = useQuery({
    queryKey: ['daily-practice', studentId],
    queryFn: async () => {
      try {
        const res = await getDailyPractice(studentId)
        saveOfflineBundle(studentId, { daily_practice: res, flashcards: res.flashcards || [] }).catch(() => {})
        return res
      } catch (err) {
        const cached = await getOfflineBundle(studentId)
        if (cached?.daily_practice) return cached.daily_practice
        throw err
      }
    },
    enabled: !!studentId,
  })

  const questions = practice?.questions || []
  const currentQ = questions[idx]

  useEffect(() => {
    setHintStep(0)
    setHintText('')
  }, [idx])

  useEffect(() => {
    if (tab !== 'practice' || result || !currentQ) return undefined
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') return
      const opts = currentQ.options || []
      if (['1', '2', '3', '4'].includes(e.key)) {
        const opt = opts[Number(e.key) - 1]
        if (opt !== undefined) {
          setAnswers((prev) => ({ ...prev, [currentQ.id]: { answer: opt, hints_used: Math.max(prev[currentQ.id]?.hints_used || 0, hintStep) } }))
        }
      } else if (e.key.toLowerCase() === 'h' && !hintLoading && hintStep < 3) {
        handleRequestHint()
      } else if (e.key === 'Enter' && idx < questions.length - 1) {
        setIdx((i) => i + 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [tab, result, currentQ, hintStep, hintLoading, idx, questions.length])

  const handleRequestHint = async () => {
    if (!currentQ) return
    const nextStep = Math.min(3, hintStep + 1)
    setHintLoading(true)
    try {
      const res = await getHintLadder({
        student_id: studentId,
        question: currentQ.question,
        topic: currentQ.topic || 'General',
        step: nextStep,
        student_attempt: answers[currentQ.id]?.answer || '',
      })
      setHintStep(nextStep)
      setHintText(res.hint)
      // Sync hint credit immediately so a submit before re-render still counts it.
      setAnswers((prev) => ({
        ...prev,
        [currentQ.id]: {
          answer: prev[currentQ.id]?.answer || '',
          hints_used: Math.max(prev[currentQ.id]?.hints_used || 0, nextStep),
        },
      }))
    } catch (_) {
      const fallbackHint = currentQ.hints?.[nextStep - 1] || 'Break the problem into one small step.'
      setHintStep(nextStep)
      setHintText(fallbackHint)
      setAnswers((prev) => ({
        ...prev,
        [currentQ.id]: {
          answer: prev[currentQ.id]?.answer || '',
          hints_used: Math.max(prev[currentQ.id]?.hints_used || 0, nextStep),
        },
      }))
    } finally {
      setHintLoading(false)
    }
  }

  const handleSubmit = async () => {
    setSubmitting(true)
    const payload = {
      student_id: studentId,
      date: practice?.date,
      answers: questions.map((q) => ({
        question_id: q.id,
        topic: q.topic || 'General',
        answer: answers[q.id]?.answer || '',
        correct_answer: q.correct_answer,
        // Reflect the currently-displayed hint step for the question being
        // answered (hintStep tracks currentQ); otherwise use stored credit.
        hints_used: q.id === currentQ?.id
          ? Math.max(answers[q.id]?.hints_used || 0, hintStep)
          : answers[q.id]?.hints_used || 0,
      })),
    }
    try {
      const res = await submitDailyPractice(payload)
      setResult(res)
    } catch (_) {
      await enqueueOfflineEvent(studentId, 'daily_practice', payload)
      setResult({ offline_queued: true, correct_count: 0, total: questions.length })
    } finally {
      setSubmitting(false)
    }
  }

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const rec = new MediaRecorder(stream)
      chunksRef.current = []
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data) }
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const elapsed = Math.max(2, (Date.now() - startTimeRef.current) / 1000)
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
        const fd = new FormData()
        fd.append('student_id', studentId)
        fd.append('passage', FLUENCY_PASSAGES[passageIdx])
        fd.append('duration_seconds', String(elapsed))
        fd.append('language', student?.language || 'en')
        fd.append('transcript', spokenText)
        fd.append('audio', blob, 'reading.webm')
        setFluencyLoading(true)
        try {
          const res = await submitFluencyCheck(fd)
          setFluencyResult(res)
        } finally {
          setFluencyLoading(false)
        }
      }
      startTimeRef.current = Date.now()
      mediaRecRef.current = rec
      rec.start()
      setRecording(true)
    } catch (_) {
      setFluencyResult({ coaching: 'Microphone unavailable. You can type what you read below to score fluency.' })
    }
  }

  const stopRecording = () => {
    if (mediaRecRef.current && recording) {
      mediaRecRef.current.stop()
      setRecording(false)
    }
  }

  const handleTextFluency = async () => {
    setFluencyLoading(true)
    try {
      const fd = new FormData()
      fd.append('student_id', studentId)
      fd.append('passage', FLUENCY_PASSAGES[passageIdx])
      fd.append('duration_seconds', '15')
      fd.append('language', student?.language || 'en')
      fd.append('transcript', spokenText)
      const res = await submitFluencyCheck(fd)
      setFluencyResult(res)
    } catch (_) {
      setFluencyResult({ coaching: 'Could not reach the server to score reading fluency. Try again when connected to classroom Wi-Fi.' })
    } finally {
      setFluencyLoading(false)
    }
  }

  return (
    <section className="grid gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="m-0 text-[1.65rem]">Today&apos;s Practice</h1>
          <div className="text-[0.9rem] text-muted-foreground">
            Personalized 10-question set &amp; Reading Fluency Coach
          </div>
        </div>
        <Badge variant="secondary" className="gap-1.5 px-3 py-1.5 text-sm font-bold">
          <Flame className="h-[18px] w-[18px] text-primary" />
          <span>{practice?.streak_days || 0} day streak</span>
        </Badge>
      </header>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="practice">Daily Practice (10)</TabsTrigger>
          <TabsTrigger value="fluency">Reading Fluency Coach</TabsTrigger>
        </TabsList>

        <TabsContent value="practice">
          <Card>
            <CardContent className="grid gap-4 p-5">
              {isLoading ? (
                <div>Loading your personalized practice set...</div>
              ) : result ? (
                <div className="grid gap-3 p-3 text-center">
                  <CircleCheck className="mx-auto h-10 w-10 text-primary" />
                  <div className="text-2xl font-bold">
                    {result.offline_queued
                      ? 'Saved Offline!'
                      : `${result.correct_count} / ${result.total} Correct`}
                  </div>
                  <div className="text-muted-foreground">
                    {result.offline_queued
                      ? 'Your answers are queued on this device and will sync automatically on classroom Wi-Fi.'
                      : `Your mastery and ${result.streak_days}-day streak have been updated.`}
                  </div>
                  <Button type="button" className="mx-auto min-h-11 rounded-full px-6" onClick={() => { setResult(null); setIdx(0) }}>
                    Practice Again
                  </Button>
                </div>
              ) : currentQ ? (
                <>
                  <div className="flex justify-between text-[0.82rem] text-muted-foreground">
                    <span>Question {idx + 1} of {questions.length} · {currentQ.topic}</span>
                    <span>{currentQ.difficulty}</span>
                  </div>
                  <Progress value={Math.round(((idx + 1) / Math.max(1, questions.length)) * 100)} className="h-1.5" />
                  <div className="text-[1.15rem] font-bold">{currentQ.question}</div>
                  <div className="grid gap-2.5">
                    {(currentQ.options || []).map((opt) => {
                      const selected = answers[currentQ.id]?.answer === opt
                      return (
                        <Button
                          key={opt}
                          type="button"
                          variant={selected ? 'default' : 'outline'}
                          onClick={() => setAnswers((prev) => ({
                            ...prev,
                            [currentQ.id]: { answer: opt, hints_used: Math.max(prev[currentQ.id]?.hints_used || 0, hintStep) },
                          }))}
                          className={cn('h-auto min-h-[52px] justify-start whitespace-normal rounded-xl border-2 px-3.5 py-3 text-base font-medium')}
                        >
                          {opt}
                        </Button>
                      )
                    })}
                  </div>

                  <div className="grid gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={hintLoading || hintStep >= 3}
                      onClick={handleRequestHint}
                      className="gap-2 rounded-full"
                    >
                      <Lightbulb className="h-[18px] w-[18px]" />
                      <span>
                        {hintLoading
                          ? 'Thinking of a hint...'
                          : hintStep === 0
                            ? 'Hint Ladder (Step 1 of 3)'
                            : hintStep < 3
                              ? `Next Hint (${hintStep}/3)`
                              : 'All 3 Hints Shown'}
                      </span>
                    </Button>
                    {hintText && (
                      <Alert className="bg-accent">
                        <AlertDescription className="text-[0.92rem]">{hintText}</AlertDescription>
                      </Alert>
                    )}
                  </div>

                  <div className="flex justify-between gap-2.5">
                    <Button type="button" variant="outline" disabled={idx === 0} onClick={() => setIdx((i) => i - 1)} className="rounded-full">
                      Previous
                    </Button>
                    {idx < questions.length - 1 ? (
                      <Button type="button" onClick={() => setIdx((i) => i + 1)} className="rounded-full">
                        Next Question
                      </Button>
                    ) : (
                      <Button type="button" disabled={submitting} onClick={handleSubmit} className="rounded-full">
                        {submitting ? 'Saving...' : 'Finish Practice'}
                      </Button>
                    )}
                  </div>
                </>
              ) : (
                <div>No practice questions available.</div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fluency">
          <Card>
            <CardContent className="grid gap-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>Read this passage aloud:</strong>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => { setPassageIdx((p) => (p + 1) % FLUENCY_PASSAGES.length); setFluencyResult(null) }}
                >
                  Switch Passage
                </Button>
              </div>
              <div className="rounded-xl bg-muted p-4 text-[1.1rem] leading-[1.65]">
                {FLUENCY_PASSAGES[passageIdx]}
              </div>

              <div className="flex flex-wrap gap-2.5">
                {!recording ? (
                  <Button type="button" onClick={startRecording} className="gap-2 rounded-full">
                    <Mic className="h-[18px] w-[18px]" />
                    <span>Start Reading Aloud</span>
                  </Button>
                ) : (
                  <Button type="button" onClick={stopRecording} className="gap-2 rounded-full">
                    <Square className="h-[18px] w-[18px]" />
                    <span>Stop &amp; Score</span>
                  </Button>
                )}
              </div>

              <div className="grid gap-1.5">
                <Label className="text-[0.82rem] text-muted-foreground">
                  Or type/edit what was read (great for quiet classrooms):
                </Label>
                <Textarea
                  rows={2}
                  value={spokenText}
                  onChange={(e) => setSpokenText(e.target.value)}
                  placeholder="Type or paste reading transcript..."
                />
                <Button type="button" variant="outline" disabled={fluencyLoading || !spokenText.trim()} onClick={handleTextFluency} className="w-fit rounded-full">
                  {fluencyLoading ? 'Scoring...' : 'Check Reading Fluency'}
                </Button>
              </div>

              {fluencyResult && (
                <Alert className="grid gap-1.5 bg-accent">
                  {typeof fluencyResult.wpm === 'number' && (
                    <AlertDescription className="font-bold">
                      Speed: {fluencyResult.wpm} WPM · Accuracy: {Math.round((fluencyResult.accuracy || 0) * 100)}%
                    </AlertDescription>
                  )}
                  <AlertDescription>{fluencyResult.coaching}</AlertDescription>
                  {fluencyResult.missed_words?.length > 0 && (
                    <AlertDescription className="text-[0.85rem] text-muted-foreground">
                      Practice words: {fluencyResult.missed_words.join(', ')}
                    </AlertDescription>
                  )}
                </Alert>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </section>
  )
}
