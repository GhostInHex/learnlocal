import { ArrowLeft, CheckCircle, Medal, Trophy } from '@phosphor-icons/react'

export default function ResultsScreen({ results, participant, gameInfo, totalScore, onHome }) {
  const leaderboard = results?.leaderboard || []
  const myRank = participant
    ? leaderboard.findIndex((p) => p.participant_id === participant.participant_id) + 1
    : 0
  const totalQs = results?.question_count || 0

  return (
    <div className="lqp-page lqp-results">
      <div className="lqp-results-inner">
        {/* Back button */}
        <div className="lqp-back-row">
          <button
            onClick={onHome}
            className="lqp-back-btn"
            onMouseEnter={(e) => {
              e.target.style.background = 'var(--accent-soft)'
              e.target.style.color = 'var(--accent)'
            }}
            onMouseLeave={(e) => {
              e.target.style.background = 'var(--surface)'
              e.target.style.color = 'var(--text)'
            }}
          >
            <ArrowLeft size={16} weight="bold" />
            Home
          </button>
        </div>

        {/* Results header */}
        <div className="lqp-results-head">
          <div style={{ marginBottom: 16, animation: 'bounce 0.6s ease' }}>
            <Trophy size={56} weight="fill" color="var(--accent)" />
          </div>
          <h1 className="lqp-results-title">
            Well Played, Everyone!
          </h1>
          <p className="lqp-results-sub">
            {gameInfo?.quiz_title || 'Class Quiz'} - {leaderboard.length} friend{leaderboard.length !== 1 ? 's' : ''} played
          </p>
        </div>

        {/* Your Score Card */}
        {myRank > 0 && (
          <div className="lqp-score-card" style={{
            boxShadow: `0 12px 32px var(--accent)25`,
            animation: 'slideUp 0.6s ease',
          }}>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 500, textTransform: 'uppercase', marginBottom: 12, letterSpacing: '0.07em' }}>
              How You Did
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16, marginBottom: 16 }}>
              <div style={{
                width: 64,
                height: 64,
                borderRadius: 'var(--radius-frame)',
                background: 'var(--accent)',
                display: 'grid',
                placeItems: 'center',
                color: 'var(--text-inverse)',
                flexShrink: 0,
                fontWeight: 500,
                fontSize: '1.6rem',
              }}>
                {myRank === 1 ? <Trophy size={32} weight="fill" color="var(--text-inverse)" /> : myRank === 2 ? <Medal size={32} weight="fill" color="var(--text-inverse)" /> : myRank === 3 ? <Medal size={32} weight="bold" color="var(--text-inverse)" /> : myRank}
              </div>
              <div>
                <div style={{ color: 'var(--text)', fontSize: '0.95rem', fontWeight: 500 }}>
                  #{myRank} {myRank === 1 ? 'Top Spot' : myRank === 2 ? 'Second Spot' : myRank === 3 ? 'Third Spot' : `Spot ${myRank}`}
                </div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: 4 }}>
                  {participant?.nickname}
                </div>
              </div>
            </div>
            <div style={{
              background: 'var(--surface-overlay)',
              borderRadius: 'var(--radius-frame)',
              padding: '16px',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 12,
            }}>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: 'var(--type-label-sm)', fontWeight: 500, marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Your Points
                </div>
                <div style={{ color: 'var(--text)', fontSize: '1.8rem', fontWeight: 500 }}>
                  {totalScore.toLocaleString()}
                </div>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: 'var(--type-label-sm)', fontWeight: 500, marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Answered Well
                </div>
                <div style={{ color: 'var(--text)', fontSize: '1.8rem', fontWeight: 500 }}>
                  {(results?.leaderboard?.find((p) => p.participant_id === participant?.participant_id)?.correct_count || 0)}/{totalQs}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Celebration Board */}
        <div className="lqp-board">
          <div className="lqp-board-head">
            Celebration Board
          </div>
          {leaderboard.slice(0, 10).map((p, i) => {
            const isMe = participant && p.participant_id === participant.participant_id
            const medalIcons = [<Trophy key={0} size={16} weight="fill" />, <Medal key={1} size={16} weight="fill" />, <Medal key={2} size={16} weight="bold" />]
            return (
              <div
                key={p.participant_id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '16px 24px',
                  borderBottom: i < leaderboard.length - 1 ? '1px solid var(--border)' : 'none',
                  background: isMe ? 'var(--accent-soft)' : 'transparent',
                  transition: 'background 0.2s',
                }}
              >
                <div style={{
                  width: 36,
                  height: 36,
                  borderRadius: 'var(--radius-frame)',
                  background: i === 0 ? 'var(--accent)' : i === 1 ? 'var(--hue-2-mark)' : i === 2 ? 'var(--hue-5-mark)' : 'var(--surface-soft)',
                  display: 'grid',
                  placeItems: 'center',
                  fontWeight: 500,
                  fontSize: '1rem',
                  color: i < 3 ? 'var(--text-inverse)' : 'var(--text-muted)',
                  flexShrink: 0,
                }}>
                  {i < 3 ? medalIcons[i] : (i + 1)}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ color: isMe ? 'var(--accent)' : 'var(--text)', fontWeight: isMe ? 800 : 600, fontSize: '0.95rem' }}>
                    {p.nickname}{isMe && " (that's you!)"}
                  </div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    {p.correct_count}/{totalQs} answered well
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                  <div style={{ color: 'var(--accent)', fontWeight: 500, fontSize: '0.95rem' }}>
                    {p.total_score.toLocaleString()}
                  </div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 'var(--type-label-sm)' }}>
                    points
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        <p style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: 24, fontSize: '0.85rem', fontWeight: 500 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><CheckCircle size={16} weight="fill" color="var(--text-muted)" />Wonderful effort today - keep exploring and growing</span>
        </p>
      </div>
    </div>
  )
}
