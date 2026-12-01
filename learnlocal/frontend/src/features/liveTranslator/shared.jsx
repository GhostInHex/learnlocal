import { useRef, useState } from 'react'
import FormattedText, { normalizeOutputText } from '../../components/FormattedText'
import Spinner from '../../components/Spinner'

export const C = {
  primary: 'var(--accent)',
  primaryLight: 'var(--surface-selected)',
  surface: 'var(--surface)',
  surfaceAlt: 'var(--surface-card)',
  border: 'var(--border)',
  textPrimary: 'var(--text-1)',
  textSecondary: 'var(--text-2)',
  danger: 'var(--accent)',
  dangerLight: 'var(--surface-selected)',
  green: 'var(--success)',
}

// ── Markdown renderer (subset) ─────────────────────────────────
export function renderMarkdown(text) {
  if (!text) return null
  return <FormattedText text={text} fontSize={15} headingSize={16} color={C.textPrimary} />
}

export function cleanOutput(value) {
  return normalizeOutputText(value || '')
}

export function cleanChunkOutput(chunk) {
  const next = { ...(chunk || {}) }
  if (typeof next.translated === 'string') next.translated = cleanOutput(next.translated)
  if (typeof next.text === 'string') next.text = cleanOutput(next.text)
  return next
}

export function langName(languages, code) {
  return languages.find(l => l.code === code)?.name || code
}

// ── Pulsing dot indicator ──────────────────────────────────────
export function TypingDots() {
  return (
    <div style={{ display: 'flex', padding: 'var(--space-2) 0', alignItems: 'center' }}>
      <Spinner size={18} color={C.primary} />
    </div>
  )
}

// ── TTS streaming playback (identical to TranslateLearn) ───────
const _TTS_BCP47 = { ar: 'ar', de: 'de-DE', en: 'en-US', es: 'es-ES', fr: 'fr-FR', hi: 'hi-IN', pt: 'pt-BR', ru: 'ru-RU', sw: 'sw', tr: 'tr-TR', zh: 'zh-CN', 'zh-TW': 'zh-TW', ta: 'ta-IN', so: 'so', bn: 'bn-BD', am: 'am', si: 'si-LK', ti: 'ti', ur: 'ur' }

export function useTTS() {
  const audioCtxRef = useRef(null)
  const playingRef = useRef(null)
  const [playingId, setPlayingId] = useState(null)

  function stop() {
    if (audioCtxRef.current) {
      try { audioCtxRef.current.close() } catch (_) {}
      audioCtxRef.current = null
    }
    window.speechSynthesis?.cancel()
    playingRef.current = null
    setPlayingId(null)
  }

  async function speak(text, language, id) {
    if (playingRef.current === id) { stop(); return }
    stop()
    if (!text?.trim()) return
    playingRef.current = id
    setPlayingId(id)
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)()
      audioCtxRef.current = ctx
      if (ctx.state === 'suspended') await ctx.resume()
      const response = await fetch('/api/tts/speak-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: normalizeOutputText(text).slice(0, 3000), language }),
      })
      if (!response.ok) { stop(); return }
      const reader = response.body.getReader()
      let buf = new Uint8Array(0)
      let scheduledUntil = ctx.currentTime
      let lastSource = null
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
            const startAt = Math.max(scheduledUntil, ctx.currentTime + 0.05)
            src.start(startAt)
            scheduledUntil = startAt + decoded.duration
            lastSource = src
            gotAudio = true
          } catch (_) {}
        }
      }
      while (true) {
        const { done, value } = await reader.read()
        if (value) {
          const merged = new Uint8Array(buf.length + value.length)
          merged.set(buf); merged.set(value, buf.length); buf = merged
          await flush()
        }
        if (done) break
      }
      if (lastSource) {
        lastSource.onended = () => {
          if (audioCtxRef.current === ctx) { playingRef.current = null; setPlayingId(null) }
        }
      } else if (gotAudio) {
        playingRef.current = null; setPlayingId(null)
      } else {
        // Server returned silence — fall back to browser Web Speech API
        if (window.speechSynthesis) {
          const utt = new SpeechSynthesisUtterance(text.slice(0, 3000))
          utt.lang = _TTS_BCP47[language] || language
          utt.onend = () => { if (playingRef.current === id) { playingRef.current = null; setPlayingId(null) } }
          utt.onerror = () => { if (playingRef.current === id) { playingRef.current = null; setPlayingId(null) } }
          window.speechSynthesis.speak(utt)
        } else {
          stop()
        }
      }
    } catch (_) { stop() }
  }

  return { speak, stop, playingId }
}
