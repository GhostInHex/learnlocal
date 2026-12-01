import { useState, useRef, useEffect } from 'react'
import { Radio, Square, Pause, Play, Copy, Users, CircleCheck, Download, FileText } from 'lucide-react'
import {
  startLiveClass, pauseLiveClass, resumeLiveClass, endLiveClass,
  getLiveClassStreamToken, saveBlobAsPdf, getLiveConfusionStats, reExplainLiveClass,
} from '../api/client'
import {
  LIVE_AUDIO_SAMPLE_RATE, startAudioCapture, stopAudioCapture, drainPcmToWavBlob,
} from '../utils/audioCapture'
import Spinner from '../components/Spinner'
import { Alert, AlertDescription } from '../components/ui/alert'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Label } from '../components/ui/label'
import { Progress } from '../components/ui/progress'

const LANGUAGES = [
  { code: 'en', name: 'English' }, { code: 'si', name: 'Sinhala' }, { code: 'ta', name: 'Tamil' },
  { code: 'ar', name: 'Arabic' }, { code: 'fr', name: 'French' }, { code: 'sw', name: 'Swahili' },
  { code: 'so', name: 'Somali' }, { code: 'am', name: 'Amharic' }, { code: 'hi', name: 'Hindi' },
  { code: 'ur', name: 'Urdu' }, { code: 'fa', name: 'Dari / Farsi' }, { code: 'my', name: 'Burmese' },
  { code: 'bn', name: 'Bengali' }, { code: 'tr', name: 'Turkish' }, { code: 'ps', name: 'Pashto' },
  { code: 'kn', name: 'Kannada' },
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

  useEffect(() => {
    if (phase !== 'recording' || !sessionId) return undefined
    let active = true
    const poll = () => {
      getLiveConfusionStats(sessionId).then((d) => { if (active) setConfusion(d) }).catch(() => {})
    }
    poll()
    const id = setInterval(poll, 5000)
    return () => { active = false; clearInterval(id) }
  }, [phase, sessionId])

  async function handleReExplain() {
    if (!sessionId) return
    setReExplaining(true)
    try {
      const res = await reExplainLiveClass(sessionId)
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
  const recorderRef = useRef(null)
  const chunkIndexRef = useRef(0)
  const sseAbortRef = useRef(null)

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
    } catch (err) {
      const msg = err?.name === 'NotFoundError'
        ? 'We could not find a microphone. Connect one, then try again.'
        : 'The browser has blocked the microphone. Allow microphone access in your browser settings, then try again.'
      setMicError(msg)
      return
    }

    chunkIndexRef.current = 0
    setChunkIndex(0)
    setIsRecording(true)

    const recorder = new MediaRecorder(micStream, { mimeType: 'audio/webm' })
    recorderRef.current = recorder
    recorder.ondataavailable = () => sendCurrentChunk(sid)
    recorder.start(5000)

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
      if (data.source_text) {
        setSourceChunks(prev => [...prev, { chunk_index: idx, text: data.source_text }])
      }
    } catch (err) {
      console.warn('[LiveClass] chunk upload error', err)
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
            if (ev.type === 'session_ended') break
          } catch (_) {}
        }
      }
    } catch (err) {
      if (err?.name !== 'AbortError') console.warn('[LiveClass] teacher-stream error', err)
    }
  }

  async function stopRecording() {
    try { recorderRef.current?.stop() } catch (_) {}
    recorderRef.current = null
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
    try { recorderRef.current?.pause() } catch (_) {}
    setSessionStatus('paused')
  }

  async function handleResume() {
    if (!sessionId) return
    await resumeLiveClass(sessionId).catch(() => {})
    try { recorderRef.current?.resume() } catch (_) {}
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

  if (phase === 'setup') {
    return (
      <div className="mx-auto max-w-[520px] px-4 py-6">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent text-accent-foreground">
            <Radio className="h-[22px] w-[22px]" />
          </span>
          <h2 className="m-0 text-[1.15rem]">Set Up a Live Lesson</h2>
        </div>

        <form onSubmit={handleStart} className="grid gap-4">
          <div className="grid gap-1.5">
            <Label className="text-[0.85rem] font-semibold text-muted-foreground">Lesson Title *</Label>
            <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="e.g. Fractions — Part 2" className="min-h-11 bg-muted text-base" />
          </div>
          <div className="grid gap-1.5">
            <Label className="text-[0.85rem] font-semibold text-muted-foreground">Subject (optional)</Label>
            <Input value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))} placeholder="e.g. Mathematics" className="min-h-11 bg-muted text-base" />
          </div>
          <div className="grid gap-1.5">
            <Label className="text-[0.85rem] font-semibold text-muted-foreground">Language you will teach in</Label>
            <select value={form.source_language} onChange={e => setForm(f => ({ ...f, source_language: e.target.value }))} className="flex h-11 w-full rounded-md border border-input bg-muted px-3 py-2 text-base text-foreground shadow-sm">
              {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
          </div>
          {formError && <div className="text-[0.88rem] text-destructive">{formError}</div>}
          <div className="flex gap-2.5">
            <Button type="button" variant="outline" onClick={onEnd} className="min-h-11 flex-1 text-[0.95rem] font-semibold">Cancel</Button>
            <Button type="submit" disabled={starting} className="min-h-11 flex-[2] items-center justify-center gap-2 text-[0.95rem] font-bold">
              {starting ? <><Spinner size={16} color="#fff" /> Starting…</> : <><Radio className="h-4 w-4" /> Go Live</>}
            </Button>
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
      <div className="mx-auto max-w-[900px] p-4">
        <div className="mb-4 flex flex-wrap items-center gap-2.5">
          <CircleCheck className="h-[22px] w-[22px] text-[hsl(var(--success))]" />
          <span className="text-base font-bold">Lesson Finished: {form.title}</span>
          <div className="flex-1" />
          <Button variant="outline" size="sm" onClick={onEnd} className="min-h-9 px-4 text-[0.88rem] font-semibold">Return to Dashboard</Button>
        </div>

        {allComplete ? (
          <Alert className="mb-3.5 border-[#16a34a] bg-[#f0fdf4]">
            <AlertDescription className="flex items-center gap-2 font-semibold text-[#15803d]">
              <CircleCheck className="h-[18px] w-[18px] text-[#16a34a]" />
              Every student now has a translated transcript
            </AlertDescription>
          </Alert>
        ) : (
          <Alert className="mb-3.5">
            <AlertDescription className="text-[0.88rem] text-muted-foreground">
              {langCount > 0
                ? `Class notes are on their way in ${langCount} language${langCount !== 1 ? 's' : ''}. Translations are still running…`
                : 'Preparing notes for your students…'}
            </AlertDescription>
          </Alert>
        )}

        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <Card>
            <CardContent className="p-5">
              <div className="mb-2.5 flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                <span className="flex-1 text-[0.88rem] font-bold">
                  Lesson Transcript ({LANGUAGES.find(l => l.code === form.source_language)?.name || form.source_language})
                </span>
                <Button variant="ghost" size="icon" onClick={downloadTeacherTranscript} disabled={sourceChunks.length === 0 || isDownloadingTranscript} title="Save this transcript as a PDF" className="h-8 w-8 text-muted-foreground">
                  {isDownloadingTranscript ? <Spinner size={15} color="var(--primary)" /> : <Download className="h-[15px] w-[15px]" />}
                </Button>
              </div>
              <div className="flex max-h-[400px] flex-col gap-1.5 overflow-y-auto">
                {sourceChunks.length === 0
                  ? <p className="m-0 text-[0.88rem] text-muted-foreground">Nothing was transcribed for this lesson.</p>
                  : sourceChunks.map((c, i) => (
                    <div key={i} className="border-b py-1 text-[0.88rem] leading-relaxed text-foreground last:border-b-0">{c.text}</div>
                  ))
                }
              </div>
              <div className="mt-2 text-xs text-muted-foreground">{sourceChunks.length} sections captured · {totalChunks} in total</div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <div className="mb-3 flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                <span className="text-[0.9rem] font-bold">Translations for Students</span>
              </div>
              {langCount === 0 ? (
                <p className="m-0 text-[0.88rem] text-muted-foreground">No students took part in this lesson.</p>
              ) : (
                <div className="grid gap-2.5">
                  {Object.entries(langs).map(([lang, info]) => {
                    const pct = info.total_chunks > 0 ? Math.round((info.ready_chunks / info.total_chunks) * 100) : 0
                    return (
                      <div key={lang} className="rounded-lg bg-muted px-3 py-2">
                        <div className="mb-1 flex items-center justify-between">
                          <span className="text-[0.88rem] font-semibold">
                            {LANGUAGES.find(l => l.code === lang)?.name || lang}
                            {info.participant_count > 0 && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{info.participant_count} student{info.participant_count !== 1 ? 's' : ''}</span>}
                          </span>
                          {info.complete ? <CircleCheck className="h-4 w-4 text-[#16a34a]" /> : <span className="text-xs text-muted-foreground">{info.ready_chunks}/{info.total_chunks}</span>}
                        </div>
                        <Progress value={pct} className="h-1.5" indicatorClassName={info.complete ? 'bg-[#16a34a]' : undefined} />
                      </div>
                    )
                  })}
                </div>
              )}
              {!completionStatus && langCount === 0 && (
                <div className="mt-2.5 flex items-center gap-2 text-[0.85rem] text-muted-foreground">
                  <Spinner size={14} color="var(--primary)" /> Checking status…
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {transcriptToast && (
          <div className="fixed bottom-6 left-1/2 z-[9999] -translate-x-1/2 rounded-[10px] px-6 py-3 text-sm font-semibold text-white shadow-[0_4px_20px_rgba(0,0,0,0.25)]" style={{ background: transcriptToast.ok ? '#1e7e34' : '#c62828' }}>
            {transcriptToast.msg}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[860px] p-4">
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <div className="flex flex-1 items-center gap-2">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: sessionStatus === 'active' ? '#16a34a' : '#f59e0b' }} />
          <span className="text-base font-bold">{form.title}</span>
          <Badge variant="outline" className="px-2 py-0.5 text-xs text-muted-foreground">{sessionStatus === 'active' ? 'Live' : 'Paused'}</Badge>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[0.8rem] text-muted-foreground">Class code:</span>
          <code className="text-[1.1rem] font-extrabold tracking-[2px] text-primary">{joinCode}</code>
          <Button variant="outline" size="sm" onClick={copyCode} className="h-8 gap-1 px-2 text-xs text-muted-foreground">
            <Copy className="h-3 w-3" /> {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
        <div className="flex gap-2">
          {sessionStatus === 'active'
            ? <Button variant="outline" size="sm" onClick={handlePause} className="min-h-9 gap-1.5 px-3.5 text-[0.88rem] font-semibold"><Pause className="h-3.5 w-3.5" /> Pause</Button>
            : <Button size="sm" onClick={handleResume} className="min-h-9 gap-1.5 px-3.5 text-[0.88rem] font-semibold"><Play className="h-3.5 w-3.5" /> Resume</Button>
          }
          <Button size="sm" onClick={handleEnd} variant="destructive" className="min-h-9 gap-1.5 px-3.5 text-[0.88rem] font-semibold"><Square className="h-3.5 w-3.5" /> Finish Lesson</Button>
        </div>
      </div>

      {micError && (
        <Alert variant="destructive" className="mb-3">
          <AlertDescription className="text-[0.88rem] leading-relaxed">{micError}</AlertDescription>
        </Alert>
      )}

      <Card className="mb-3">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5">
          <div className="text-[0.88rem]">
            <strong>Confusion Meter:</strong>{' '}
            <span>{confusion ? `${confusion.confused_students} student(s) confused (${Math.round((confusion.confusion_ratio || 0) * 100)}%)` : '0 students confused'}</span>
          </div>
          <Button type="button" size="sm" disabled={reExplaining} onClick={handleReExplain} className="min-h-[34px] px-3 text-[0.84rem] font-bold">
            {reExplaining ? 'Simplifying...' : 'Re-explain Simply'}
          </Button>
        </CardContent>
      </Card>

      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card>
          <CardContent className="p-5">
            <div className="mb-2.5 text-[0.85rem] font-bold text-muted-foreground">
              Live Transcript ({LANGUAGES.find(l => l.code === form.source_language)?.name})
            </div>
            <div className="flex max-h-[360px] flex-col gap-1.5 overflow-y-auto">
              {sourceChunks.length === 0
                ? <p className="m-0 text-[0.9rem] text-muted-foreground">Listening - start speaking when you are ready…</p>
                : sourceChunks.map((c, i) => (
                    <div key={i} className="border-b py-1 text-[0.9rem] leading-relaxed text-foreground last:border-b-0">{c.text}</div>
                  ))
              }
            </div>
            <div className="mt-2.5 text-[0.8rem] text-muted-foreground">{chunkIndex} sections sent</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              <span className="text-[0.9rem] font-bold">{stats.participant_count} student{stats.participant_count !== 1 ? 's' : ''} in the class</span>
            </div>
            {Object.keys(stats.languages).length === 0
              ? <p className="m-0 text-[0.88rem] text-muted-foreground">No one has joined yet. Share the class code: <strong>{joinCode}</strong></p>
              : (
                <div className="grid gap-1.5">
                  {Object.entries(stats.languages).map(([lang, count]) => (
                    <div key={lang} className="flex items-center justify-between rounded-lg bg-muted px-3 py-1.5">
                      <span className="text-[0.9rem] font-semibold">{LANGUAGES.find(l => l.code === lang)?.name || lang}</span>
                      <span className="text-[0.85rem] text-muted-foreground">{count} student{count !== 1 ? 's' : ''}</span>
                    </div>
                  ))}
                </div>
              )
            }
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
