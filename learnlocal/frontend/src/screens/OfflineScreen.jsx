import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { enqueueOfflineEvent, getOfflineBundle, getQueuedEvents } from '../lib/offlineStore'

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
    <div style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text-1)', padding: 'var(--space-5) var(--space-4) var(--space-4)' }}>
      <div style={{ maxWidth: 640, margin: '0 auto', display: 'grid', gap: 'var(--space-4)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <div>
            <span style={{ fontSize: 12, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--accent)' }}>
              Offline Study Mode · {queuedCount} queued to sync
            </span>
            <h2 style={{ margin: 'var(--space-1) 0 0', fontSize: 22 }}>LearnLocal Offline</h2>
          </div>
          <button type="button" className="btn btn-secondary" onClick={onExit}>
            Back to Wi-Fi check
          </button>
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button
            type="button"
            className={`btn ${tab === 'practice' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('practice')}
          >
            Daily Practice ({questions.length})
          </button>
          <button
            type="button"
            className={`btn ${tab === 'cards' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('cards')}
          >
            Flashcards ({flashcards.length})
          </button>
        </div>

        {tab === 'practice' && (
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-frame)', padding: 20, display: 'grid', gap: 'var(--space-4)' }}>
            {submitted ? (
              <div style={{ display: 'grid', gap: 'var(--space-2)', textAlign: 'center', padding: 12 }}>
                <div style={{ fontSize: 28, fontWeight: 500 }}>{scoreCount} / {questions.length}</div>
                <div style={{ color: 'var(--text-2)' }}>
                  Saved on your phone! Your teacher&apos;s heatmap will update automatically when you rejoin classroom Wi-Fi.
                </div>
                <button type="button" className="btn btn-secondary" onClick={() => { setSubmitted(false); setIdx(0) }}>
                  Review Questions
                </button>
              </div>
            ) : currentQ ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--text-2)' }}>
                  <span>Question {idx + 1} of {questions.length} · {currentQ.topic}</span>
                  <span>{currentQ.difficulty}</span>
                </div>
                <div style={{ fontSize: 18, fontWeight: 500 }}>{currentQ.question}</div>
                <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
                  {(currentQ.options || []).map((opt) => {
                    const selected = answers[currentQ.id]?.answer === opt
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAnswers((prev) => ({
                          ...prev,
                          [currentQ.id]: { answer: opt, hints_used: hintLevel },
                        }))}
                        style={{
                          textAlign: 'left',
                          padding: 'var(--space-3) var(--space-4)',
                          borderRadius: 'var(--radius-frame)',
                          border: selected ? '1px solid var(--accent)' : '1px solid var(--border)',
                          background: selected ? 'var(--surface-selected)' : 'transparent',
                          fontWeight: selected ? 600 : 400,
                          cursor: 'pointer',
                        }}
                      >
                        {opt}
                      </button>
                    )
                  })}
                </div>
                {currentQ.hints?.length > 0 && (
                  <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setHintLevel((h) => Math.min(currentQ.hints.length, h + 1))}
                    >
                      {hintLevel === 0 ? 'Need a Hint? (Step 1)' : `Show Next Hint (${hintLevel}/${currentQ.hints.length})`}
                    </button>
                    {hintLevel > 0 && (
                      <div style={{ padding: 10, borderRadius: 'var(--radius-frame)', background: 'var(--surface-selected)', fontSize: 14 }}>
                        {currentQ.hints.slice(0, hintLevel).map((h, i) => (
                          <div key={i}>Hint {i + 1}: {h}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-2)', marginTop: 6 }}>
                  <button type="button" className="btn btn-secondary" disabled={idx === 0} onClick={() => { setIdx((i) => i - 1); setHintLevel(0) }}>
                    Previous
                  </button>
                  {idx < questions.length - 1 ? (
                    <button type="button" className="btn btn-primary" onClick={() => { setIdx((i) => i + 1); setHintLevel(0) }}>
                      Next
                    </button>
                  ) : (
                    <button type="button" className="btn btn-primary" disabled={savingOffline} onClick={handleSubmitPractice}>
                      {savingOffline ? 'Saving...' : 'Save Practice Offline'}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div>No cached practice questions yet.</div>
            )}
          </div>
        )}

        {tab === 'cards' && (
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-frame)', padding: 20, display: 'grid', gap: 'var(--space-4)' }}>
            {currentCard ? (
              <>
                <div style={{ fontSize: 13, color: 'var(--text-2)' }}>
                  Card {cardIdx + 1} of {flashcards.length} · {currentCard.topic}
                </div>
                <div
                  onClick={() => setFlipped((f) => !f)}
                  style={{
                    minHeight: 160,
                    display: 'grid',
                    placeItems: 'center',
                    textAlign: 'center',
                    padding: 20,
                    borderRadius: 'var(--radius-frame)',
                    background: 'var(--bg)',
                    cursor: 'pointer',
                    fontSize: 17,
                    fontWeight: flipped ? 400 : 600,
                  }}
                >
                  {flipped ? currentCard.back : currentCard.front}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => handleReviewCard(false)}
                  >
                    Review Again
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleReviewCard(true)}
                  >
                    Got It!
                  </button>
                </div>
              </>
            ) : (
              <div>No cached flashcards yet.</div>
            )}
          </div>
        )}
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
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--space-5)',
        background: 'var(--bg)',
        color: 'var(--text-1)',
        padding: 32,
        textAlign: 'center',
      }}
    >
      <style>{`
        @keyframes ol-pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50%       { opacity: 0.4; transform: scale(0.88); }
        }
      `}</style>

      {/* Logo */}
      <div
        style={{
          width: 80, height: 80,
          borderRadius: 'var(--radius-frame)',
          overflow: 'hidden',
          boxShadow: '0 4px 24px var(--elev-overlay)',
          flexShrink: 0,
        }}
      >
        <img src="/icons/icon.svg" alt="LearnLocal" style={{ width: '100%', height: '100%', display: 'block' }} />
      </div>

      <div>
        <div
          style={{
            fontSize: 24, fontWeight: 500,
            fontFamily: 'var(--font-display)',
            color: 'var(--text-1)',
            marginBottom: 8,
          }}
        >
          You are not connected to classroom Wi-Fi
        </div>
        <div style={{ fontSize: 15, color: 'var(--text-2)', lineHeight: 1.6, maxWidth: 380 }}>
          {bundle
            ? 'Your lessons and Daily Practice are saved on this device. You can keep studying offline and sync later.'
            : 'Join your classroom Wi-Fi network, and LearnLocal will pick up right where you left off.'}
        </div>
      </div>

      {bundle && (
        <button
          type="button"
          className="btn btn-primary"
          style={{ padding: 'var(--space-3) var(--space-6)', fontSize: 15, fontWeight: 500 }}
          onClick={() => setStudyingOffline(true)}
        >
          Study Offline Now ({bundle.daily_practice?.questions?.length || 0} Questions · {bundle.flashcards?.length || 0} Cards)
        </button>
      )}

      {/* Animated retry dot */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginTop: 8 }}>
        <div
          style={{
            width: 12, height: 12, borderRadius: 'var(--radius-full)',
            background: 'var(--accent)',
            animation: 'ol-pulse 1.2s ease-in-out infinite',
          }}
        />
        <span style={{ fontSize: 13, color: 'var(--text-2)' }}>
          {`Listening for classroom Wi-Fi${'.'.repeat(dots)}`}
        </span>
      </div>
    </div>
  )
}