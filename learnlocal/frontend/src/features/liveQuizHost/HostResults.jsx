import { ArrowLeft, Medal, Trophy } from '@phosphor-icons/react'

export default function HostResults({ results, gameInfo, totalQ, onDashboard }) {
  const leaderboard = results?.leaderboard || []
  const totalQs = results?.question_count || totalQ

  return (
    <div className="lqp-page">
      <div className="lqh-results-wrap">
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ marginBottom: 12 }}><Trophy size={48} weight="fill" /></div>
          <h1 style={{ margin: '0 0 8px', fontSize: '2rem', fontWeight: 500 }}>
            That's a Wrap - Well Done, Class!
          </h1>
          <div style={{ color: 'var(--text-muted)' }}>
            {gameInfo?.quiz_title || 'Class Quiz'} • {leaderboard.length} took part
          </div>
        </div>

        <div className="lqh-board">
          <div className="lqh-board-head">
            FINAL CELEBRATION BOARD
          </div>
          {leaderboard.length === 0 && (
            <div style={{ padding: '24px', color: 'var(--text-muted)', textAlign: 'center' }}>
              No one joined this game.
            </div>
          )}
          {leaderboard.map((p, i) => (
            <div
              key={p.participant_id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                padding: '16px 24px',
                borderBottom: '1px solid var(--border)',
                background: i === 0 ? 'var(--accent-soft)' : 'transparent',
              }}
            >
              <div style={{
                width: 38,
                height: 38,
                borderRadius: 'var(--radius-frame)',
                background: i === 0 ? 'var(--accent)' : i === 1 ? 'var(--surface-soft)' : i === 2 ? 'var(--surface-soft)' : 'var(--surface)',
                border: '1px solid var(--border)',
                display: 'grid',
                placeItems: 'center',
                fontWeight: 500,
                fontSize: i < 3 ? '1.2rem' : '0.95rem',
              }}>
                {i < 3 ? <Medal size={20} weight={i === 0 ? 'fill' : 'bold'} /> : i + 1}
              </div>
              <div style={{ flex: 1, fontWeight: 500, fontSize: '1rem' }}>
                {p.nickname}
              </div>
              <div style={{ color: 'var(--success)', fontWeight: 500, fontSize: '1.1rem' }}>
                {p.total_score.toLocaleString()}
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem', width: 44, textAlign: 'right' }}>
                {p.correct_count}/{totalQs}
              </div>
            </div>
          ))}
        </div>

        <div style={{ textAlign: 'center', marginTop: 28 }}>
          <button
            onClick={onDashboard}
            style={{
              height: 48,
              padding: '0 32px',
              borderRadius: 'var(--radius-frame)',
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              color: 'var(--text)',
              fontWeight: 500,
              cursor: 'pointer',
              fontSize: '0.95rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <ArrowLeft size={16} weight="bold" />
            Return to Dashboard
          </button>
        </div>
      </div>
    </div>
  )
}
