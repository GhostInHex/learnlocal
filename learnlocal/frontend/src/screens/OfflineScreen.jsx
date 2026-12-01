import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { enqueueOfflineEvent, getOfflineBundle, getQueuedEvents } from '../lib/offlineStore'
import { cn } from '../lib/utils'
import { Alert, AlertDescription } from '../components/ui/alert'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Progress } from '../components/ui/progress'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs'

function OfflinePracticeSession({ bundle, studentId, onExit }) {
  const questions = bundle?.daily_practice?.questions || []
  const flashcards = bundle?.flashcards || []
  const [tab, setTab] = useState(questions.length ? 'practice' : 'cards')
  const [idx, setIdx] = useState(0)
  const [answers, setAnswers] = useState({})
  const [hintLevel, setHintLevel] = useState(0)
  const [submitted, setSubmitted] = useState(false)
  const [flipped, setFlipped] = useState(false)
  const [cardIdx, setCardIdx] = useState(0)
  const [queuedCount, setQueuedCount] = useState(0)
  const [savingOffline, setSavingOffline] = useState(false)

  const refreshQueuedCount = async () => {
    try {
      const ev = await getQueuedEvents(studentId)
      setQueuedCount(ev.length)
    } catch (_) {}
  }

  useEffect(() => {
    refreshQueuedCount()
  }, [studentId, submitted])

  const handleReviewCard = async (known) => {
    await enqueueOfflineEvent(studentId, 'flashcard_review', { topic: currentCard.topic, known })
    // B8: refresh immediately so the "N queued to sync" header is never stale.
    await refreshQueuedCount()
    setFlipped(false)
    setCardIdx((c) => (c + 1) % flashcards.length)
  }

  const currentQ = questions[idx]
  const currentCard = flashcards[cardIdx]

  const handleSubmitPractice = async () => {
    if (savingOffline) return
    setSavingOffline(true)
    try {
      const payload = {
        date: bundle?.daily_practice?.date || new Date().toISOString().slice(0, 10),
        answers: questions.map((q) => ({
          question_id: q.id,
          topic: q.topic || 'General',
          answer: answers[q.id]?.answer || '',
          correct_answer: q.correct_answer,
          hints_used: answers[q.id]?.hints_used || 0,
        })),
      }
      await enqueueOfflineEvent(studentId, 'daily_practice', payload)
      setSubmitted(true)
      await refreshQueuedCount()
    } catch (_) {
      setSubmitted(true)
    } finally {
      setSavingOffline(false)
    }
  }

  const scoreCount = questions.filter(
    (q) => (answers[q.id]?.answer || '').trim().toLowerCase() === (q.correct_answer || '').trim().toLowerCase()
  ).length

  return (
    <div className="min-h-screen bg-background px-4 pb-12 pt-5 text-foreground">
      <div className="mx-auto grid max-w-[640px] gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <Badge variant="secondary" className="text-xs font-bold uppercase tracking-[0.08em]">
              Offline Study Mode · {queuedCount} queued to sync
            </Badge>
            <h2 className="mb-0 mt-1 text-[22px]">LearnLocal Offline</h2>
          </div>
          <Button type="button" variant="outline" onClick={onExit}>
            Back to Wi-Fi check
          </Button>
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="practice">Daily Practice ({questions.length})</TabsTrigger>
            <TabsTrigger value="cards">Flashcards ({flashcards.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="practice">
            <Card>
              <CardContent className="grid gap-3.5 p-5">
                {submitted ? (
                  <div className="grid gap-2.5 p-3 text-center">
                    <div className="text-[28px] font-bold">{scoreCount} / {questions.length}</div>
                    <div className="text-muted-foreground">
                      Saved on your phone! Your teacher&apos;s heatmap will update automatically when you rejoin classroom Wi-Fi.
                    </div>
                    <Button type="button" variant="outline" onClick={() => { setSubmitted(false); setIdx(0) }}>
                      Review Questions
                    </Button>
                  </div>
                ) : currentQ ? (
                  <>
                    <div className="flex justify-between text-[13px] text-muted-foreground">
                      <span>Question {idx + 1} of {questions.length} · {currentQ.topic}</span>
                      <span>{currentQ.difficulty}</span>
                    </div>
                    <Progress value={((idx + 1) / questions.length) * 100} className="h-1.5" />
                    <div className="text-[18px] font-semibold">{currentQ.question}</div>
                    <div className="grid gap-2">
                      {(currentQ.options || []).map((opt) => {
                        const selected = answers[currentQ.id]?.answer === opt
                        return (
                          <Button
                            key={opt}
                            type="button"
                            variant={selected ? 'default' : 'outline'}
                            onClick={() => setAnswers((prev) => ({
                              ...prev,
                              [currentQ.id]: { answer: opt, hints_used: hintLevel },
                            }))}
                            className={cn('h-auto min-h-[48px] justify-start whitespace-normal border-2 px-3.5 py-3 text-left font-normal', !selected && 'border-border')}
                          >
                            {opt}
                          </Button>
                        )
                      })}
                    </div>
                    {currentQ.hints?.length > 0 && (
                      <div className="grid gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setHintLevel((h) => Math.min(currentQ.hints.length, h + 1))}
                        >
                          {hintLevel === 0 ? 'Need a Hint? (Step 1)' : `Show Next Hint (${hintLevel}/${currentQ.hints.length})`}
                        </Button>
                        {hintLevel > 0 && (
                          <Alert className="bg-accent text-sm">
                            <AlertDescription>
                              {currentQ.hints.slice(0, hintLevel).map((h, i) => (
                                <div key={i}>Hint {i + 1}: {h}</div>
                              ))}
                            </AlertDescription>
                          </Alert>
                        )}
                      </div>
                    )}
                    <div className="mt-1.5 flex justify-between gap-2">
                      <Button type="button" variant="outline" disabled={idx === 0} onClick={() => { setIdx((i) => i - 1); setHintLevel(0) }}>
                        Previous
                      </Button>
                      {idx < questions.length - 1 ? (
                        <Button type="button" onClick={() => { setIdx((i) => i + 1); setHintLevel(0) }}>
                          Next
                        </Button>
                      ) : (
                        <Button type="button" disabled={savingOffline} onClick={handleSubmitPractice}>
                          {savingOffline ? 'Saving...' : 'Save Practice Offline'}
                        </Button>
                      )}
                    </div>
                  </>
                ) : (
                  <div>No cached practice questions yet.</div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="cards">
            <Card>
              <CardContent className="grid gap-3.5 p-5">
                {currentCard ? (
                  <>
                    <div className="text-[13px] text-muted-foreground">
                      Card {cardIdx + 1} of {flashcards.length} · {currentCard.topic}
                    </div>
                    <div
                      onClick={() => setFlipped((f) => !f)}
                      className="grid min-h-[160px] cursor-pointer place-items-center rounded-[14px] bg-muted p-5 text-center text-[17px]"
                      style={{ fontWeight: flipped ? 400 : 600 }}
                    >
                      {flipped ? currentCard.back : currentCard.front}
                    </div>
                    <div className="flex justify-between gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => handleReviewCard(false)}
                      >
                        Review Again
                      </Button>
                      <Button
                        type="button"
                        onClick={() => handleReviewCard(true)}
                      >
                        Got It!
                      </Button>
                    </div>
                  </>
                ) : (
                  <div>No cached flashcards yet.</div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

export default function OfflineScreen() {
  const { studentId } = useAuth()
  const [dots, setDots] = useState(0)
  const [bundle, setBundle] = useState(null)
  const [studyingOffline, setStudyingOffline] = useState(false)

  useEffect(() => {
    const tick = setInterval(() => setDots((d) => (d + 1) % 4), 500)
    return () => clearInterval(tick)
  }, [])

  useEffect(() => {
    if (!studentId) return
    getOfflineBundle(studentId).then((b) => {
      if (b) setBundle(b)
    })
  }, [studentId])

  if (studyingOffline && bundle && studentId) {
    return <OfflinePracticeSession bundle={bundle} studentId={studentId} onExit={() => setStudyingOffline(false)} />
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background p-8 text-center text-foreground">
      <style>{`
        @keyframes ol-pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50%       { opacity: 0.4; transform: scale(0.88); }
        }
      `}</style>

      {/* Logo */}
      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-[22px] shadow-[0_4px_24px_rgba(84,56,32,0.2)]">
        <img src="/icons/icon.svg" alt="LearnLocal" className="block h-full w-full" />
      </div>

      <div>
        <div className="font-display mb-2 text-2xl font-bold text-foreground">
          You are not connected to classroom Wi-Fi
        </div>
        <div className="mx-auto max-w-[380px] text-[15px] leading-relaxed text-muted-foreground">
          {bundle
            ? 'Your lessons and Daily Practice are saved on this device. You can keep studying offline and sync later.'
            : 'Join your classroom Wi-Fi network, and LearnLocal will pick up right where you left off.'}
        </div>
      </div>

      {bundle && (
        <Button
          type="button"
          className="px-[22px] py-3 text-[15px] font-bold"
          onClick={() => setStudyingOffline(true)}
        >
          Study Offline Now ({bundle.daily_practice?.questions?.length || 0} Questions · {bundle.flashcards?.length || 0} Cards)
        </Button>
      )}

      {/* Animated retry dot */}
      <div className="mt-2 flex items-center gap-2.5">
        <div
          className="h-3 w-3 rounded-full bg-primary"
          style={{ animation: 'ol-pulse 1.2s ease-in-out infinite' }}
        />
        <span className="text-[13px] text-muted-foreground">
          {`Listening for classroom Wi-Fi${'.'.repeat(dots)}`}
        </span>
      </div>
    </div>
  )
}
