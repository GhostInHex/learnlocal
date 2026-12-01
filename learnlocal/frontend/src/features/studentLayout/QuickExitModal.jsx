import { DoorOpen } from '@phosphor-icons/react'

export default function QuickExitModal({ isExiting, onStay, onLeave }) {
  return (
    <div className="sl-modal-backdrop" style={{ zIndex: 3000, padding: 'var(--space-4)' }}>
      <div style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-frame)',
        padding: 'var(--space-8)',
        maxWidth: '400px',
        width: '100%',
        boxShadow: 'var(--elev-overlay)',
        display: 'grid',
        gap: 'var(--space-5)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-2)' }}>
          <div style={{
            width: '44px',
            height: '44px',
            borderRadius: 'var(--radius-frame)',
            background: 'var(--surface-selected)',
            display: 'grid',
            placeItems: 'center',
            color: 'var(--accent)',
            flexShrink: 0,
          }}>
            <DoorOpen size={22} weight="duotone" />
          </div>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 500, color: 'var(--text-1)' }}>Leave LearnLocal?</h2>
        </div>

        <p style={{
          margin: 0,
          fontSize: '0.95rem',
          color: 'var(--text-2)',
          lineHeight: '1.5',
        }}>
          Checking in: are you alright? If something feels off, reach out to your teacher before you head out.
        </p>

        <div style={{
          display: 'flex',
          gap: 'var(--space-3)',
          marginTop: 'var(--space-3)',
        }}>
          <button
            type="button"
            onClick={onStay}
            disabled={isExiting}
            style={{
              flex: 1,
              padding: 'var(--space-3) var(--space-4)',
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              color: 'var(--text-1)',
              borderRadius: 'var(--radius-frame)',
              fontSize: '0.95rem',
              fontWeight: '600',
              cursor: isExiting ? 'not-allowed' : 'pointer',
              transition: 'background 0.2s',
              opacity: isExiting ? 0.65 : 1,
            }}
            onMouseOver={(e) => { e.currentTarget.style.background = 'var(--surface-card)' }}
            onMouseOut={(e) => { e.currentTarget.style.background = 'var(--surface)' }}
          >
            Stay here
          </button>
          <button
            type="button"
            onClick={onLeave}
            disabled={isExiting}
            style={{
              flex: 1,
              padding: 'var(--space-3) var(--space-4)',
              border: 'none',
              background: 'var(--accent)',
              color: 'var(--accent-contrast)',
              borderRadius: 'var(--radius-frame)',
              fontSize: '0.95rem',
              fontWeight: '600',
              cursor: isExiting ? 'not-allowed' : 'pointer',
              transition: 'opacity 0.2s',
              opacity: isExiting ? 0.65 : 1,
            }}
            onMouseOver={(e) => { e.currentTarget.style.opacity = '0.85' }}
            onMouseOut={(e) => { e.currentTarget.style.opacity = '1' }}
          >
            {isExiting ? 'Leaving...' : 'Yes, leave'}
          </button>
        </div>
      </div>
    </div>
  )
}
