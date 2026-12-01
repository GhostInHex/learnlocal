import { useEffect, useRef, useState } from 'react'
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import { reportLiveConfusion, saveBlobAsPdf } from '../api/client'
import {
  LIVE_AUDIO_SAMPLE_RATE, startAudioCapture as startSharedCapture, stopAudioCapture as stopSharedCapture,
  drainPcmToWavBlob as drainSharedPcm,
} from '../utils/audioCapture'
import ListenIdle from '../features/liveTranslator/ListenIdle'
import ListenRecording from '../features/liveTranslator/ListenRecording'
import ListenNotes from '../features/liveTranslator/ListenNotes'
import LiveClassSession from '../features/liveTranslator/LiveClassSession'
import { cleanChunkOutput, cleanOutput } from '../features/liveTranslator/shared'
import { useTTS } from '../hooks/useTTS'

// ── Main component ──
export default function LiveTranslator() {
  const { student, studentId } = useOutletContext()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const selectedSessionId = searchParams.get('session')

  // Phase: "idle" | "recording" | "ending" | "notes"
  const [phase, setPhase] = useState('idle')
  const [sessionId, setSessionId] = useState(null)
  const [targetLanguage, setTargetLanguage] = useState(student?.language || 'en')
  const [lessonLanguage, setLessonLanguage] = useState('en')
  const [languages, setLanguages] = useState([])
  const [chunks, setChunks] = useState([])
  const [isProcessingChunk, setIsProcessingChunk] = useState(false)
  const [notesText, setNotesText] = useState('')
  const [transcriptText, setTranscriptText] = useState('')
  const [detectedTeacherLanguage, setDetectedTeacherLanguage] = useState('en')
  const [pastSessions, setPastSessions] = useState([])
  const [loadingPast, setLoadingPast] = useState(false)
  const [isDownloadingNotes, setIsDownloadingNotes] = useState(false)
  const [isDownloadingTranscript, setIsDownloadingTranscript] = useState(false)
  const [pdfToast, setPdfToast] = useState(null)
  const [micError, setMicError] = useState(null)
  const [translatorPreparing, setTranslatorPreparing] = useState(false)
  const [translatorStatusText, setTranslatorStatusText] = useState('Getting live translation ready')
  const [translationProgress, setTranslationProgress] = useState(0)
  const [translationStatusText, setTranslationStatusText] = useState('')
  const [originalTranscriptText, setOriginalTranscriptText] = useState('')
  const [translatedTranscriptText, setTranslatedTranscriptText] = useState('')
  const [isFinalizing, setIsFinalizing] = useState(false)
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth)
  const [recordingTab, setRecordingTab] = useState('translation')
  const [notesTab, setNotesTab] = useState('notes')
  const isCompact = viewportWidth < 860
  const tts = useTTS()

  // ── Shared Live Class Together (teacher-led) join state ─────────────────
  const [activeSessions, setActiveSessions] = useState([])
  const [joinedSession, setJoinedSession] = useState(null) // {session_id, title, source_language, status}
  const [joinLang, setJoinLang] = useState(student?.language || 'en')
  const [joiningId, setJoiningId] = useState(null)
  const [liveChunks, setLiveChunks] = useState([])
  const [liveStatus, setLiveStatus] = useState(null)
  const [liveNotes, setLiveNotes] = useState('')
  const [liveSourceChunks, setLiveSourceChunks] = useState([])
  const [liveError, setLiveError] = useState(null)
  const [isDownloadingLiveNotes, setIsDownloadingLiveNotes] = useState(false)
  const [isDownloadingLiveTranscript, setIsDownloadingLiveTranscript] = useState(false)
  const [livePdfToast, setLivePdfToast] = useState(null)
  const [liveNotesTab, setLiveNotesTab] = useState('notes') // compact mode tab
  const [liveNotesStreaming, setLiveNotesStreaming] = useState(false)
  const [pastLiveSessions, setPastLiveSessions] = useState([])
  const [loadingPastLive, setLoadingPastLive] = useState(false)
  const liveSSEAbortRef = useRef(null)

  // ── Confusion pulse (30s student cooldown, server-enforced) ──
  const [confusionState, setConfusionState] = useState('idle') // idle | sending | cooldown | rate_limited
  const confusionCooldownRef = useRef(null)

  useEffect(() => () => { if (confusionCooldownRef.current) clearTimeout(confusionCooldownRef.current) }, [])

  // Refs
  const sessionIdRef = useRef(null)
  async function handleConfusionPulse() {
    if (!joinedSession || confusionState === 'sending' || confusionState === 'cooldown') return
    const sid = joinedSession.session_id || joinedSession.id
    if (!sid) { setLiveError('That class is no longer available. Please leave and join again.'); return }
    setConfusionState('sending')
    try {
      const res = await reportLiveConfusion(sid, studentId)
      if (res?.rate_limited) {
        setConfusionState('rate_limited')
        if (confusionCooldownRef.current) clearTimeout(confusionCooldownRef.current)
        confusionCooldownRef.current = setTimeout(() => setConfusionState('idle'), 30000)
      } else {
        setConfusionState('cooldown')
        if (confusionCooldownRef.current) clearTimeout(confusionCooldownRef.current)
        confusionCooldownRef.current = setTimeout(() => setConfusionState('idle'), 30000)
      }
    } catch (err) {
      setConfusionState('idle')
      setLiveError(err?.message || 'Your message did not send. Please try again in a moment.')
    }
  }
  const streamRef = useRef(null)
  const audioCaptureRef = useRef(null)
  const pcmChunksRef = useRef([])
  const sampleRateRef = useRef(LIVE_AUDIO_SAMPLE_RATE)
  const chunksRef = useRef([])
  const inFlightRef = useRef(0)
  const chunkWaitersRef = useRef([])
  const chunkIndexRef = useRef(0)
  const leftPanelRef = useRef(null)
  const rightPanelRef = useRef(null)
  const chunkCountRef = useRef(0)
  const finalizingRef = useRef(false)
  const rawTranscriptPartsRef = useRef([])
  const pcmTimerRef = useRef(null)

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  function replaceChunks(next) {
    chunksRef.current = next
    setChunks(next)
  }

  function setChunkAt(index, chunk) {
    const next = [...chunksRef.current]
    next[index] = { ...(next[index] || {}), ...cleanChunkOutput(chunk) }
    chunksRef.current = next
    setChunks(next)
  }

  function createChunkCommitter(index) {
    let scheduled = false
    let translatedText = chunksRef.current[index]?.translated || ''
    const commit = () => {
      scheduled = false
      setChunkAt(index, { translated: cleanOutput(translatedText) })
    }
    return {
      append(token) {
        translatedText += token
        if (!scheduled) {
          scheduled = true
          requestAnimationFrame(commit)
        }
      },
      flush(finalText) {
        if (typeof finalText === 'string') translatedText = finalText
        if (scheduled) scheduled = false
        setChunkAt(index, { translated: cleanOutput(translatedText) })
      },
      value() {
        return translatedText
      },
    }
  }

  function resolveChunkWaiters() {
    const waiters = chunkWaitersRef.current
    chunkWaitersRef.current = []
    waiters.forEach(resolve => resolve())
  }

  function enqueueChunk(item) {
    inFlightRef.current += 1
    setIsProcessingChunk(true)
    sendChunk(item.wavBlob, item.idx, item.sessionId, item.targetLanguage, item.lessonLanguage).finally(() => {
      inFlightRef.current = Math.max(0, inFlightRef.current - 1)
      if (inFlightRef.current === 0) {
        setIsProcessingChunk(false)
        resolveChunkWaiters()
      }
    })
  }

  async function waitForQueuedChunks() {
    if (inFlightRef.current === 0) return
    await new Promise(resolve => chunkWaitersRef.current.push(resolve))
  }

  async function startAudioCapture(micStream) {
    audioCaptureRef.current = await startSharedCapture(micStream, pcmChunksRef, sampleRateRef)
  }

  async function stopAudioCapture() {
    await stopSharedCapture(audioCaptureRef.current, pcmChunksRef)
    audioCaptureRef.current = null
  }

  function drainPcmToWavBlob() {
    return drainSharedPcm(pcmChunksRef, sampleRateRef)
  }

  // ── Poll for active teacher-led sessions ──────────────────────
  useEffect(() => {
    if (joinedSession) return
    let active = true
    async function poll() {
      try {
        const res = await fetch('/api/live-class/active')
        if (res.ok && active) {
          const data = await res.json()
          setActiveSessions(Array.isArray(data) ? data : [])
        }
      } catch (_) {}
    }
    poll()
    const id = setInterval(poll, 10000)
    return () => { active = false; clearInterval(id) }
  }, [joinedSession])

  async function joinLiveSession(sessionId) {
    setJoiningId(sessionId)
    try {
      await fetch(`/api/live-class/${sessionId}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: studentId, target_language: joinLang }),
      })
      const session = activeSessions.find(s => s.id === sessionId)
      setJoinedSession({ session_id: sessionId, ...(session || {}), status: session?.status || 'active' })
      setLiveChunks([])
      setLiveStatus(session?.status || 'active')
      setLiveNotes('')
      startLiveStream(sessionId, joinLang)
    } catch (err) {
      setMicError('We could not join that class just now. Please try again in a moment.')
    }
    setJoiningId(null)
  }

  function startLiveStream(sid, lang) {
    liveSSEAbortRef.current?.abort()
    const ctrl = new AbortController()
    liveSSEAbortRef.current = ctrl
    ;(async () => {
      try {
        const url = `/api/live-class/${sid}/stream?student_id=${encodeURIComponent(studentId)}&target_language=${encodeURIComponent(lang)}`
        const res = await fetch(url, { signal: ctrl.signal })
        if (!res.ok) {
          setLiveError('We could not connect to the class just now. Please leave and join again.')
          return
        }
        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let buf = ''
        let sessionEnded = false
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          buf += decoder.decode(value, { stream: true })
          const lines = buf.split('\n')
          buf = lines.pop()
          for (const line of lines) {
            if (!line.startsWith('data: ')) continue
            try {
              const ev = JSON.parse(line.slice(6))
              if (ev.type === 'translated_chunk') {
                setLiveChunks(prev => {
                  const exists = prev.find(c => c.chunk_index === ev.chunk_index)
                  if (exists) return prev
                  return [...prev, { chunk_index: ev.chunk_index, text: cleanOutput(ev.text), timestamp: ev.timestamp }]
                    .sort((a, b) => a.chunk_index - b.chunk_index)
                })
              }
              if (ev.type === 'session_status') {
                setLiveStatus(ev.status)
                setJoinedSession(prev => prev ? { ...prev, status: ev.status } : prev)
                if (ev.status === 'ended' && !sessionEnded) {
                  sessionEnded = true
                  // Fetch original source chunks for the post-session view
                  fetch(`/api/live-class/${sid}/source-chunks`)
                    .then(r => r.ok ? r.json() : [])
                    .then(data => { if (Array.isArray(data)) setLiveSourceChunks(data) })
                    .catch(() => {})
                  // Stream notes word-by-word
                  streamLiveClassNotes(sid, lang)
                }
              } else if (ev.type === 'notes_ready' && ev.notes_text) {
                setLiveNotes(cleanOutput(ev.notes_text))
                setLiveNotesStreaming(false)
              }
            } catch (_) {}
          }
        }
      } catch (err) {
        if (err?.name !== 'AbortError') setLiveError('The connection paused. Please rejoin when you are ready.')
      }
    })()
  }

  async function changeLiveLanguage(lang) {
    if (!joinedSession) return
    setJoinLang(lang)
    setLiveChunks([])
    try {
      await fetch(`/api/live-class/${joinedSession.session_id}/language`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: studentId, target_language: lang }),
      })
    } catch (_) {}
    startLiveStream(joinedSession.session_id, lang)
  }

  async function leaveLiveSession() {
    if (!joinedSession) return
    liveSSEAbortRef.current?.abort()
    try {
      await fetch(`/api/live-class/${joinedSession.session_id}/leave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: studentId }),
      })
    } catch (_) {}
    setJoinedSession(null)
    setLiveChunks([])
    setLiveStatus(null)
    setLiveNotes('')
    setLiveSourceChunks([])
    setLiveError(null)
    setLiveNotesStreaming(false)
    loadPastLiveSessions()
  }

  async function loadPastLiveSessions() {
    setLoadingPastLive(true)
    try {
      const r = await fetch(`/api/live-class/student/${studentId}/sessions`)
      if (r.ok) {
        const data = await r.json()
        setPastLiveSessions(Array.isArray(data) ? data : [])
      }
    } catch (_) {}
    setLoadingPastLive(false)
  }

  async function loadPastLiveSession(sessionId, targetLang) {
    setLiveError(null)
    setLiveNotes('')
    setLiveChunks([])
    setLiveSourceChunks([])
    setLiveNotesStreaming(false)
    setJoinedSession({ session_id: sessionId, status: 'ended', _isPast: true })
    setLiveStatus('ended')

    // Load translated chunks
    try {
      const r = await fetch(`/api/live-class/${sessionId}/translations?target_language=${encodeURIComponent(targetLang)}`)
      if (r.ok) {
        const data = await r.json()
        if (Array.isArray(data)) {
          setLiveChunks(data.map(c => ({ chunk_index: c.chunk_index, text: cleanOutput(c.translated_text), timestamp: c.created_at })))
        }
      }
    } catch (_) {}

    // Load source chunks
    try {
      const r2 = await fetch(`/api/live-class/${sessionId}/source-chunks`)
      if (r2.ok) {
        const data2 = await r2.json()
        if (Array.isArray(data2)) setLiveSourceChunks(data2)
      }
    } catch (_) {}

    // Stream notes
    setLiveNotesStreaming(true)
    try {
      const r3 = await fetch(`/api/live-class/${sessionId}/notes-stream?target_language=${encodeURIComponent(targetLang)}`)
      if (!r3.ok) { setLiveNotesStreaming(false); return }
      const reader = r3.body.getReader()
      const decoder = new TextDecoder()
      let buf = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        const lines = buf.split('\n')
        buf = lines.pop() ?? ''
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const ev = JSON.parse(line.slice(6))
            if (ev.type === 'token') setLiveNotes(prev => prev + ev.content)
            else if (ev.type === 'done') { setLiveNotes(prev => cleanOutput(prev)); setLiveNotesStreaming(false) }
            else if (ev.type === 'error') { setLiveError(ev.message); setLiveNotesStreaming(false) }
          } catch (_) {}
        }
      }
    } catch (_) {
      setLiveNotesStreaming(false)
    }
  }

  async function streamLiveClassNotes(sessionId, targetLang) {
    setLiveNotesStreaming(true)
    let gotNotes = false
    try {
      const r = await fetch(`/api/live-class/${sessionId}/notes-stream?target_language=${encodeURIComponent(targetLang)}`)
      if (!r.ok) { setLiveNotesStreaming(false); pollForNotes(sessionId, targetLang); return }
      const reader = r.body.getReader()
      const decoder = new TextDecoder()
      let buf = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        const lines = buf.split('\n')
        buf = lines.pop() ?? ''
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const ev = JSON.parse(line.slice(6))
            if (ev.type === 'token') { setLiveNotes(prev => prev + ev.content); gotNotes = true }
            else if (ev.type === 'done') { setLiveNotes(prev => cleanOutput(prev)); setLiveNotesStreaming(false); gotNotes = true }
            else if (ev.type === 'error') { setLiveNotesStreaming(false) }
          } catch (_) {}
        }
      }
    } catch (_) {
      setLiveNotesStreaming(false)
    }
    // If stream closed without delivering notes (timed out server-side), poll the REST endpoint.
    if (!gotNotes) pollForNotes(sessionId, targetLang)
  }

  async function pollForNotes(sessionId, targetLang) {
    for (let i = 0; i < 36; i++) { // 36 × 10s = 6 min max
      await new Promise(res => setTimeout(res, 10000))
      try {
        const r = await fetch(`/api/live-class/${sessionId}/notes?target_language=${encodeURIComponent(targetLang)}`)
        if (r.ok) {
          const data = await r.json()
          if (data?.notes_text) {
            setLiveNotes(cleanOutput(data.notes_text))
            setLiveNotesStreaming(false)
            return
          }
        }
      } catch (_) {}
    }
    setLiveNotesStreaming(false)
  }

  async function downloadLivePdf(exportType) {
    if (exportType === 'notes') setIsDownloadingLiveNotes(true)
    else setIsDownloadingLiveTranscript(true)
    try {
      const r = await fetch('/api/live-class/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: joinedSession.session_id,
          student_id: studentId,
          export_type: exportType,
          target_language: joinLang,
        }),
      })
      if (!r.ok) {
        let msg = 'Your PDF did not download this time. Please try again in a moment.'
        try { const b = await r.json(); msg = b.detail || b.message || msg } catch (_) {}
        setLivePdfToast({ ok: false, msg })
        setTimeout(() => setLivePdfToast(null), 5000)
        return
      }
      const blob = await r.blob()
      const disp = r.headers.get('Content-Disposition') || ''
      const match = disp.match(/filename="?([^";]+)"?/)
      const filename = match?.[1]?.trim() || `learnlocal_live_${exportType}.pdf`
      const result = await saveBlobAsPdf(blob, filename)
      setLivePdfToast({ ok: true, msg: result?.path ? 'Saved to your Downloads' : 'Your PDF is saved' })
      setTimeout(() => setLivePdfToast(null), 3500)
    } catch (_) {
      setLivePdfToast({ ok: false, msg: 'That download did not finish. Please try again in a moment.' })
      setTimeout(() => setLivePdfToast(null), 5000)
    } finally {
      if (exportType === 'notes') setIsDownloadingLiveNotes(false)
      else setIsDownloadingLiveTranscript(false)
    }
  }

  // Load languages
  useEffect(() => {
    fetch('/api/feature1/languages').then(r => r.json()).then(setLanguages).catch(() => {})
  }, [])

  useEffect(() => {
    fetch('/api/translate/warmup', { method: 'POST' }).catch(() => {})
  }, [])

  useEffect(() => {
    if (student?.language) setTargetLanguage(student.language)
  }, [student])

  // Load past session if ?session= param present
  useEffect(() => {
    if (selectedSessionId) loadPastSession(selectedSessionId)
    else loadPastSessions()
    loadPastLiveSessions()
  }, [studentId, selectedSessionId])

  async function loadPastSessions() {
    setLoadingPast(true)
    try {
      const r = await fetch(`/api/translate/sessions/${studentId}`)
      const data = await r.json()
      setPastSessions(Array.isArray(data) ? data : [])
    } catch (_) {}
    setLoadingPast(false)
  }

  async function loadPastSession(sid) {
    try {
      setMicError(null)
      setNotesText('')
      setTranscriptText('')
      const r = await fetch(`/api/translate/${sid}`)
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const data = await r.json()
      setSessionId(sid)
      sessionIdRef.current = sid
      setNotesText(cleanOutput(data.notes_text))
      setTargetLanguage(data.notes_language || 'en')
      const ch = Array.isArray(data.translated_chunks) ? data.translated_chunks : []
      replaceChunks(ch.map(cleanChunkOutput))
      const original = data.raw_transcript || ch.map(c => c.original).filter(Boolean).join('\n\n')
      const translated = cleanOutput(ch.map(c => c.translated).filter(Boolean).join('\n\n'))
      setOriginalTranscriptText(original)
      setTranslatedTranscriptText(translated)
      setTranscriptText(translated || original)
      setPhase('notes')
    } catch (_) {
      setMicError('That saved class did not open. Please refresh the page and try again.')
    }
  }

  function openPastSession(sid) {
    navigate(`/student/${studentId}/live-translator?session=${sid}`)
    loadPastSession(sid)
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  async function fetchTranslatorStatus() {
    const response = await fetch('/api/translate/status')
    if (!response.ok) return null
    return response.json()
  }

  async function ensureTranslatorReady() {
    setMicError(null)
    let status = await fetchTranslatorStatus().catch(() => null)
    if (status?.ready) return true

    setTranslatorPreparing(true)
    setTranslatorStatusText('Getting live translation ready')
    await fetch('/api/translate/warmup', { method: 'POST' }).catch(() => {})

    const startedAt = Date.now()
    while (Date.now() - startedAt < 180000) {
      status = await fetchTranslatorStatus().catch(() => null)
      if (status?.ready) {
        setTranslatorPreparing(false)
        return true
      }
      if (status?.error && !status.loading) {
        setTranslatorPreparing(false)
        setMicError('Listening did not start this time. Please ask for help, then try again.')
        return false
      } else if (status?.error) {
        setTranslatorStatusText('Still getting listening ready for you…')
      } else if (status?.loading) {
        setTranslatorStatusText(`Getting ${status.model || 'listening'} ready for you…`)
      }
      await sleep(1000)
    }

    setTranslatorPreparing(false)
    setMicError('Live translation needs a little more time. Please wait a moment and try again.')
    return false
  }

  // ── Recording ────────────────────────────────────────────────
  async function startRecording() {
    setMicError(null)

    // getUserMedia requires a secure context (HTTPS or localhost).
    // Students connecting over plain http://IP:8000 must use the HTTPS port instead.
    if (!window.isSecureContext) {
      setMicError(
        'This works best inside LearnLocal. If you are in a lesson, ask your teacher to start a live class and you can join right away.'
      )
      return
    }

    if (!(await ensureTranslatorReady())) {
      return
    }
    let micStream
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true })
      await startAudioCapture(micStream)
    } catch (err) {
      if (micStream) micStream.getTracks().forEach(t => t.stop())
      const msg = err?.name === 'NotFoundError'
        ? 'We could not find a microphone. Please plug one in, then try again.'
        : 'Your microphone is turned off for this page. Please allow it in your browser settings, then try again.'
      setMicError(msg)
      return
    }

    // Create session
    const r = await fetch('/api/translate/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student_id: studentId, target_language: targetLanguage }),
    })
    const { session_id } = await r.json()
    setSessionId(session_id)
    sessionIdRef.current = session_id
    chunkIndexRef.current = 0
    chunkCountRef.current = 0
    inFlightRef.current = 0
    chunkWaitersRef.current = []
    rawTranscriptPartsRef.current = []
    finalizingRef.current = false
    setIsProcessingChunk(false)
    setTranslationProgress(0)
    setTranslationStatusText('')
    setOriginalTranscriptText('')
    setTranslatedTranscriptText('')
    setTranscriptText('')
    setNotesText('')
    setIsFinalizing(false)
    replaceChunks([])
    setDetectedTeacherLanguage('en')

    streamRef.current = micStream
    recorderRef.current = null
    if (pcmTimerRef.current) clearInterval(pcmTimerRef.current)
    pcmTimerRef.current = setInterval(() => {
      const wavBlob = drainPcmToWavBlob()
      if (wavBlob && wavBlob.size > 44) {
        const idx = chunkIndexRef.current++
        enqueueChunk({
          wavBlob,
          idx,
          sessionId: session_id,
          targetLanguage,
          lessonLanguage,
        })
      }
    }, 2500)
    setPhase('recording')
  }

  async function sendChunk(wavBlob, idx, sid, lang, hintLang) {
    try {
      const fd = new FormData()
      fd.append('audio', wavBlob, `chunk-${idx}.wav`)
      fd.append('session_id', sid)
      fd.append('target_language', lang)
      fd.append('chunk_index', String(idx))
      if (hintLang) fd.append('hint_language', hintLang)

      const response = await fetch('/api/translate/chunk', { method: 'POST', body: fd })
      if (!response.ok) {
        console.error('[Chunk] POST issue', idx, response.status)
        return
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let chunkCommitter = null
      let doneReceived = false

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const event = JSON.parse(line.slice(6))
            if (event.type === 'skip') break
            if (event.type === 'original') {
              const timestamp = new Date().toTimeString().slice(0, 5)
              if (idx === 0 && event.detected_language) {
                setDetectedTeacherLanguage(event.detected_language)
              }
              rawTranscriptPartsRef.current.push(event.content)
              setChunkAt(idx, {
                index: idx,
                original: event.content,
                translated: '',
                timestamp,
                detected_language: event.detected_language,
              })
              chunkCommitter = createChunkCommitter(idx)
            } else if (event.type === 'translated_token') {
              if (!chunkCommitter) chunkCommitter = createChunkCommitter(idx)
              chunkCommitter.append(event.content || '')
            } else if (event.type === 'translated_chunk') {
              const translatedChunk = event.chunk || {}
              if (!chunkCommitter) chunkCommitter = createChunkCommitter(idx)
              chunkCommitter.flush(translatedChunk.translated || chunkCommitter.value())
              setChunkAt(translatedChunk.index ?? idx, translatedChunk)
              scrollPanelsToChunk(translatedChunk.index ?? idx)
            } else if (event.type === 'model_switch') {
              window.dispatchEvent(new CustomEvent('learnlocal:model-switch', { detail: event }))
            } else if (event.type === 'done') {
              doneReceived = true
              chunkCountRef.current++
              // Scroll panels to bottom
              scrollPanelsToChunk(idx)
            }
          } catch (_) {}
        }
      }
      if (!doneReceived && chunkCommitter) {
        chunkCommitter.flush()
      }
    } catch (err) {
      console.error('[Chunk] processing issue', idx, err)
    }
  }

  function scrollPanelsToChunk(idx) {
    requestAnimationFrame(() => {
      const leftEl = leftPanelRef.current?.querySelector(`[data-chunk="${idx}"]`)
      const rightEl = rightPanelRef.current?.querySelector(`[data-chunk="${idx}"]`)
      leftEl?.scrollIntoView({ behavior: 'smooth', block: 'end' })
      rightEl?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    })
  }

  async function stopListeningAndTranslate() {
    if (finalizingRef.current || !sessionId) return
    finalizingRef.current = true
    setIsFinalizing(true)
    setTranslationProgress(0)
    setTranslationStatusText('Wrapping up and writing down everything')

    if (pcmTimerRef.current) { clearInterval(pcmTimerRef.current); pcmTimerRef.current = null }
    recorderRef.current = null
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
    await stopAudioCapture()
    await waitForQueuedChunks()

    setTranslationProgress(100)
    setTranslationStatusText('Making your study notes')

    const finalChunks = chunksRef.current.filter(c => c?.original).map(cleanChunkOutput)
    const rawTranscript = rawTranscriptPartsRef.current.join('\n\n')
    const translatedTranscript = cleanOutput(finalChunks.map(c => c.translated || c.original).filter(Boolean).join('\n\n'))
    setOriginalTranscriptText(rawTranscript)
    setTranslatedTranscriptText(translatedTranscript)
    setTranscriptText(translatedTranscript || rawTranscript)

    try {
      const response = await fetch('/api/translate/end', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          target_language: targetLanguage,
          student_id: studentId,
          raw_transcript: rawTranscript,
          translated_chunks: finalChunks,
        }),
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
    } catch (_) {
      setMicError('Your notes did not start this time. Please tap Finish again.')
      setIsFinalizing(false)
      finalizingRef.current = false
      return
    }

    setPhase('notes')
    streamNotes(sessionId)
  }

  async function streamNotes(sid) {
    try {
      const response = await fetch(`/api/translate/${sid}/notes`)
      if (!response.ok) return
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const event = JSON.parse(line.slice(6))
            if (event.type === 'token') {
              setNotesText(prev => prev + event.content)
            } else if (event.type === 'done') {
              setNotesText(prev => cleanOutput(prev))
              setIsFinalizing(false)
              finalizingRef.current = false
            } else if (event.type === 'error') {
              setMicError(event.message || 'Your notes did not come through this time.')
              setIsFinalizing(false)
              finalizingRef.current = false
            }
          } catch (_) {}
        }
      }
    } catch (_) {
      setIsFinalizing(false)
      finalizingRef.current = false
    }
  }

  // ── PDF download ─────────────────────────────────────────────
  async function downloadPdf(exportType) {
    if (exportType === 'notes') setIsDownloadingNotes(true)
    else setIsDownloadingTranscript(true)
    try {
      const r = await fetch('/api/translate/export-notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, export_type: exportType }),
      })
      if (!r.ok) {
        let message = 'Your PDF did not download this time. Please try again in a moment.'
        try {
          const body = await r.json()
          message = body.detail || body.message || message
        } catch (_) {}
        setPdfToast({ ok: false, msg: message })
        setTimeout(() => setPdfToast(null), 5000)
        return
      }
      const blob = await r.blob()
      const disp = r.headers.get('Content-Disposition') || ''
      const match = disp.match(/filename="?([^";]+)"?/)
      const filename = match?.[1]?.trim() || `learnlocal_${exportType}.pdf`
      const result = await saveBlobAsPdf(blob, filename)
      setPdfToast({ ok: true, msg: result?.path ? 'Saved to your Downloads' : 'Your PDF is saved' })
      setTimeout(() => setPdfToast(null), 4000)
    } catch (_) {
      setPdfToast({ ok: false, msg: 'Your PDF did not download this time. Please try again in a moment.' })
      setTimeout(() => setPdfToast(null), 5000)
    } finally {
      if (exportType === 'notes') setIsDownloadingNotes(false)
      else setIsDownloadingTranscript(false)
    }
  }

  function handleStartNew() {
    setPhase('idle')
    setNotesText('')
    setTranscriptText('')
    setOriginalTranscriptText('')
    setTranslatedTranscriptText('')
    setTranslationProgress(0)
    setTranslationStatusText('')
    setIsFinalizing(false)
    finalizingRef.current = false
    replaceChunks([])
    loadPastSessions()
    navigate(`/student/${studentId}/live-translator`)
  }

  // ── JOINED TEACHER SESSION VIEW ───────────────────────────────
  if (joinedSession) {
    return (
      <LiveClassSession
        joinedSession={joinedSession}
        liveStatus={liveStatus}
        liveChunks={liveChunks}
        liveNotes={liveNotes}
        liveSourceChunks={liveSourceChunks}
        liveError={liveError}
        joinLang={joinLang}
        languages={languages}
        confusionState={confusionState}
        isCompact={isCompact}
        liveNotesTab={liveNotesTab}
        isDownloadingLiveNotes={isDownloadingLiveNotes}
        isDownloadingLiveTranscript={isDownloadingLiveTranscript}
        livePdfToast={livePdfToast}
        tts={tts}
        onLeave={leaveLiveSession}
        onConfusion={handleConfusionPulse}
        onSetJoinLang={changeLiveLanguage}
        onDownloadLivePdf={downloadLivePdf}
        onSetLiveNotesTab={setLiveNotesTab}
      />
    )
  }

  // ── IDLE PHASE ────────────────────────────────────────────────
  if (phase === 'idle') {
    return (
      <ListenIdle
        translatorPreparing={translatorPreparing}
        translatorStatusText={translatorStatusText}
        activeSessions={activeSessions}
        joiningId={joiningId}
        joinLang={joinLang}
        languages={languages}
        micError={micError}
        targetLanguage={targetLanguage}
        lessonLanguage={lessonLanguage}
        pastSessions={pastSessions}
        loadingPast={loadingPast}
        pastLiveSessions={pastLiveSessions}
        loadingPastLive={loadingPastLive}
        onJoinSession={joinLiveSession}
        onSetJoinLang={setJoinLang}
        onStartRecording={startRecording}
        onSetTargetLanguage={setTargetLanguage}
        onSetLessonLanguage={setLessonLanguage}
        onOpenPastSession={openPastSession}
        onLoadPastLiveSession={loadPastLiveSession}
      />
    )
  }

  // ── RECORDING + ENDING PHASES ─────────────────────────────────
  if (phase === 'recording' || phase === 'ending') {
    return (
      <ListenRecording
        phase={phase}
        isCompact={isCompact}
        recordingTab={recordingTab}
        chunks={chunks}
        isProcessingChunk={isProcessingChunk}
        isFinalizing={isFinalizing}
        translationProgress={translationProgress}
        translationStatusText={translationStatusText}
        targetLanguage={targetLanguage}
        lessonLanguage={lessonLanguage}
        languages={languages}
        leftPanelRef={leftPanelRef}
        rightPanelRef={rightPanelRef}
        onSetRecordingTab={setRecordingTab}
        onStop={stopListeningAndTranslate}
      />
    )
  }

  // ── NOTES PHASE ───────────────────────────────────────────────
  if (phase === 'notes') {
    return (
      <ListenNotes
        isCompact={isCompact}
        notesTab={notesTab}
        notesText={notesText}
        transcriptText={transcriptText}
        targetLanguage={targetLanguage}
        isDownloadingNotes={isDownloadingNotes}
        isDownloadingTranscript={isDownloadingTranscript}
        pdfToast={pdfToast}
        tts={tts}
        onDownloadPdf={downloadPdf}
        onStartNew={handleStartNew}
        onSetNotesTab={setNotesTab}
      />
    )
  }

  return null
}
