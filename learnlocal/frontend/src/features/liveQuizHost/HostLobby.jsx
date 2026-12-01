import { ArrowLeft, GameController, HourglassHigh, RocketLaunch, X } from '@phosphor-icons/react'

export default function HostLobby({
  gameInfo,
  totalQ,
  participantCount,
  participants,
  connected,
  joinUrl,
  joinCode,
  actionLoading,
  onDashboard,
  onKick,
  onStart,
}) {
  return (
    <div className="lqh-page">
      <div className="lqh-wrap">
        {/* Header */}
        <div className="lqh-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <button
              onClick={onDashboard}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                background: 'var(--surface)', border: '1px solid var(--border)',
                borderRadius: 'var(--radius-frame)', padding: '12px 16px',
                color: 'var(--text)', cursor: 'pointer',
                fontSize: '0.9rem', fontWeight: 500,
                transition: 'all 0.2s ease',
              }}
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
              My Dashboard
            </button>
            <div>
              <h1 className="lqh-title">
                <span className="lqh-title-icon">
                  <GameController size={28} weight="fill" color="var(--accent)" />
                </span>
                <span>{gameInfo?.quiz_title || 'Class Quiz'}</span>
              </h1>
              <div className="lqh-sub">
                {totalQ} questions to play • {participantCount} joined so far
              </div>
            </div>
          </div>
          <div className="lqh-conn" style={{ background: connected ? 'var(--hue-5-wash)' : 'var(--accent-wash)' }}>
            <div
              className="lqh-conn-dot"
              style={{
                background: connected ? 'var(--success)' : 'var(--accent)',
                animation: connected ? 'lqh-pulse 2s infinite' : 'none',
              }}
            />
            <span style={{ color: connected ? 'var(--success)' : 'var(--accent)', fontSize: '0.9rem', fontWeight: 500 }}>
              {connected ? 'Connected and Live' : 'Reconnecting for you…'}
            </span>
          </div>
        </div>

        <div className="lqh-lobby-grid">
          {/* Player list */}
          <div className="lqh-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
              <h2 className="lqh-card-title">
                Who Is Here
              </h2>
              <span className="lqh-count-pill">
                {participantCount}
              </span>
            </div>
            <div className="lqh-player-grid">
              {participants.map((p, idx) => (
                <div
                  key={p.id}
                  style={{
                    background: 'var(--accent-soft)',
                    border: '2px solid var(--accent)',
                    color: 'var(--accent)',
                    borderRadius: 'var(--radius-frame)',
                    padding: '12px 16px',
                    fontWeight: 500,
                    fontSize: '0.9rem',
                    animation: `lqh-slide-in 0.3s ease ${idx * 0.05}s both`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    position: 'relative',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                    <div style={{
                      width: 36,
                      height: 36,
                      borderRadius: 'var(--radius-soft)',
                      background: 'var(--accent)',
                      color: 'var(--text-inverse)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 500,
                      fontSize: '0.9rem',
                      flexShrink: 0,
                    }}>
                      {p.nickname.charAt(0).toUpperCase()}
                    </div>
                    <span style={{ whiteSpace: 'normal', overflowWrap: 'anywhere', lineHeight: 1.25, fontSize: '0.88rem' }}>{p.nickname}</span>
                  </div>
                  <button
                    onClick={() => onKick(p.id, p.nickname)}
                    style={{
                      background: 'transparent',
                      border: '1px solid var(--accent)',
                      borderRadius: 'var(--radius-soft)',
                      color: 'var(--accent)',
                      cursor: 'pointer',
                      padding: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      transition: 'all 0.2s',
                    }}
                    onMouseEnter={(e) => {
                      e.target.style.background = 'var(--accent)'
                      e.target.style.color = 'var(--text-inverse)'
                    }}
                    onMouseLeave={(e) => {
                      e.target.style.background = 'transparent'
                      e.target.style.color = 'var(--accent)'
                    }}
                    title="Take student out"
                  >
                    <X size={18} weight="bold" />
                  </button>
                </div>
              ))}
              {participants.length === 0 && (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.95rem', padding: '24px 0', gridColumn: '1 / -1', textAlign: 'center' }}>
                  No one has joined yet - share the big code on the right to invite your class.
                </div>
              )}
            </div>
          </div>

          {/* PIN card + start */}
          <div className="lqh-join-col">
            <div className="lqh-join-card" style={{ boxShadow: `0 8px 24px var(--accent)20` }}>
              <div className="lqh-join-label">
                Join Code for Students
              </div>

              <div className="lqh-join-code">
                {joinCode ? `${joinCode.slice(0,3)} ${joinCode.slice(3)}` : '······'}
              </div>

              <div style={{
                background: 'var(--accent-soft)',
                border: '1px solid var(--accent)',
                borderRadius: 'var(--radius-frame)',
                padding: '12px 16px',
                fontSize: '0.88rem',
                color: 'var(--text)',
                lineHeight: 1.5,
              }}>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: 4 }}>Tell students to go to:</div>
                <strong style={{ color: 'var(--accent)' }}>{joinUrl}</strong>
              </div>
            </div>

            <button
              id="start-game-btn"
              onClick={onStart}
              disabled={actionLoading}
              className="lqh-start-btn"
              style={{
                boxShadow: `0 8px 20px var(--accent)40`,
                transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                opacity: actionLoading ? 0.7 : 1,
                transform: actionLoading ? 'scale(0.98)' : 'scale(1)',
              }}
              onMouseEnter={(e) => !actionLoading && (e.target.style.transform = 'scale(1.02)')}
              onMouseLeave={(e) => !actionLoading && (e.target.style.transform = 'scale(1)')}
            >
              {actionLoading ? <><HourglassHigh size={20} weight="bold" /><span>Getting started…</span></> : <><RocketLaunch size={20} weight="bold" /><span>{`Let's Begin (${participantCount} ready)`}</span></>}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
