import { useEffect, useRef } from 'react'
import { ArrowSquareOut, PhoneDisconnect, X } from '@phosphor-icons/react'
import { PersonaAvatarIcon } from '../utils/personaIcons'
import TtsButton from './TtsButton'

export default function PersonaVoiceChat({ callData, onClose }) {
  const { call_url, persona, mode = 'bey', greeting, lastAssistantMessage, language = 'en' } = callData
  const windowRef = useRef(null)
  const showBey = mode === 'bey' || mode === 'both'
  const showElevenLabs = mode === 'elevenlabs' || mode === 'both'
  const greetingText = greeting || ''
  const lastMessageText = lastAssistantMessage || ''

  // Open the Beyond Presence call in a new tab only in bey or both mode.
  useEffect(() => {
    if (!showBey || !call_url) return undefined
    windowRef.current = window.open(call_url, '_blank', 'noopener,noreferrer')
    return () => {
      try { windowRef.current?.close() } catch (_) {}
    }
  }, [call_url, showBey])

  return (
    <div style={{
      position: 'fixed', bottom: 24, right: 24,
      zIndex: 1001,
      width: 300,
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 20,
      boxShadow: '0 16px 48px var(--elev-overlay)',
      overflow: 'hidden',
      display: 'flex', flexDirection: 'column',
    }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '12px 14px',
        borderBottom: '1px solid var(--border)',
        background: 'var(--surface-soft)',
        flexShrink: 0,
      }}>
        <div style={{
          width: 36, height: 36, borderRadius: '50%',
          background: persona.color || 'var(--accent)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0,
        }}>
          <PersonaAvatarIcon iconKey={persona.icon} size={18} color="var(--text-inverse)" />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{persona.name}</div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Study buddy · here with you now</div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Hang up"
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'var(--text-muted)', display: 'flex', padding: 4,
          }}
        >
          <X size={18} weight="bold" />
        </button>
      </div>

      {/* In-page ElevenLabs read-aloud panel. Playing here stays in this page. */}
      {showElevenLabs && (
        <div style={{
          display: 'flex', flexDirection: 'column',
          padding: '16px 16px 12px',
          gap: 10,
          background: `color-mix(in srgb, ${persona.color || 'var(--button-primary)'} 12%, transparent)`,
        }}>
          <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text)' }}>
            Listen to {persona.name}
          </div>
          {greetingText && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '10px 12px', borderRadius: 12,
              background: 'var(--surface)', border: '1px solid var(--border)',
            }}>
              <span style={{ flex: 1, fontSize: '0.83rem', lineHeight: 1.45, color: 'var(--text)' }}>
                {greetingText}
              </span>
              <TtsButton text={greetingText} language={language} panelId="persona-greeting" small />
            </div>
          )}
          {lastMessageText && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '10px 12px', borderRadius: 12,
              background: 'var(--surface)', border: '1px solid var(--border)',
            }}>
              <span style={{ flex: 1, fontSize: '0.83rem', lineHeight: 1.45, color: 'var(--text)' }}>
                {lastMessageText}
              </span>
              <TtsButton text={lastMessageText} language={language} panelId="persona-last-assistant" small />
            </div>
          )}
          {!lastMessageText && (
            <div style={{ fontSize: '0.8rem', lineHeight: 1.45, color: 'var(--text-muted)' }}>
              Play the greeting now. The next reply from {persona.name} will appear here.
            </div>
          )}
        </div>
      )}

      {/* Call launched notice */}
      {showBey && (
      <div style={{
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        padding: '28px 20px',
        gap: 14,
        background: showElevenLabs ? 'var(--surface-soft)' : `color-mix(in srgb, ${persona.color || 'var(--button-primary)'} 12%, transparent)`,
      }}>
        <div style={{
          width: 64, height: 64, borderRadius: '50%',
          background: persona.color || 'var(--accent)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <PersonaAvatarIcon iconKey={persona.icon} size={30} color="var(--text-inverse)" />
        </div>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: 4 }}>
            {persona.name} is here and ready when you are
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', lineHeight: 1.4 }}>
            Your chat is open in another tab. Pop back here once you wrap up.
          </div>
        </div>
        <a
          href={call_url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '8px 18px', borderRadius: 999,
            background: 'var(--accent)', color: 'var(--text-inverse)',
            fontWeight: 600, fontSize: '0.84rem',
            textDecoration: 'none',
          }}
        >
          <ArrowSquareOut size={14} weight="bold" />
          Jump back to the tab
        </a>
      </div>
      )}

      {/* End call button */}
      <div style={{
        padding: '10px 14px',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        borderTop: '1px solid var(--border)',
        background: 'var(--surface-soft)',
        flexShrink: 0,
      }}>
        <button
          type="button"
          onClick={onClose}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '8px 20px', borderRadius: 999,
            border: 'none', background: 'var(--fail-mark)', color: 'var(--text-inverse)',
            fontWeight: 700, fontSize: '0.86rem', cursor: 'pointer',
          }}
        >
          <PhoneDisconnect size={16} weight="fill" />
          Hang up
        </button>
      </div>
    </div>
  )
}
