import { CheckCircle } from '@phosphor-icons/react'

export default function AnswerBar({ choice, count, total, isCorrect, label, color }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
      <div style={{
        width: '100%',
        height: 160,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        position: 'relative',
        background: 'var(--surface-soft)',
        borderRadius: '10px 10px 0 0',
        overflow: 'hidden',
      }}>
        <div style={{
          width: '100%',
          borderRadius: '10px 10px 0 0',
          background: color,
          height: `${Math.max(pct, 2)}%`,
          transition: 'height 0.6s cubic-bezier(.22,1,.36,1)',
          position: 'relative',
          boxShadow: `0 4px 12px ${color}40`,
        }}>
          <div style={{
            position: 'absolute',
            top: -32,
            left: 0,
            right: 0,
            textAlign: 'center',
            color: color,
            fontWeight: 500,
            fontSize: '1.4rem',
            textShadow: '0 1px 2px var(--elev-overlay)',
          }}>
            {count}
          </div>
        </div>
      </div>
      <div style={{
        background: color,
        borderRadius: 'var(--radius-frame)',
        padding: '8px 12px',
        color: 'var(--text-inverse)',
        fontWeight: 500,
        fontSize: '0.9rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        width: '100%',
        boxShadow: `0 4px 12px ${color}40`,
      }}>
        <span style={{ fontSize: '1rem' }}>{label}</span>
        {isCorrect && <CheckCircle size={16} weight="fill" />}
      </div>
    </div>
  )
}
