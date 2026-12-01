import { SpeakerHigh as Volume2, StopCircle } from '@phosphor-icons/react'
import { useTTS } from '../hooks/useTTS'

// Shared hear button. `text` is the passage, `language` is the short code
// (en, hi, kn, te, ml, mr). `id` is optional. When omitted a timestamp id is
// used so the button manages its own playback state.
export default function TtsButton({ text, language = 'en', panelId: panelIdProp, id, label = 'Hear the passage', small = false }) {
  const tts = useTTS()
  const panelId = panelIdProp || id || `tts-${Date.now()}`
  const isPlaying = tts.playingId === panelId
  const size = small ? 14 : 18
  const disabled = !text || !text.trim()
  return (
    <button
      type="button"
      className="pill-button"
      onClick={(e) => { e.stopPropagation(); tts.speak(text, language, panelId) }}
      disabled={disabled}
      title={isPlaying ? 'Stop reading' : 'Listen to this'}
      aria-pressed={isPlaying}
      style={small ? { padding: '4px 8px' } : undefined}
    >
      {isPlaying ? <StopCircle size={size} weight="fill" /> : <Volume2 size={size} weight="fill" />}
      <span>{isPlaying ? 'Stop' : label}</span>
    </button>
  )
}
