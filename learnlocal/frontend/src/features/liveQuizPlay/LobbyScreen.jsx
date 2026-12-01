import { ArrowLeft, GameController } from '@phosphor-icons/react'

export default function LobbyScreen({ participant, connected, onHome }) {
  return (
    <div className="lqp-page lqp-lobby">
      <button
        onClick={onHome}
        className="lqp-home-btn"
      >
        <ArrowLeft size={15} weight="bold" />
        Home
      </button>

      <div className="lqp-lobby-inner">
        <div style={{ marginBottom: 32 }}>
          <div className="lqp-lobby-icon" style={{ boxShadow: `0 8px 24px var(--accent)20` }}>
            <GameController size={40} weight="fill" color="var(--accent)" />
          </div>
          <h1 className="lqp-lobby-title">
            You Are In - Get Ready!
          </h1>
          <p className="lqp-lobby-sub">
            Hang tight - your teacher will begin very soon…
          </p>
        </div>

        <div className="lqp-nick-card" style={{ boxShadow: `0 8px 24px var(--accent)20` }}>
          <div className="lqp-nick-label">
            Playing as
          </div>
          <div className="lqp-nick-name">
            {participant?.nickname || '…'}
          </div>
        </div>

        <div className="lqp-conn-row">
          <div
            className="lqp-conn-dot"
            style={{ background: connected ? 'var(--success)' : 'var(--accent)' }}
          />
          <span className="lqp-conn-text">
            {connected ? 'Connected - you are all set' : 'Getting you back in…'}
          </span>
        </div>
      </div>
    </div>
  )
}
