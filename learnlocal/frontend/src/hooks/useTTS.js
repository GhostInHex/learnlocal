import { useRef, useState } from 'react'
import { normalizeOutputText } from '../components/FormattedText'

const TTS_BCP47 = {
  ar: 'ar', de: 'de-DE', en: 'en-US', es: 'es-ES', fr: 'fr-FR', hi: 'hi-IN',
  pt: 'pt-BR', ru: 'ru-RU', sw: 'sw', tr: 'tr-TR', zh: 'zh-CN', 'zh-TW': 'zh-TW',
  ta: 'ta-IN', so: 'so', bn: 'bn-BD', am: 'am', si: 'si-LK', ti: 'ti', ur: 'ur',
  kn: 'kn-IN', te: 'te-IN', ml: 'ml-IN', mr: 'mr-IN',
}

export function speakWithWebSpeech(text, language, onDone) {
  if (!window.speechSynthesis) {
    if (onDone) onDone()
    return
  }
  window.speechSynthesis.cancel()
  const utt = new SpeechSynthesisUtterance(normalizeOutputText(text).slice(0, 3000))
  utt.lang = TTS_BCP47[language] || language || 'en-US'
  if (onDone) {
    utt.onend = onDone
    utt.onerror = onDone
  }
  window.speechSynthesis.speak(utt)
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

  async function speak(text, language, id) {
    if (playingRef.current === id) { stop(); return }
    stop()
    if (!text || !text.trim()) return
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
          merged.set(buf)
          merged.set(value, buf.length)
          buf = merged
          await flush()
        }
        if (done) break
      }

      if (lastSource) {
        lastSource.onended = () => {
          if (audioCtxRef.current === ctx) {
            playingRef.current = null
            setPlayingId(null)
          }
        }
      } else if (gotAudio) {
        playingRef.current = null
        setPlayingId(null)
      } else if (window.speechSynthesis) {
        // Server returned silence, fall back to the browser Web Speech API.
        speakWithWebSpeech(text, language, () => {
          if (playingRef.current === id) {
            playingRef.current = null
            setPlayingId(null)
          }
        })
      } else {
        stop()
      }
    } catch (_) {
      stop()
    }
  }

  return { speak, stop, playingId }
}

export default useTTS
