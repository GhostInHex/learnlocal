import { useEffect, useRef, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  CheckCircle,
  Fire,
  Lightbulb,
  Microphone,
  StopCircle,
} from '@phosphor-icons/react'
import {
  getDailyPractice,
  getHintLadder,
  submitDailyPractice,
  submitFluencyCheck,
} from '../api/client'
import { enqueueOfflineEvent, getOfflineBundle, saveOfflineBundle } from '../lib/offlineStore'
import TtsButton from '../components/TtsButton'
import { FLUENCY_LANGUAGES, fluencyPassages } from '../data/fluencyPassages'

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
  const [fluencyLang, setFluencyLang] = useState(
    () => (FLUENCY_LANGUAGES.some((l) => l.code === student?.language) ? student.language : 'en'),
  )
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

  const passages = fluencyPassages[fluencyLang] || fluencyPassages.en
  const currentPassage = passages[Math.min(passageIdx, passages.length - 1)]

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
        fd.append('passage', currentPassage.text)
        fd.append('duration_seconds', String(elapsed))
        fd.append('language', fluencyLang)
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
      fd.append('passage', currentPassage.text)
      fd.append('duration_seconds', '15')
      fd.append('language', fluencyLang)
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
    <section style={{ display: 'grid', gap: 'var(--space-5)' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, lineHeight: 1.2, fontWeight: 500 }}>Today&apos;s Practice</h1>
          <div style={{ color: 'var(--text-2)', fontSize: '0.9rem' }}>
            Personalized 10-question set &amp; Reading Fluency Coach
          </div>
        </div>
        <div className="pill-button" style={{ fontWeight: 500 }}>
          <Fire size={18} weight="fill" style={{ color: 'var(--accent)' }} />
          <span>{practice?.streak_days || 0} day streak</span>
        </div>
      </header>

      <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`pill-button ${tab === 'practice' ? 'primary' : ''}`}
          onClick={() => setTab('practice')}
        >
          Daily Practice (10)
        </button>
        <button
          type="button"
          className={`pill-button ${tab === 'fluency' ? 'primary' : ''}`}
          onClick={() => setTab('fluency')}
        >
          Reading Fluency Coach
        </button>
      </div>

      {tab === 'practice' && (
        <div className="surface-card" style={{ padding: 20, display: 'grid', gap: 'var(--space-4)' }}>
          {isLoading ? (
            <div>Loading your personalized practice set...</div>
          ) : result ? (
            <div style={{ display: 'grid', gap: 'var(--space-3)', textAlign: 'center', padding: 12 }}>
              <CheckCircle size={40} weight="duotone" style={{ margin: '0 auto', color: 'var(--accent)' }} />
              <div style={{ fontSize: '1.5rem', fontWeight: 500 }}>
                {result.offline_queued
                  ? 'Saved Offline!'
                  : `${result.correct_count} / ${result.total} Correct`}
              </div>
              <div style={{ color: 'var(--text-2)' }}>
                {result.offline_queued
                  ? 'Your answers are queued on this device and will sync automatically on classroom Wi-Fi.'
                  : `Your mastery and ${result.streak_days}-day streak have been updated.`}
              </div>
              <button type="button" className="pill-button primary" style={{ margin: '0 auto' }} onClick={() => { setResult(null); setIdx(0) }}>
                Practice Again
              </button>
            </div>
          ) : currentQ ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-2)' }}>
                <span>Question {idx + 1} of {questions.length} · {currentQ.topic}</span>
                <span>{currentQ.difficulty}</span>
              </div>
              <div style={{ height: 6, borderRadius: 'var(--radius-full)', background: 'var(--border)', overflow: 'hidden' }}>
                <div style={{ width: `${Math.round(((idx + 1) / Math.max(1, questions.length)) * 100)}%`, height: '100%', background: 'var(--accent)', transition: 'width 180ms ease' }} />
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: 500 }}>{currentQ.question}</div>
              <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
                {(currentQ.options || []).map((opt) => {
                  const selected = answers[currentQ.id]?.answer === opt
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setAnswers((prev) => ({
                        ...prev,
                        [currentQ.id]: { answer: opt, hints_used: Math.max(prev[currentQ.id]?.hints_used || 0, hintStep) },
                      }))}
                      style={{
                        textAlign: 'left',
                        padding: 'var(--space-4) var(--space-4)',
                        borderRadius: 'var(--radius-frame)',
                        border: selected ? '1px solid var(--accent)' : '1px solid var(--border)',
                        background: selected ? 'var(--surface-selected)' : 'var(--surface)',
                        fontWeight: selected ? 700 : 500,
                        cursor: 'pointer',
                      }}
                    >
                      {opt}
                    </button>
                  )
                })}
              </div>

              <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
                <button
                  type="button"
                  className="pill-button"
                  disabled={hintLoading || hintStep >= 3}
                  onClick={handleRequestHint}
                >
                  <Lightbulb size={18} weight="duotone" />
                  <span>
                    {hintLoading
                      ? 'Thinking of a hint...'
                      : hintStep === 0
                        ? 'Hint Ladder (Step 1 of 3)'
                        : hintStep < 3
                          ? `Next Hint (${hintStep}/3)`
                          : 'All 3 Hints Shown'}
                  </span>
                </button>
                {hintText && (
                  <div style={{ padding: 12, borderRadius: 'var(--radius-frame)', background: 'var(--surface-selected)', fontSize: '0.92rem' }}>
                    {hintText}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
                <button type="button" className="pill-button" disabled={idx === 0} onClick={() => setIdx((i) => i - 1)}>
                  Previous
                </button>
                {idx < questions.length - 1 ? (
                  <button type="button" className="pill-button primary" onClick={() => setIdx((i) => i + 1)}>
                    Next Question
                  </button>
                ) : (
                  <button type="button" className="pill-button primary" disabled={submitting} onClick={handleSubmit}>
                    {submitting ? 'Saving...' : 'Finish Practice'}
                  </button>
                )}
              </div>
            </>
          ) : (
            <div>No practice questions available.</div>
          )}
        </div>
      )}

      {tab === 'fluency' && (
        <div className="surface-card" style={{ padding: 20, display: 'grid', gap: 'var(--space-4)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <strong>Read this passage aloud:</strong>
            <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ fontSize: '0.82rem', color: 'var(--text-2)' }}>
                Language{' '}
                <select
                  value={fluencyLang}
                  onChange={(e) => { setFluencyLang(e.target.value); setPassageIdx(0); setFluencyResult(null) }}
                  style={{ padding: '6px 10px', borderRadius: 'var(--radius-frame)', border: '1px solid var(--border)' }}
                >
                  {FLUENCY_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>{l.label}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="pill-button"
                onClick={() => { setPassageIdx((p) => (p + 1) % passages.length); setFluencyResult(null) }}
              >
                Switch Passage
              </button>
            </div>
          </div>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-2)' }}>
            {currentPassage.title} · about {currentPassage.targetLength} words
          </div>
          <div style={{ padding: 16, borderRadius: 'var(--radius-frame)', background: 'var(--bg)', fontSize: '1.1rem', lineHeight: 1.65 }}>
            {currentPassage.text}
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center' }}>
            <TtsButton text={currentPassage.text} language={fluencyLang} panelId="daily-practice-fluency" />
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            {!recording ? (
              <button type="button" className="pill-button primary" onClick={startRecording}>
                <Microphone size={18} weight="fill" />
                <span>Start Reading Aloud</span>
              </button>
            ) : (
              <button type="button" className="pill-button primary" onClick={stopRecording}>
                <StopCircle size={18} weight="fill" />
                <span>Stop &amp; Score</span>
              </button>
            )}
          </div>

          <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
            <label style={{ fontSize: '0.82rem', color: 'var(--text-2)' }}>
              Or type/edit what was read (great for quiet classrooms):
            </label>
            <textarea
              rows={2}
              value={spokenText}
              onChange={(e) => setSpokenText(e.target.value)}
              placeholder="Type or paste reading transcript..."
              style={{ width: '100%', padding: 10, borderRadius: 'var(--radius-frame)', border: '1px solid var(--border)' }}
            />
            <button type="button" className="pill-button" disabled={fluencyLoading || !spokenText.trim()} onClick={handleTextFluency}>
              {fluencyLoading ? 'Scoring...' : 'Check Reading Fluency'}
            </button>
          </div>

          {fluencyResult && (
            <div style={{ padding: 14, borderRadius: 'var(--radius-frame)', background: 'var(--surface-selected)', display: 'grid', gap: 'var(--space-2)' }}>
              {typeof fluencyResult.wpm === 'number' && (
                <div style={{ fontWeight: 500 }}>
                  Speed: {fluencyResult.wpm} WPM · Accuracy: {Math.round((fluencyResult.accuracy || 0) * 100)}%
                </div>
              )}
              <div>{fluencyResult.coaching}</div>
              {fluencyResult.missed_words?.length > 0 && (
                <div style={{ fontSize: '0.85rem', color: 'var(--text-2)' }}>
                  Practice words: {fluencyResult.missed_words.join(', ')}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
