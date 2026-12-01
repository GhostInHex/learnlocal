import { ArrowLeft, SignOut } from '@phosphor-icons/react'

export default function KickedScreen({ onHome }) {
  return (
    <div className="lqp-page" style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
    }}>
      <div className="lqp-kicked-card">
        <div style={{
          width: 72,
          height: 72,
          margin: '0 auto 24px',
          borderRadius: 'var(--radius-frame)',
          background: 'var(--accent-soft)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <SignOut size={40} weight="bold" color="var(--accent)" />
        </div>
        <h2 style={{
          color: 'var(--text)',
          fontSize: '1.5rem',
          fontWeight: 500,
          margin: '0 0 12px',
        }}>
          Time to Head Back
        </h2>
        <p style={{
          color: 'var(--text-muted)',
          fontSize: '0.95rem',
          lineHeight: 1.6,
          margin: '0 0 32px',
        }}>
          Your teacher has ended your turn in this quiz. You are welcome to join the next game with a new code.
        </p>
        <button
          onClick={onHome}
          style={{
            border: 'none',
            borderRadius: 'var(--radius-frame)',
            padding: '12px 16px',
            background: 'var(--accent)',
            color: 'var(--text-inverse)',
            fontWeight: 500,
            fontSize: '0.9rem',
            cursor: 'pointer',
            transition: 'all 0.2s',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
          }}
          onMouseEnter={(e) => { e.target.style.transform = 'translateY(-2px)' }}
          onMouseLeave={(e) => { e.target.style.transform = 'translateY(0)' }}
        >
          <ArrowLeft size={16} weight="bold" />
          Back to Home
        </button>
      </div>
    </div>
  )
}
