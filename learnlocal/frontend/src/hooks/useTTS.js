import { useRef, useState } from 'react'
import { normalizeOutputText } from '../components/FormattedText'

const TTS_BCP47 = {
  ar: 'ar', de: 'de-DE', en: 'en-US', es: 'es-ES', fr: 'fr-FR', hi: 'hi-IN',
  pt: 'pt-BR', ru: 'ru-RU', sw: 'sw', tr: 'tr-TR', zh: 'zh-CN', 'zh-TW': 'zh-TW',
  ta: 'ta-IN', so: 'so', bn: 'bn-BD', am: 'am', si: 'si-LK', ti: 'ti', ur: 'ur',
  kn: 'kn-IN', te: 'te-IN', ml: 'ml-IN', mr: 'mr-IN',
}

const MAX_CHUNK = 1200

export function chunkText(text) {
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  const chunks = []
  for (const para of paragraphs) {
    if (para.length <= MAX_CHUNK) { chunks.push(para); continue }
    let remaining = para
    while (remaining.length > MAX_CHUNK) {
      const cut = remaining.lastIndexOf(' ', MAX_CHUNK)
      const end = cut > 0 ? cut : MAX_CHUNK
      chunks.push(remaining.slice(0, end))
      remaining = remaining.slice(end).trim()
    }
    if (remaining) chunks.push(remaining)
  }
  return chunks
}

export function speakWithWebSpeech(text, language, onDone) {
  if (!window.speechSynthesis) {
    if (onDone) onDone()
    return
  }
  window.speechSynthesis.cancel()
  const chunks = chunkText(normalizeOutputText(text))
  let idx = 0
  const speakNext = () => {
    if (idx >= chunks.length) { if (onDone) onDone(); return }
    const utt = new SpeechSynthesisUtterance(chunks[idx])
    utt.lang = TTS_BCP47[language] || language || 'en-US'
    utt.onend = () => { idx += 1; speakNext() }
    utt.onerror = () => { idx += 1; speakNext() }
    window.speechSynthesis.speak(utt)
  }
  speakNext()
}

export function useTTS() {
  const audioCtxRef = useRef(null)
  const playingRef = useRef(null)
  const [playingId, setPlayingId] = useState(null)

  function stop() {
    if (audioCtxRef.current) {
      try { audioCtxRef.current.close() } catch (_) {}
      audioCtxRef.current = null
    }
    if (window.speechSynthesis) window.speechSynthesis.cancel()
    playingRef.current = null
    setPlayingId(null)
  }

  async function playChunk(ctx, chunkText, language, schedule) {
    const response = await fetch('/api/tts/speak-stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: chunkText, language }),
    })
    if (!response.ok) return false
    const reader = response.body.getReader()
    let buf = new Uint8Array(0)
    let gotAudio = false

    const flush = async () => {
      while (buf.length >= 4) {
        const chunkLen = new DataView(buf.buffer, 0, 4).getUint32(0, true)
        if (buf.length < 4 + chunkLen) break
        const wav = buf.slice(4, 4 + chunkLen)
        buf = buf.slice(4 + chunkLen)
        try {
          const decoded = await ctx.decodeAudioData(wav.buffer)
          if (audioCtxRef.current !== ctx) return
          const src = ctx.createBufferSource()
          src.buffer = decoded
          src.connect(ctx.destination)
          const startAt = Math.max(schedule.until, ctx.currentTime + 0.05)
          src.start(startAt)
          schedule.until = startAt + decoded.duration
          schedule.lastSource = src
          gotAudio = true
        } catch (_) {}
      }
    }

    while (true) {
      const { done, value } = await reader.read()
      if (value) {
        const merged = new Uint8Array(buf.length + value.length)
        merged.set(buf)
        merged.set(value, buf.length)
        buf = merged
        await flush()
      }
      if (done) break
    }
    return gotAudio
  }

  async function speak(text, language, id) {
    if (playingRef.current === id) { stop(); return }
    stop()
    const clean = normalizeOutputText(text)
    if (!clean || !clean.trim()) return
    playingRef.current = id
    setPlayingId(id)
    try {
      const chunks = chunkText(clean)
      let anyAudio = false
      const schedule = { until: 0, lastSource: null }
      for (const chunk of chunks) {
        if (playingRef.current !== id) return
        if (!audioCtxRef.current) {
          const ctx = new (window.AudioContext || window.webkitAudioContext)()
          audioCtxRef.current = ctx
          if (ctx.state === 'suspended') await ctx.resume()
          schedule.until = ctx.currentTime
        }
        const got = await playChunk(audioCtxRef.current, chunk, language, schedule)
        if (got) anyAudio = true
      }
      if (playingRef.current !== id) return
      if (!anyAudio) {
        speakWithWebSpeech(text, language, () => {
          if (playingRef.current === id) {
            playingRef.current = null
            setPlayingId(null)
          }
        })
        return
      }
      const ctx = audioCtxRef.current
      if (schedule.lastSource) {
        schedule.lastSource.onended = () => {
          if (audioCtxRef.current === ctx && playingRef.current === id) {
            playingRef.current = null
            setPlayingId(null)
          }
        }
      } else {
        playingRef.current = null
        setPlayingId(null)
      }
    } catch (_) {
      stop()
    }
  }

  return { speak, stop, playingId }
}

export default useTTS
