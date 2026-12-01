import { useState, useRef, useEffect } from 'react'
import { Radio, StopCircle, Pause, Play, Copy, Users, CheckCircle, DownloadSimple as Download, FileText } from '@phosphor-icons/react'
import {
  startLiveClass, pauseLiveClass, resumeLiveClass, endLiveClass,
  getLiveClassStreamToken, saveBlobAsPdf, getLiveConfusionStats, reExplainLiveClass,
  getLiveTranslationStatus, warmupLiveTranslation,
} from '../api/client'
import {
  LIVE_AUDIO_SAMPLE_RATE, startAudioCapture, stopAudioCapture, drainPcmToWavBlob,
} from '../utils/audioCapture'
import Spinner from '../components/Spinner'
import TtsButton from '../components/TtsButton'

// Same order as app/core/languages.py: English, Indian languages,
// then Arabic and famous languages, then the rest.
const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'kn', name: 'Kannada' }, { code: 'hi', name: 'Hindi' },
  { code: 'mr', name: 'Marathi' }, { code: 'te', name: 'Telugu' },
  { code: 'ta', name: 'Tamil' }, { code: 'gu', name: 'Gujarati' },
  { code: 'pa', name: 'Punjabi' }, { code: 'bn', name: 'Bengali' },
  { code: 'ml', name: 'Malayalam' }, { code: 'or', name: 'Odia (Oriya)' },
  { code: 'as', name: 'Assamese' },
  { code: 'ar', name: 'Arabic' }, { code: 'fa', name: 'Dari / Farsi' },
  { code: 'fr', name: 'French' }, { code: 'es', name: 'Spanish' },
  { code: 'de', name: 'German' }, { code: 'it', name: 'Italian' },
  { code: 'pt', name: 'Portuguese' }, { code: 'ru', name: 'Russian' },
  { code: 'zh', name: 'Chinese (Simplified)' }, { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' }, { code: 'tr', name: 'Turkish' },
  { code: 'ur', name: 'Urdu' }, { code: 'id', name: 'Indonesian' },
  { code: 'nl', name: 'Dutch' },
  { code: 'ps', name: 'Pashto' }, { code: 'sw', name: 'Swahili' },
  { code: 'so', name: 'Somali' }, { code: 'am', name: 'Amharic' },
  { code: 'si', name: 'Sinhala' }, { code: 'my', name: 'Burmese' },
]

function getHttpsUrl() {
  return `https://${window.location.hostname}:8443${window.location.pathname}`
}

export default function LiveClassTeacherPanel({ onEnd }) {
  const [phase, setPhase] = useState('setup') // setup | recording | ended
  const [form, setForm] = useState({ title: '', subject: '', source_language: 'en' })
  const [formError, setFormError] = useState('')
  const [starting, setStarting] = useState(false)

  const [sessionId, setSessionId] = useState(null)
  const [joinCode, setJoinCode] = useState('')
  const [sessionStatus, setSessionStatus] = useState('active') // active | paused | ended
  const [sourceChunks, setSourceChunks] = useState([]) // {chunk_index, text}
  const [stats, setStats] = useState({ participant_count: 0, languages: {} })
  const [chunkIndex, setChunkIndex] = useState(0)
  const [micError, setMicError] = useState('')
  const [isRecording, setIsRecording] = useState(false)
  const [copied, setCopied] = useState(false)
  const [confusion, setConfusion] = useState(null)
  const [reExplaining, setReExplaining] = useState(false)
  const [manualText, setManualText] = useState('')
  const [asrWarn, setAsrWarn] = useState(false)
  const [asrStatus, setAsrStatus] = useState('unknown')
  const [asrDetail, setAsrDetail] = useState('')
  const [retryingAsr, setRetryingAsr] = useState(false)
  const [sendingManual, setSendingManual] = useState(false)
  const [browserStt, setBrowserStt] = useState(false)
  const [browserInterim, setBrowserInterim] = useState('')
  const [sttUnsupported, setSttUnsupported] = useState(false)

  useEffect(() => {
    if (phase !== 'recording' || !sessionId) return undefined
    let active = true
    const poll = () => {
      getLiveConfusionStats(sessionId).then((d) => { if (active) setConfusion(d) }).catch(() => {})
    }
    poll()
    const id = setInterval(poll, 15000)
    return () => { active = false; clearInterval(id) }
  }, [phase, sessionId])

  useEffect(() => {
    if (phase !== 'recording' || !sessionId) return undefined
    let ok = true
    const readSpeech = (st) => (st && st.speech) || st || {}
    const applySpeech = (speech) => {
      if (speech.ready) { setAsrStatus('ready'); setAsrDetail(''); return true }
      if (speech.loading) {
        setAsrStatus('preparing')
        setAsrDetail(speech.model ? ('Getting ' + speech.model + ' ready...') : 'Getting voice transcription ready...')
        return false
      }
      setAsrStatus('unavailable')
      setAsrDetail(speech.error ? String(speech.error).slice(0, 160) : '')
      return false
    }
    warmupLiveTranslation().catch(() => {})
    getLiveTranslationStatus().then((st) => { if (ok) applySpeech(readSpeech(st)) }).catch(() => {})
    const asrPoll = setInterval(async () => {
      try {
        const st = await getLiveTranslationStatus()
        if (!ok) return
        if (applySpeech(readSpeech(st))) clearInterval(asrPoll)
      } catch (_) {}
    }, 10000)
    const sid2 = setInterval(() => {
      fetch('/api/live-class/' + sessionId + '/participant-stats', {
        headers: { Authorization: 'Bearer ' + (localStorage.getItem('teacher_token') || '') },
      }).then(r => (r.ok ? r.json() : null)).then(d => { if (ok && d && (typeof d.participant_count === 'number')) setStats({ participant_count: d.participant_count, languages: d.languages || {} }) }).catch(() => {})
    }, 15000)
    return () => { ok = false; clearInterval(sid2); clearInterval(asrPoll) }
  }, [phase, sessionId])

  async function retryAsrWarmup() {
    if (retryingAsr) return
    setRetryingAsr(true)
    try { await warmupLiveTranslation() } catch (_) {}
    try {
      const st = await getLiveTranslationStatus()
      const speech = (st && st.speech) || st || {}
      if (speech.ready) { setAsrStatus('ready'); setAsrDetail('') }
      else if (speech.loading) { setAsrStatus('preparing'); setAsrDetail('Still getting voice transcription ready...') }
      else { setAsrStatus('unavailable'); setAsrDetail(speech.error ? String(speech.error).slice(0, 160) : '') }
    } catch (_) {}
    setRetryingAsr(false)
  }

  async function handleReExplain() {
    if (!sessionId) return
    setReExplaining(true)
    try {
      const res = await reExplainLiveClass(sessionId)
      if (res && res.simpler_explanation) {
        const rci = (typeof res.chunk_index === 'number') ? res.chunk_index : -1
        setSourceChunks(prev => ((rci >= 0 && prev.some(c => c.chunk_index === rci)) ? prev : [...prev, { chunk_index: (rci >= 0 ? rci : prev.length), text: res.simpler_explanation }]))
      }
      const n = res?.languages_updated
      setTranscriptToast({ ok: true, msg: typeof n === 'number' ? `Sent a simpler re-explanation to ${n} student language${n === 1 ? '' : 's'}.` : 'Sent a simpler re-explanation to all student languages.' })
      setTimeout(() => setTranscriptToast(null), 4000)
    } catch (err) {
      const msg = err?.message || ''
      const noChunks = /chunk|empty|no speech|nothing/i.test(msg)
      setTranscriptToast({ ok: false, msg: noChunks ? 'Need at least one spoken chunk before re-explaining.' : `Re-explain failed: ${msg || 'network error — try again.'}` })
      setTimeout(() => setTranscriptToast(null), 4000)
    } finally {
      setReExplaining(false)
    }
  }

  // Post-session state
  const [completionStatus, setCompletionStatus] = useState(null)
  const completionPollRef = useRef(null)
  const [isDownloadingTranscript, setIsDownloadingTranscript] = useState(false)
  const [transcriptToast, setTranscriptToast] = useState(null)

  const audioCaptureRef = useRef(null)
  const pcmChunksRef = useRef([])
  const sampleRateRef = useRef(LIVE_AUDIO_SAMPLE_RATE)
  const streamRef = useRef(null)
  const pcmTimerRef = useRef(null)
  const chunkIndexRef = useRef(0)
  const sseAbortRef = useRef(null)
  const browserRecogRef = useRef(null)
  const browserBufferRef = useRef('')
  const browserInterimRef = useRef('')
  const browserFlushTimerRef = useRef(null)
  const browserSidRef = useRef(null)
  const browserActiveRef = useRef(false)
  const isRecordingRef = useRef(false)
  const formLangRef = useRef(form.source_language)
  formLangRef.current = form.source_language
  isRecordingRef.current = isRecording

  // ── Setup ──────────────────────────────────────────────────────
  async function handleStart(e) {
    e.preventDefault()
    if (!form.title.trim()) { setFormError('Give your lesson a title to continue.'); return }
    setFormError('')
    setStarting(true)
    try {
      const { session_id, join_code } = await startLiveClass({
        title: form.title.trim(),
        subject: form.subject.trim(),
        source_language: form.source_language,
      })
      setSessionId(session_id)
      setJoinCode(join_code)
      setPhase('recording')
      await beginRecording(session_id)
    } catch (err) {
      setFormError(err.message || 'The class could not start. Check your connection, then try again.')
    } finally {
      setStarting(false)
    }
  }

  // ── Recording ─────────────────────────────────────────────────
  function sttLangCode(code) {
    const m = { en: 'en-US', si: 'si-LK', ta: 'ta-IN', ar: 'ar-SA', fr: 'fr-FR', sw: 'sw-KE', so: 'so-SO', am: 'am-ET', hi: 'hi-IN', ur: 'ur-PK', fa: 'fa-IR', my: 'my-MM', bn: 'bn-BD', tr: 'tr-TR', ps: 'ps-AF', kn: 'kn-IN' }
    return m[code] || 'en-US'
  }

  async function flushBrowserTranscript() {
    const sid = browserSidRef.current
    let text = (browserBufferRef.current || '').trim()
    if (!text) text = (browserInterimRef.current || '').trim()
    if (!sid || !text) { browserBufferRef.current = ''; browserInterimRef.current = ''; return }
    browserBufferRef.current = ''
    browserInterimRef.current = ''
    setBrowserInterim('')
    try {
      const res = await fetch('/api/live-class/' + sid + '/text-chunk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (localStorage.getItem('teacher_token') || '') },
        body: JSON.stringify({ text }),
      })
      if (!res.ok) return
      const mdata = await res.json()
      if (mdata.source_text) {
        const mci = (typeof mdata.chunk_index === 'number') ? mdata.chunk_index : chunkIndexRef.current
        chunkIndexRef.current = mci + 1
        setChunkIndex(mci + 1)
        setSourceChunks(prev => (prev.some(c => c.chunk_index === mci) ? prev : [...prev, { chunk_index: mci, text: mdata.source_text }]))
        setAsrWarn(false)
      }
    } catch (_) {}
  }

  function scheduleBrowserFlush(immediate) {
    if (browserFlushTimerRef.current) clearTimeout(browserFlushTimerRef.current)
    browserFlushTimerRef.current = setTimeout(flushBrowserTranscript, immediate ? 400 : 900)
  }

  function startBrowserSTT(sid) {
    try {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition
      if (!SR) { setSttUnsupported(true); return false }
      try { browserRecogRef.current?.abort() } catch (_) {}
      const recog = new SR()
      browserRecogRef.current = recog
      browserSidRef.current = sid
      browserBufferRef.current = ''
      recog.continuous = true
      recog.interimResults = true
      recog.lang = sttLangCode(formLangRef.current)
      recog.maxAlternatives = 1
      recog.onresult = (ev) => {
        let interim = ''
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const r = ev.results[i]
          const txt = (r[0] && r[0].transcript) || ''
          if (r.isFinal) {
            const clean = txt.trim()
            if (clean) browserBufferRef.current += (browserBufferRef.current ? ' ' : '') + clean
          } else interim += txt
        }
        browserInterimRef.current = interim.trim()
        if (interim) setBrowserInterim(interim)
        const combined = ((browserBufferRef.current || '') + ' ' + (browserInterimRef.current || '')).trim()
        if (combined) scheduleBrowserFlush(combined.split(/\s+/).filter(Boolean).length >= 8)
      }
      recog.onerror = (ev) => {
        const err = (ev && ev.error) || ''
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          setMicError('The browser has blocked the microphone. Allow microphone access in your browser settings, then try again.')
          stopBrowserSTT()
        } else if (err === 'network') {
          setBrowserInterim('Voice typing needs internet in this browser - keep speaking or type below.')
        }
      }
      recog.onend = () => {
        if (browserActiveRef.current && isRecordingRef.current) {
          setTimeout(() => {
            if (browserActiveRef.current && isRecordingRef.current) {
              try { recog.start() } catch (_) {}
            }
          }, 250)
        }
      }
      browserActiveRef.current = true
      recog.start()
      setBrowserStt(true)
      setSttUnsupported(false)
      return true
    } catch (_) { setSttUnsupported(true); return false }
  }

  function stopBrowserSTT() {
    browserActiveRef.current = false
    isRecordingRef.current = false
    if (browserFlushTimerRef.current) { clearTimeout(browserFlushTimerRef.current); browserFlushTimerRef.current = null }
    try { browserRecogRef.current?.stop() } catch (_) {}
    try { browserRecogRef.current?.abort() } catch (_) {}
    browserRecogRef.current = null
    setBrowserStt(false)
    setBrowserInterim('')
    if (browserBufferRef.current && browserBufferRef.current.trim()) flushBrowserTranscript()
  }

  async function beginRecording(sid) {
    setMicError('')

    if (!window.isSecureContext) {
      setMicError(
        `Your microphone needs a secure connection. Open ${getHttpsUrl()} in your browser, ` +
        `choose "Advanced" then "Proceed", and start the live class again.`
      )
      return
    }

    let micStream
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const capture = await startAudioCapture(micStream, pcmChunksRef, sampleRateRef)
      audioCaptureRef.current = capture
      streamRef.current = micStream
      isRecordingRef.current = true
      browserActiveRef.current = true
      setIsRecording(true)
    } catch (err) {
      const msg = err?.name === 'NotFoundError'
        ? 'We could not find a microphone. Connect one, then try again.'
        : 'The browser has blocked the microphone. Allow microphone access in your browser settings, then try again.'
      setMicError(msg)
      return
    }

    const browserSttOk = startBrowserSTT(sid || sessionId || browserSidRef.current || '')
    chunkIndexRef.current = 0
    setChunkIndex(0)

    if (!browserSttOk) {
      if (pcmTimerRef.current) clearInterval(pcmTimerRef.current)
      pcmTimerRef.current = setInterval(() => { if (isRecordingRef.current) sendCurrentChunk(sid) }, 2500)
    }

    // Start teacher SSE stream
    startTeacherStream(sid)
  }

  async function sendCurrentChunk(sid) {
    const wavBlob = drainPcmToWavBlob(pcmChunksRef, sampleRateRef)
    if (!wavBlob || wavBlob.size <= 44) return
    const idx = chunkIndexRef.current++
    setChunkIndex(idx + 1)

    const fd = new FormData()
    fd.append('audio', wavBlob, `chunk-${idx}.wav`)
    fd.append('chunk_index', String(idx))
    fd.append('hint_language', form.source_language)

    try {
      const res = await fetch(`/api/live-class/${sid}/audio-chunk`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('teacher_token') || ''}` },
        body: fd,
      })
      if (!res.ok) { console.warn('[LiveClass] chunk upload issue', res.status); return }
      const data = await res.json()
      if (data.skipped) {
        setAsrWarn(data.skipped_reason || true)
        return
      }
      setAsrWarn(false)
      if (data.source_text) {
        const ci = (typeof data.chunk_index === 'number') ? data.chunk_index : idx
        setSourceChunks(prev => (prev.some(c => c.chunk_index === ci) ? prev : [...prev, { chunk_index: ci, text: data.source_text }]))
      }
    } catch (err) {
      console.warn('[LiveClass] chunk upload error', err)
    }
  }

  async function sendManualText(e) {
    e.preventDefault()
    const text = (manualText || '').trim()
    if (!sessionId || !text) return
    setManualText('')
    setSendingManual(true)
    try {
      const res = await fetch('/api/live-class/' + sessionId + '/text-chunk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (localStorage.getItem('teacher_token') || '') },
        body: JSON.stringify({ text: text }),
      })
      if (!res.ok) return
      const mdata = await res.json()
      if (mdata.source_text) {
        const mci = (typeof mdata.chunk_index === 'number') ? mdata.chunk_index : chunkIndexRef.current
        chunkIndexRef.current = mci + 1
        setChunkIndex(mci + 1)
        setSourceChunks(prev => (prev.some(c => c.chunk_index === mci) ? prev : [...prev, { chunk_index: mci, text: mdata.source_text }]))
      }
    } catch (merr) {
    } finally {
      setSendingManual(false)
    }
  }

  async function startTeacherStream(sid) {
    try {
      const { token } = await getLiveClassStreamToken(sid)
      const ctrl = new AbortController()
      sseAbortRef.current = ctrl
      const res = await fetch(`/api/live-class/${sid}/teacher-stream?token=${token}`, { signal: ctrl.signal })
      if (!res.ok) return
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buf = ''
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
            if (ev.type === 'stats') setStats({ participant_count: ev.participant_count, languages: ev.languages || {} })
            if (ev.type === 'source_chunk') {
              const ci2 = ev.chunk_index
              const tx = ev.text
              if ((typeof tx === 'string') && tx) {
                setSourceChunks(prev => (prev.some(c => c.chunk_index === ci2) ? prev : [...prev, { chunk_index: ci2, text: tx }]))
              }
            }
            if (ev.type === 'session_ended') break
          } catch (_) {}
        }
      }
    } catch (err) {
      if (err?.name !== 'AbortError') console.warn('[LiveClass] teacher-stream error', err)
    }
  }

  async function stopRecording() {
    if (pcmTimerRef.current) { clearInterval(pcmTimerRef.current); pcmTimerRef.current = null }
    stopBrowserSTT()
    await stopAudioCapture(audioCaptureRef.current, pcmChunksRef)
    audioCaptureRef.current = null
    try { streamRef.current?.getTracks().forEach(t => t.stop()) } catch (_) {}
    streamRef.current = null
    sseAbortRef.current?.abort()
    setIsRecording(false)
  }

  async function handlePause() {
    if (!sessionId) return
    await pauseLiveClass(sessionId).catch(() => {})
    if (browserFlushTimerRef.current) { clearTimeout(browserFlushTimerRef.current); browserFlushTimerRef.current = null }
    await flushBrowserTranscript()
    try { browserRecogRef.current?.stop() } catch (_) {}
    setSessionStatus('paused')
  }

  async function handleResume() {
    if (!sessionId) return
    await resumeLiveClass(sessionId).catch(() => {})
    if (browserActiveRef.current && browserRecogRef.current) { try { browserRecogRef.current.start() } catch (_) {} }
    else if (sessionId) startBrowserSTT(sessionId)
    setSessionStatus('active')
  }

  async function handleEnd() {
    if (!sessionId) return
    await stopRecording()
    await endLiveClass(sessionId).catch(() => {})
    setSessionStatus('ended')
    setPhase('ended')
    startCompletionPolling(sessionId)
  }

  function startCompletionPolling(sid) {
    if (completionPollRef.current) clearInterval(completionPollRef.current)
    async function poll() {
      try {
        const token = localStorage.getItem('teacher_token') || ''
        const res = await fetch(`/api/live-class/${sid}/completion-status`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!res.ok) return
        const data = await res.json()
        setCompletionStatus(data)
        if (data.all_complete) {
          clearInterval(completionPollRef.current)
          completionPollRef.current = null
        }
      } catch (_) {}
    }
    poll()
    completionPollRef.current = setInterval(poll, 3000)
  }

  async function downloadTeacherTranscript() {
    if (!sessionId) return
    setIsDownloadingTranscript(true)
    try {
      const token = localStorage.getItem('teacher_token') || ''
      const r = await fetch(`/api/live-class/${sessionId}/export-transcript`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!r.ok) {
        setTranscriptToast({ ok: false, msg: 'The transcript download did not work.' })
        setTimeout(() => setTranscriptToast(null), 4000)
        return
      }
      const blob = await r.blob()
      const disp = r.headers.get('Content-Disposition') || ''
      const match = disp.match(/filename="?([^";]+)"?/)
      const filename = match?.[1]?.trim() || 'lesson_transcript.pdf'
      const result = await saveBlobAsPdf(blob, filename)
      setTranscriptToast({ ok: true, msg: result?.path ? 'Saved in your Downloads folder' : 'Transcript downloaded' })
      setTimeout(() => setTranscriptToast(null), 3000)
    } catch (_) {
      setTranscriptToast({ ok: false, msg: 'The download did not finish. Please try again in a moment.' })
      setTimeout(() => setTranscriptToast(null), 4000)
    } finally {
      setIsDownloadingTranscript(false)
    }
  }

  async function copyCode() {
    try { await navigator.clipboard.writeText(joinCode); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch (_) {}
  }

  useEffect(() => {
    return () => {
      stopRecording()
      if (completionPollRef.current) clearInterval(completionPollRef.current)
    }
  }, [])

  // ── Render ────────────────────────────────────────────────────
  const card = { background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', padding: 20 }

  if (phase === 'setup') {
    return (
      <div style={{ maxWidth: 520, margin: '0 auto', padding: '24px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 24 }}>
          <span style={{ background: 'var(--accent-wash)', color: 'var(--color-primary)', borderRadius: 'var(--radius-frame)', padding: 10, display: 'flex' }}>
            <Radio size={22} weight="duotone" />
          </span>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Set Up a Live Lesson</h2>
        </div>

        <form onSubmit={handleStart} style={{ display: 'grid', gap: 16 }}>
          <label style={{ display: 'grid', gap: 6, fontSize: '0.85rem', color: 'var(--color-text-muted)', fontWeight: 500 }}>
            Lesson Title *
            <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
              placeholder="e.g. Fractions — Part 2"
              style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', padding: '12px 16px', background: 'var(--color-surface-2, var(--color-surface))', color: 'var(--color-text)', fontSize: '1rem', minHeight: 44 }} />
          </label>
          <label style={{ display: 'grid', gap: 6, fontSize: '0.85rem', color: 'var(--color-text-muted)', fontWeight: 500 }}>
            Subject (optional)
            <input value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
              placeholder="e.g. Mathematics"
              style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', padding: '12px 16px', background: 'var(--color-surface-2, var(--color-surface))', color: 'var(--color-text)', fontSize: '1rem', minHeight: 44 }} />
          </label>
          <label style={{ display: 'grid', gap: 6, fontSize: '0.85rem', color: 'var(--color-text-muted)', fontWeight: 500 }}>
            Language you will teach in
            <select value={form.source_language} onChange={e => setForm(f => ({ ...f, source_language: e.target.value }))}
              style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', padding: '12px 16px', background: 'var(--color-surface-2, var(--color-surface))', color: 'var(--color-text)', fontSize: '1rem', minHeight: 44 }}>
              {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
          </label>
          {formError && <div style={{ color: 'var(--danger)', fontSize: '0.88rem' }}>{formError}</div>}
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={onEnd} style={{ flex: 1, minHeight: 44, border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', background: 'transparent', color: 'var(--color-text)', fontWeight: 500, cursor: 'pointer', fontSize: '0.95rem' }}>
              Cancel
            </button>
            <button type="submit" disabled={starting} style={{ flex: 2, minHeight: 44, border: 'none', borderRadius: 'var(--radius-frame)', background: 'var(--color-primary)', color: 'var(--text-inverse)', fontWeight: 500, cursor: 'pointer', fontSize: '0.95rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: starting ? 0.7 : 1 }}>
              {starting ? <><Spinner size={16} color="var(--text-inverse)" /> Starting…</> : <><Radio size={16} weight="bold" /> Go Live</>}
            </button>
          </div>
        </form>
      </div>
    )
  }

  if (phase === 'ended') {
    const langs = completionStatus?.languages || {}
    const totalChunks = completionStatus?.total_chunks ?? sourceChunks.length
    const allComplete = completionStatus?.all_complete ?? false
    const langCount = Object.keys(langs).length

    return (
      <div style={{ maxWidth: 900, margin: '0 auto', padding: '16px' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
          <CheckCircle size={22} color="var(--color-success)" weight="duotone" />
          <span style={{ fontWeight: 500, fontSize: '1rem' }}>Lesson Finished: {form.title}</span>
          <div style={{ flex: 1 }} />
          <button
            onClick={onEnd}
            style={{ minHeight: 32, padding: '8px 16px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-soft)', background: 'transparent', color: 'var(--color-text)', fontWeight: 500, cursor: 'pointer', fontSize: '0.88rem' }}
          >
            Return to Dashboard
          </button>
        </div>

        {/* Completion banner */}
        {allComplete ? (
          <div style={{ background: 'var(--hue-5-wash)', border: '1px solid var(--hue-5-line)', borderRadius: 'var(--radius-frame)', padding: '12px 16px', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--hue-5-label)', fontWeight: 500, fontSize: '0.9rem' }}>
            <CheckCircle size={18} color="var(--hue-5-mark)" weight="bold" />
            Every student now has a translated transcript
          </div>
        ) : (
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', padding: '12px 16px', marginBottom: 14, color: 'var(--color-text-muted)', fontSize: '0.88rem' }}>
            {langCount > 0
              ? `Class notes are on their way in ${langCount} language${langCount !== 1 ? 's' : ''}. Translations are still running…`
              : 'Preparing notes for your students…'}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
          {/* Left — Source transcript */}
          <div style={card}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <FileText size={16} color="var(--color-primary)" />
              <span style={{ fontWeight: 500, fontSize: '0.88rem', flex: 1 }}>
                Lesson Transcript ({LANGUAGES.find(l => l.code === form.source_language)?.name || form.source_language})
              </span>
              <button
                onClick={downloadTeacherTranscript}
                disabled={sourceChunks.length === 0 || isDownloadingTranscript}
                title="Save this transcript as a PDF"
                style={{ background: 'transparent', border: 'none', cursor: sourceChunks.length ? 'pointer' : 'default', color: 'var(--color-text-muted)', padding: 4, display: 'flex', alignItems: 'center', opacity: sourceChunks.length ? 1 : 0.4 }}
              >
                {isDownloadingTranscript ? <Spinner size={15} color="var(--color-primary)" /> : <Download size={15} />}
              </button>
            </div>
            <div style={{ maxHeight: 400, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {sourceChunks.length === 0
                ? <p style={{ color: 'var(--color-text-muted)', fontSize: '0.88rem', margin: 0 }}>Nothing was transcribed for this lesson.</p>
                : sourceChunks.map((c, i) => (
                  <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: '0.88rem', lineHeight: 1.6, color: 'var(--color-text)', padding: '4px 0', borderBottom: i < sourceChunks.length - 1 ? '1px solid var(--color-border)' : 'none' }}>
                    <span style={{ flex: 1 }}>{c.text}</span>
                    <TtsButton text={c.text} language={form.source_language} panelId={`teacher-lesson-chunk-${i}`} small />
                  </div>
                ))
              }
            </div>
            <div style={{ marginTop: 8, fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
              {sourceChunks.length} sections captured · {totalChunks} in total
            </div>
          </div>

          {/* Right — Student translation progress */}
          <div style={card}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Users size={16} color="var(--color-primary)" weight="duotone" />
              <span style={{ fontWeight: 500, fontSize: '0.9rem' }}>Translations for Students</span>
            </div>
            {langCount === 0 ? (
              <p style={{ color: 'var(--color-text-muted)', fontSize: '0.88rem', margin: 0 }}>
                No students took part in this lesson.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {Object.entries(langs).map(([lang, info]) => {
                  const pct = info.total_chunks > 0 ? Math.round((info.ready_chunks / info.total_chunks) * 100) : 0
                  return (
                    <div key={lang} style={{ background: 'var(--color-surface-2)', borderRadius: 'var(--radius-soft)', padding: '8px 12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <span style={{ fontSize: '0.88rem', fontWeight: 500 }}>
                          {LANGUAGES.find(l => l.code === lang)?.name || lang}
                          {info.participant_count > 0 && (
                            <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginLeft: 6 }}>
                              {info.participant_count} student{info.participant_count !== 1 ? 's' : ''}
                            </span>
                          )}
                        </span>
                        {info.complete
                          ? <CheckCircle size={16} color="var(--hue-5-mark)" weight="bold" />
                          : <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>{info.ready_chunks}/{info.total_chunks}</span>
                        }
                      </div>
                      <div style={{ height: 6, borderRadius: 'var(--radius-full)', background: 'var(--color-border)', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${pct}%`, background: info.complete ? 'var(--hue-5-mark)' : 'var(--color-primary)', transition: 'width .4s ease' }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            {!completionStatus && langCount === 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>
                <Spinner size={14} color="var(--color-primary)" /> Checking status…
              </div>
            )}
          </div>
        </div>

        {transcriptToast && (
          <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', background: transcriptToast.ok ? 'var(--hue-5-mark)' : 'var(--fail-mark)', color: 'var(--text-inverse)', borderRadius: 'var(--radius-frame)', padding: '12px 24px', fontSize: 14, fontWeight: 500, zIndex: 9999, boxShadow: '0 4px 20px var(--elev-overlay)' }}>
            {transcriptToast.msg}
          </div>
        )}
      </div>
    )
  }

  // Recording phase
  return (
    <div style={{ maxWidth: 860, margin: '0 auto', padding: '16px' }}>
      {/* Header strip */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
          <span style={{ width: 10, height: 10, borderRadius: 'var(--radius-full)', background: sessionStatus === 'active' ? 'var(--hue-5-mark)' : 'var(--warn-mark)', flexShrink: 0 }} />
          <span style={{ fontWeight: 500, fontSize: '1rem' }}>{form.title}</span>
          <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-soft)', padding: '2px 8px' }}>
            {sessionStatus === 'active' ? 'Live' : 'Paused'}
          </span>
        </div>
        {/* Join code */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>Class code:</span>
          <code style={{ fontWeight: 500, fontSize: '1.1rem', letterSpacing: 2, color: 'var(--color-primary)' }}>{joinCode}</code>
          <button onClick={copyCode} style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-soft)', background: 'transparent', padding: '4px 8px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
            <Copy size={12} /> {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        {/* Controls */}
        <div style={{ display: 'flex', gap: 8 }}>
          {sessionStatus === 'active'
            ? <button onClick={handlePause} style={{ minHeight: 32, padding: '8px 16px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-soft)', background: 'transparent', color: 'var(--color-text)', fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.88rem' }}><Pause size={14} /> Pause</button>
            : <button onClick={handleResume} style={{ minHeight: 32, padding: '8px 16px', border: 'none', borderRadius: 'var(--radius-soft)', background: 'var(--color-primary)', color: 'var(--text-inverse)', fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.88rem' }}><Play size={14} /> Resume</button>
          }
          <button onClick={handleEnd} style={{ minHeight: 32, padding: '8px 16px', border: 'none', borderRadius: 'var(--radius-soft)', background: 'var(--danger)', color: 'var(--text-inverse)', fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.88rem' }}><StopCircle size={14} /> Finish Lesson</button>
        </div>
      </div>

      {micError && (
        <div style={{ background: 'var(--fail-wash)', color: 'var(--fail-text)', borderRadius: 'var(--radius-frame)', padding: '12px 16px', marginBottom: 12, fontSize: '0.88rem', lineHeight: 1.5 }}>{micError}</div>
      )}

      {asrStatus === 'preparing' && (
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', padding: '12px 16px', marginBottom: 12, fontSize: '0.88rem', lineHeight: 1.5 }}>
          {asrDetail || 'Getting voice transcription ready (one-time setup)...'} Type below meanwhile - your words still reach every student.
        </div>
      )}
      {browserStt && (
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', padding: '12px 16px', marginBottom: 12, fontSize: '0.88rem', lineHeight: 1.5 }}>
          <span role="img" aria-label="microphone">&#127908;</span> Voice transcription is on in this browser - speak normally, your words appear below and reach every student.{browserInterim ? (' Hearing: "' + browserInterim + '"') : ''}
        </div>
      )}
      {sttUnsupported && !browserStt && (
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', padding: '12px 16px', marginBottom: 12, fontSize: '0.88rem', lineHeight: 1.5 }}>
          This browser cannot do built-in voice typing (use Chrome or Edge for automatic voice transcription). Typing below still reaches every student.
        </div>
      )}
      {asrStatus === 'unavailable' && !browserStt && (
        <div style={{ background: 'var(--fail-wash)', color: 'var(--fail-text)', borderRadius: 'var(--radius-frame)', padding: '12px 16px', marginBottom: 12, fontSize: '0.88rem', lineHeight: 1.5 }}>
          <div>Voice transcription is not set up on this computer yet - typing still works for every student.{asrDetail ? (' Setup note: ' + asrDetail) : ''}</div>
          <button type='button' onClick={retryAsrWarmup} disabled={retryingAsr} style={{ marginTop: 8, minHeight: 32, padding: '4px 12px', border: '1px solid currentColor', borderRadius: 'var(--radius-soft)', background: 'transparent', color: 'inherit', fontWeight: 500, cursor: 'pointer', fontSize: '0.84rem' }}>{retryingAsr ? 'Retrying...' : 'Retry voice setup'}</button>
        </div>
      )}

      {/* Live Confusion Meter (W3) */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', padding: '12px 16px', marginBottom: 12, borderRadius: 'var(--radius-frame)', background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
        <div style={{ fontSize: '0.88rem' }}>
          <strong>Confusion Meter:</strong>{' '}
          <span>{confusion ? `${confusion.confused_students} student(s) confused (${Math.round((confusion.confusion_ratio || 0) * 100)}%)` : '0 students confused'}</span>
        </div>
        <button
          type="button"
          disabled={reExplaining}
          onClick={handleReExplain}
          style={{ minHeight: 32, padding: '8px 12px', border: 'none', borderRadius: 'var(--radius-soft)', background: 'var(--color-primary)', color: 'var(--text-inverse)', fontWeight: 500, cursor: 'pointer', fontSize: '0.84rem' }}
        >
          {reExplaining ? 'Simplifying...' : 'Re-explain Simply'}
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
        {/* Source transcript */}
        <div style={card}>
          <div style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--color-text-muted)', marginBottom: 10 }}>
            Live Transcript ({LANGUAGES.find(l => l.code === form.source_language)?.name})
          </div>
          <div style={{ maxHeight: 360, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {sourceChunks.length === 0
              ? <p style={{ color: 'var(--color-text-muted)', fontSize: '0.9rem', margin: 0 }}>Listening - start speaking when you are ready…</p>
              : sourceChunks.map((c, i) => (
                  <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: '0.9rem', lineHeight: 1.6, color: 'var(--color-text)', padding: '4px 0', borderBottom: i < sourceChunks.length - 1 ? '1px solid var(--color-border)' : 'none' }}>
                    <span style={{ flex: 1 }}>{c.text}</span>
                    <TtsButton text={c.text} language={form.source_language} panelId={`teacher-live-chunk-${i}`} small />
                  </div>
                ))
            }
          </div>
          <div style={{ marginTop: 10, fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
            {sourceChunks.length} transcribed - {chunkIndex} sent{browserStt ? ' (voice transcription on)' : (asrWarn ? (asrWarn === 'silent' ? ' (no speech detected - keep talking, or type below)' : ' (mic transcription unavailable - type below)') : '')}{browserInterim ? (' - hearing: ' + browserInterim) : ''}
          </div>
          <form onSubmit={sendManualText} style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <input value={manualText} onChange={e => setManualText(e.target.value)} placeholder='Type what you said (used when mic transcription fails)' style={{ flex: 1, border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', padding: '8px 12px', background: 'var(--color-surface-2, var(--color-surface))', color: 'var(--color-text)', fontSize: '0.9rem', minHeight: 32 }} />
            <button type='submit' disabled={sendingManual || !manualText.trim()} style={{ minHeight: 32, padding: '8px 16px', border: 'none', borderRadius: 'var(--radius-frame)', background: 'var(--color-primary)', color: 'var(--text-inverse)', fontWeight: 500, cursor: 'pointer', fontSize: '0.88rem' }}>{sendingManual ? 'Sending...' : 'Send'}</button>
          </form>
        </div>

        {/* Student stats */}
        <div style={card}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Users size={16} color="var(--color-primary)" weight="duotone" />
            <span style={{ fontWeight: 500, fontSize: '0.9rem' }}>{stats.participant_count} student{stats.participant_count !== 1 ? 's' : ''} in the class</span>
          </div>
          {Object.keys(stats.languages).length === 0
            ? <p style={{ color: 'var(--color-text-muted)', fontSize: '0.88rem', margin: 0 }}>No one has joined yet. Share the class code: <strong>{joinCode}</strong></p>
            : (
              <div style={{ display: 'grid', gap: 6 }}>
                {Object.entries(stats.languages).map(([lang, count]) => (
                  <div key={lang} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--color-surface-2)', borderRadius: 'var(--radius-soft)', padding: '8px 12px' }}>
                    <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>{LANGUAGES.find(l => l.code === lang)?.name || lang}</span>
                    <span style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>{count} student{count !== 1 ? 's' : ''}</span>
                  </div>
                ))}
              </div>
            )
          }
        </div>
      </div>
    </div>
  )
}
