import { useEffect, useRef, useState } from 'react'
import { Users, X, Waveform } from '@phosphor-icons/react'
import { getPersonaVoiceMode, getPersonas } from '../api/client'
import { PERSONA_ICON_KEYS, PersonaAvatarIcon } from '../utils/personaIcons'

export default function PersonaPickerPopup({ onSelect, onDismiss }) {
  const [personas, setPersonas] = useState([])
  const [loading, setLoading] = useState(true)
  const [voiceMode, setVoiceMode] = useState('bey')
  const overlayRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    getPersonas()
      .then(d => { if (!cancelled) setPersonas(d.personas || []) })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false) })
    getPersonaVoiceMode()
      .then(d => { if (!cancelled && d?.mode) setVoiceMode(d.mode) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  function handleOverlayClick(e) {
    if (e.target === overlayRef.current) onDismiss()
  }

  return (
    <div
      ref={overlayRef}
      className="modal-backdrop"
      onClick={handleOverlayClick}
      style={{
        position: 'fixed', inset: 0,
        background: 'var(--surface-overlay)',

        zIndex: 1000,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 16,
      }}
    >
      <div className="modal-panel" style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 20,
        width: '100%', maxWidth: 520,
        padding: '24px 20px',
        position: 'relative',
        boxShadow: '0 24px 64px var(--elev-overlay)',
      }}>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close this window"
          style={{
            position: 'absolute', top: 14, right: 14,
            background: 'none', border: 'none',
            color: 'var(--text-muted)', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            width: 32, height: 32, borderRadius: '50%',
          }}
        >
          <X size={20} weight="bold" />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <Waveform size={24} weight="duotone" color="var(--accent)" />
          <span style={{ fontWeight: 800, fontSize: '1.12rem' }}>Chat with a study buddy</span>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: 16, lineHeight: 1.5 }}>
          Pick a buddy to talk things through with. They listen, walk through ideas with you, and speak your language.
        </p>
        <div style={{ display: 'grid', gap: 8, marginBottom: 18 }}>
          <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-muted)' }}>How do you want to hear them?</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }} role="radiogroup" aria-label="Persona voice mode">
            {[
              { value: 'bey', label: 'Beyond Presence', hint: 'New tab' },
              { value: 'elevenlabs', label: 'ElevenLabs', hint: 'This page' },
              { value: 'both', label: 'Both', hint: 'Tab and page' },
            ].map((opt) => {
              const active = voiceMode === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setVoiceMode(opt.value)}
                  style={{
                    padding: '10px 8px',
                    borderRadius: 12,
                    border: `2px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                    background: active ? 'var(--accent-soft)' : 'var(--surface-soft)',
                    cursor: 'pointer',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text)' }}>{opt.label}</span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{opt.hint}</span>
                </button>
              )
            })}
          </div>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Both keeps the Beyond Presence tab and adds the in-page ElevenLabs read-aloud panel.
          </span>
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 32, color: 'var(--text-muted)' }}>
            Finding your buddies…
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 10,
          }}>
            {personas.map((p, i) => (
              <PersonaCard
                key={p.id}
                persona={p}
                fallbackIconKey={PERSONA_ICON_KEYS[i] || 'flower'}
                onSelect={() => onSelect(p, voiceMode)}
              />
            ))}
          </div>
        )}

        <div style={{
          marginTop: 18,
          padding: '10px 14px',
          background: 'var(--surface-soft)',
          borderRadius: 12,
          border: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', gap: 8,
          fontSize: '0.82rem', color: 'var(--text-muted)',
        }}>
          <Users size={16} weight="duotone" />
          <span>What you share here stays between you and your buddy.</span>
        </div>
      </div>
    </div>
  )
}

function PersonaCard({ persona, fallbackIconKey, onSelect }) {
  const [hovered, setHovered] = useState(false)

  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: hovered ? 'var(--accent-soft)' : 'var(--surface-soft)',
        border: `2px solid ${hovered ? 'var(--accent)' : 'var(--border)'}`,
        borderRadius: 16,
        padding: '16px 12px',
        cursor: 'pointer',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
        transition: 'all 0.15s ease',
        textAlign: 'center',
      }}
    >
      <div style={{
        width: 52, height: 52, borderRadius: '50%',
        background: persona.color || 'var(--accent)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0,
      }}>
        <PersonaAvatarIcon iconKey={persona.icon || fallbackIconKey} size={24} color="var(--text-inverse)" />
      </div>
      <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text)' }}>
        {persona.name}
      </div>
      <div style={{
        fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: 1.4,
        display: '-webkit-box', WebkitLineClamp: 3,
        WebkitBoxOrient: 'vertical', overflow: 'hidden',
      }}>
        {persona.style}
      </div>
    </button>
  )
}
