import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getReteachPlan, setPracticeFocus } from '../api/client'
import Spinner from './Spinner'

export default function TeacherCopilot() {
  const queryClient = useQueryClient()
  const [assignState, setAssignState] = useState({}) // topic -> 'idle' | 'saving' | 'done' | 'error'
  const { data, isLoading, error } = useQuery({
    queryKey: ['teacher-reteach-plan'],
    queryFn: getReteachPlan,
  })

  async function assignFocus(topic) {
    setAssignState(s => ({ ...s, [topic]: 'saving' }))
    try {
      await setPracticeFocus(topic)
      setAssignState(s => ({ ...s, [topic]: 'done' }))
    } catch (_) {
      setAssignState(s => ({ ...s, [topic]: 'error' }))
    }
  }

  async function clearFocus() {
    try {
      await setPracticeFocus('')
      queryClient.invalidateQueries({ queryKey: ['teacher-reteach-plan'] })
    } catch (_) {}
  }

  return (
    <section style={{ marginBottom: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>Monday-Morning Co-Pilot</h2>
        <button
          type="button"
          onClick={clearFocus}
          title="Remove the pinned Daily Practice topic"
          style={{ padding: '6px 14px', borderRadius: 10, border: '1px solid var(--color-border)', background: 'var(--color-surface-2)', color: 'var(--color-text-muted)', fontSize: '0.82rem', cursor: 'pointer' }}
        >
          Clear practice focus
        </button>
      </div>
      {isLoading && <p style={{ color: 'var(--color-text-muted)' }}><Spinner size={14} /> Looking at where the class is stuck…</p>}
      {error && <p style={{ color: 'var(--color-danger)' }}>Could not load the reteach plan just now.</p>}
      {data && data.cards.length === 0 && (
        <p style={{ color: 'var(--color-text-muted)' }}>{data.message}</p>
      )}
      {data && data.cards.map(card => (
        <div key={card.topic} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 14, padding: 16, marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
            <strong style={{ fontSize: '1rem' }}>{card.topic}</strong>
            <span style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
              {Math.round(card.avg_mastery * 100)}% avg · {card.affected_count} learner{card.affected_count === 1 ? '' : 's'} · ~{card.estimated_minutes} min
            </span>
          </div>
          <div style={{ fontSize: '0.9rem', marginTop: 8 }}>🛠 {card.suggested_activity}</div>
          <div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginTop: 4 }}>
            Grouping: {card.suggested_grouping} · {card.affected_students.slice(0, 6).map(s => s.name).join(', ')}{card.affected_students.length > 6 ? ` +${card.affected_students.length - 6} more` : ''}
          </div>
          <button
            type="button"
            onClick={() => assignFocus(card.topic)}
            disabled={assignState[card.topic] === 'saving' || assignState[card.topic] === 'done'}
            style={{ marginTop: 10, padding: '8px 16px', borderRadius: 10, border: 'none', background: assignState[card.topic] === 'done' ? 'var(--color-success)' : 'var(--color-primary)', color: 'var(--text-inverse)', fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer', opacity: assignState[card.topic] === 'saving' ? 0.7 : 1 }}
          >
            {assignState[card.topic] === 'done' ? '✓ Pinned for Daily Practice' : assignState[card.topic] === 'saving' ? 'Pinning…' : assignState[card.topic] === 'error' ? 'Try again' : 'Make this the practice focus'}
          </button>
        </div>
      ))}
    </section>
  )
}
