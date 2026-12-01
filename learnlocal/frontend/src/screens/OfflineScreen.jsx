import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { enqueueOfflineEvent, getOfflineBundle, getQueuedEvents } from '../lib/offlineStore'
import { recordQuestPractice } from '../components/VillageLearningQuest'

function OfflinePracticeSession({ bundle, studentId, onExit }) {
  const questions = bundle?.daily_practice?.questions || []
  const flashcards = bundle?.flashcards || []
  const scannedPages = bundle?.scanned_pages || []
  const [tab, setTab] = useState(questions.length ? 'practice' : flashcards.length ? 'cards' : 'scans')
  const [idx, setIdx] = useState(0)
  const [answers, setAnswers] = useState({})
  const [hintLevel, setHintLevel] = useState(0)
  const [submitted, setSubmitted] = useState(false)
  const [flipped, setFlipped] = useState(false)
  const [cardIdx, setCardIdx] = useState(0)
  const [queuedCount, setQueuedCount] = useState(0)
  const [savingOffline, setSavingOffline] = useState(false)
  const [scanPageId, setScanPageId] = useState(scannedPages[0]?.page_id || '')
  const [scanAnswers, setScanAnswers] = useState({})
  const [scanSubmitted, setScanSubmitted] = useState(false)
  const scanPage = scannedPages.find((page) => page.page_id === scanPageId) || scannedPages[0]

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

  const handleSubmitScanPractice = async () => {
    if (!scanPage || scanSubmitted) return
    const submissionId = globalThis.crypto?.randomUUID?.() || `scan-practice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const answers = (scanPage.micro_practice || []).map((question) => ({
      question_id: question.id,
      answer: scanAnswers[question.id] || '',
    }))
    const correctCount = answers.reduce((count, answer) => {
      const question = scanPage.micro_practice.find((item) => item.id === answer.question_id)
      return count + (String(answer.answer).trim().toLowerCase() === String(question?.correct_answer || '').trim().toLowerCase() ? 1 : 0)
    }, 0)
    try {
      await enqueueOfflineEvent(studentId, 'scanned_page_practice', {
        student_id: studentId,
        page_id: scanPage.page_id,
        submission_id: submissionId,
        answers,
        page: scanPage,
      }, submissionId)
      recordQuestPractice(studentId, {
        activity_id: submissionId,
        type: 'scan_practice',
        date: new Date().toISOString().slice(0, 10),
        correct_count: correctCount,
        total: answers.length,
        topics: [scanPage.topic, ...(scanPage.micro_practice || []).map((question) => question.topic)],
        pending_sync: true,
      })
      setScanSubmitted(true)
      await refreshQueuedCount()
    } catch (_) {
      setScanSubmitted(true)
    }
  }

  const listenToScanExplanation = (text, language) => {
    if (!window.speechSynthesis || !text) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 3000))
    utterance.lang = language === 'kn' ? 'kn-IN' : 'en-US'
    window.speechSynthesis.speak(utterance)
  }

  const scoreCount = questions.filter(
    (q) => (answers[q.id]?.answer || '').trim().toLowerCase() === (q.correct_answer || '').trim().toLowerCase()
  ).length

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg, #faf5ee)', color: 'var(--text, #2c241b)', padding: '20px 16px 48px' }}>
      <div style={{ maxWidth: 640, margin: '0 auto', display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--accent, #b5542c)' }}>
              Offline Study Mode · {queuedCount} queued to sync
            </span>
            <h2 style={{ margin: '4px 0 0', fontSize: 22 }}>LearnLocal Offline</h2>
          </div>
          <button type="button" className="btn btn-secondary" onClick={onExit}>
            Back to Wi-Fi check
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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
          <button
            type="button"
            className={`btn ${tab === 'scans' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('scans')}
          >
            Scanned pages ({scannedPages.length})
          </button>
        </div>

        {tab === 'practice' && (
          <div style={{ background: 'var(--surface, #fff)', border: '1px solid var(--border, #e5dacb)', borderRadius: 16, padding: 20, display: 'grid', gap: 14 }}>
            {submitted ? (
              <div style={{ display: 'grid', gap: 10, textAlign: 'center', padding: 12 }}>
                <div style={{ fontSize: 28, fontWeight: 700 }}>{scoreCount} / {questions.length}</div>
                <div style={{ color: 'var(--text-muted, #7a6c5b)' }}>
                  Saved on your phone! Your teacher&apos;s heatmap will update automatically when you rejoin classroom Wi-Fi.
                </div>
                <button type="button" className="btn btn-secondary" onClick={() => { setSubmitted(false); setIdx(0) }}>
                  Review Questions
                </button>
              </div>
            ) : currentQ ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--text-muted, #7a6c5b)' }}>
                  <span>Question {idx + 1} of {questions.length} · {currentQ.topic}</span>
                  <span>{currentQ.difficulty}</span>
                </div>
                <div style={{ fontSize: 18, fontWeight: 600 }}>{currentQ.question}</div>
                <div style={{ display: 'grid', gap: 8 }}>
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
                          padding: '12px 14px',
                          borderRadius: 12,
                          border: selected ? '2px solid var(--accent, #b5542c)' : '1px solid var(--border, #e5dacb)',
                          background: selected ? 'var(--accent-soft, #f7e8de)' : 'transparent',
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
                  <div style={{ display: 'grid', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setHintLevel((h) => Math.min(currentQ.hints.length, h + 1))}
                    >
                      {hintLevel === 0 ? 'Need a Hint? (Step 1)' : `Show Next Hint (${hintLevel}/${currentQ.hints.length})`}
                    </button>
                    {hintLevel > 0 && (
                      <div style={{ padding: 10, borderRadius: 10, background: 'var(--accent-soft, #f7e8de)', fontSize: 14 }}>
                        {currentQ.hints.slice(0, hintLevel).map((h, i) => (
                          <div key={i}>Hint {i + 1}: {h}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 6 }}>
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
          <div style={{ background: 'var(--surface, #fff)', border: '1px solid var(--border, #e5dacb)', borderRadius: 16, padding: 20, display: 'grid', gap: 14 }}>
            {currentCard ? (
              <>
                <div style={{ fontSize: 13, color: 'var(--text-muted, #7a6c5b)' }}>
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
                    borderRadius: 14,
                    background: 'var(--bg, #faf5ee)',
                    cursor: 'pointer',
                    fontSize: 17,
                    fontWeight: flipped ? 400 : 600,
                  }}
                >
                  {flipped ? currentCard.back : currentCard.front}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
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

        {tab === 'scans' && (
          <div style={{ background: 'var(--surface, #fff)', border: '1px solid var(--border, #e5dacb)', borderRadius: 16, padding: 20, display: 'grid', gap: 14, textAlign: 'left' }}>
            {!scannedPages.length ? <div style={{ color: 'var(--text-muted, #7a6c5b)' }}>No scanned explanations are saved on this device yet. Scan a page while connected to classroom Wi-Fi to add one to your offline pack.</div> : (
              <>
                <label style={{ display: 'grid', gap: 6, fontSize: 13, color: 'var(--text-muted, #7a6c5b)' }}>
                  Saved textbook page
                  <select value={scanPage?.page_id || ''} onChange={(event) => { setScanPageId(event.target.value); setScanAnswers({}); setScanSubmitted(false) }} style={{ minHeight: 42, padding: 8, borderRadius: 9, border: '1px solid var(--border, #e5dacb)', background: 'var(--surface, #fff)', color: 'var(--text, #2c241b)' }}>
                    {scannedPages.map((page) => <option key={page.page_id} value={page.page_id}>{page.topic || 'Textbook page'} · {page.target_language === 'kn' ? 'ಕನ್ನಡ' : 'English'}</option>)}
                  </select>
                </label>
                {scanPage && <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong style={{ flex: 1 }}>{scanPage.topic || 'Textbook page'}</strong>
                    <button type="button" className="btn btn-secondary" onClick={() => listenToScanExplanation(scanPage.simple_explanation, scanPage.target_language)}>Listen to Explanation</button>
                  </div>
                  <div style={{ lineHeight: 1.65 }}>{scanPage.simple_explanation}</div>
                  {!!scanPage.key_terms?.length && <div style={{ display: 'grid', gap: 6 }}><strong>Key words</strong>{scanPage.key_terms.map((term, index) => <div key={`${term.term}-${index}`} style={{ padding: 9, background: 'var(--bg, #faf5ee)', borderRadius: 8 }}><b>{term.term}</b>{term.translation ? ` · ${term.translation}` : ''}<div style={{ fontSize: 13, color: 'var(--text-muted, #7a6c5b)' }}>{term.definition}</div></div>)}</div>}
                  <div style={{ display: 'grid', gap: 9 }}><strong>Practice</strong>{(scanPage.micro_practice || []).map((question, index) => <div key={question.id} style={{ display: 'grid', gap: 7, padding: 10, border: '1px solid var(--border, #e5dacb)', borderRadius: 9 }}><div>{index + 1}. {question.question}</div>{(question.options || []).length ? (question.options || []).map((option) => <button key={option} type="button" disabled={scanSubmitted} onClick={() => setScanAnswers((prev) => ({ ...prev, [question.id]: option }))} style={{ textAlign: 'left', minHeight: 38, padding: '6px 9px', borderRadius: 8, border: `1px solid ${scanAnswers[question.id] === option ? 'var(--accent, #b5542c)' : 'var(--border, #e5dacb)'}`, background: scanAnswers[question.id] === option ? 'var(--accent-soft, #f7e8de)' : 'var(--surface, #fff)', color: 'var(--text, #2c241b)' }}>{option}</button>) : <input value={scanAnswers[question.id] || ''} disabled={scanSubmitted} onChange={(event) => setScanAnswers((prev) => ({ ...prev, [question.id]: event.target.value }))} placeholder="Write your answer" style={{ minHeight: 38, padding: '6px 9px', borderRadius: 8, border: '1px solid var(--border, #e5dacb)' }} />}</div>)}
                    {scanSubmitted ? <div role="status" style={{ color: 'var(--text-muted, #7a6c5b)' }}>Answers saved on this device. Topic mastery will update after sync.</div> : <button type="button" className="btn btn-primary" onClick={handleSubmitScanPractice}>Save practice offline</button>}
                  </div>
                </>}
              </>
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
        gap: 20,
        background: 'var(--bg, #faf5ee)',
        color: 'var(--text, #2c241b)',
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
          borderRadius: 22,
          overflow: 'hidden',
          boxShadow: '0 4px 24px rgba(84, 56, 32, 0.2)',
          flexShrink: 0,
        }}
      >
        <img src="/icons/icon.svg" alt="LearnLocal" style={{ width: '100%', height: '100%', display: 'block' }} />
      </div>

      <div>
        <div
          style={{
            fontSize: 24, fontWeight: 700,
            fontFamily: 'var(--font-display)',
            color: 'var(--text, #2c241b)',
            marginBottom: 8,
          }}
        >
          You are not connected to classroom Wi-Fi
        </div>
        <div style={{ fontSize: 15, color: 'var(--text-muted, #7a6c5b)', lineHeight: 1.6, maxWidth: 380 }}>
          {bundle
            ? 'Your lessons and Daily Practice are saved on this device. You can keep studying offline and sync later.'
            : 'Join your classroom Wi-Fi network, and LearnLocal will pick up right where you left off.'}
        </div>
      </div>

      {bundle && (
        <button
          type="button"
          className="btn btn-primary"
          style={{ padding: '12px 22px', fontSize: 15, fontWeight: 700 }}
          onClick={() => setStudyingOffline(true)}
        >
          Study Offline Now ({bundle.daily_practice?.questions?.length || 0} Questions · {bundle.flashcards?.length || 0} Cards · {bundle.scanned_pages?.length || 0} Scanned pages)
        </button>
      )}

      {/* Animated retry dot */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
        <div
          style={{
            width: 12, height: 12, borderRadius: '50%',
            background: 'var(--accent, #b5542c)',
            animation: 'ol-pulse 1.2s ease-in-out infinite',
          }}
        />
        <span style={{ fontSize: 13, color: 'var(--text-muted, #7a6c5b)' }}>
          {`Listening for classroom Wi-Fi${'.'.repeat(dots)}`}
        </span>
      </div>
    </div>
  )
}
