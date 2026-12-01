import { ArrowLeft, CheckCircle, HourglassHigh, PencilSimple, Star, XCircle } from '@phosphor-icons/react'
import CountdownRing from './CountdownRing'

const CHOICE_STYLES = [
  { bg: 'var(--hue-1-mark)', badge: 'var(--hue-1-mark)', label: 'A' },
  { bg: 'var(--hue-2-mark)', badge: 'var(--hue-2-mark)', label: 'B' },
  { bg: 'var(--hue-5-mark)', badge: 'var(--hue-5-mark)', label: 'C' },
  { bg: 'var(--fail-mark)', badge: 'var(--fail-mark)', label: 'D' },
]

export default function QuizScreen({
  gameInfo,
  currentQIndex,
  participant,
  totalScore,
  timeLeft,
  answered,
  myAnswer,
  myScore,
  answerRevealed,
  onAnswer,
  onHome,
}) {
  const currentQ = gameInfo?.current_question
  const choices = currentQ?.choices || []
  const currentChoice = myAnswer !== null ? choices[myAnswer] : null
  const statusIcon = answered && myAnswer !== null
    ? (answerRevealed
      ? (currentChoice?.is_correct
        ? <CheckCircle size={44} weight="fill" />
        : <XCircle size={44} weight="fill" />)
      : <PencilSimple size={44} weight="fill" />)
    : <HourglassHigh size={44} weight="fill" />
  const statusColor = answered && myAnswer !== null
    ? (answerRevealed
      ? (currentChoice?.is_correct ? 'var(--success)' : 'var(--accent)')
      : 'var(--accent)')
    : 'var(--text-muted)'

  return (
    <div className="lqp-page lqp-quiz">
      {/* Header bar */}
      <div className="lqp-topbar">
        <button
          onClick={onHome}
          className="lqp-topbar-back"
        >
          <ArrowLeft size={15} weight="bold" />
        </button>
        <span className="lqp-topbar-nick">
          {participant?.nickname}
        </span>
        <span className="lqp-score-pill">
          <Star size={16} weight="fill" />
          <span>{totalScore.toLocaleString()}</span>
        </span>
      </div>

      {/* Question body */}
      <div className="lqp-quiz-body">
        {/* Timer + question */}
        <div className="lqp-q-row">
          <div style={{ flexShrink: 0, marginTop: 12 }}>
            {!answered && !answerRevealed && (
              <CountdownRing seconds={timeLeft} total={20} />
            )}
            {(answered || answerRevealed) && (
              <div
                className="lqp-status-box"
                style={{
                  color: statusColor,
                  boxShadow: `0 8px 20px ${statusColor}20`,
                }}
              >
                {statusIcon}
              </div>
            )}
          </div>

          <div style={{ flex: 1, paddingTop: 8 }}>
            <div className="lqp-q-count">
              Question {(gameInfo?.current_question_index ?? 0) + 1} of {gameInfo?.question_count ?? '?'}
            </div>
            <h2 className="lqp-q-text">
              {currentQ?.body || 'Getting your question…'}
            </h2>
          </div>
        </div>

        {/* Answer feedback */}
        {answered && !answerRevealed && (
          <div style={{
            background: 'var(--accent-soft)',
            border: `2px solid var(--accent)`,
            borderRadius: 'var(--radius-frame)',
            padding: '16px 24px',
            color: 'var(--accent)',
            fontWeight: 500,
            textAlign: 'center',
            fontSize: '0.95rem',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            boxShadow: `0 6px 16px var(--accent)20`,
            animation: 'slideUp 0.3s ease',
          }}>
            <CheckCircle size={20} weight="fill" />
            <span>Got it - your answer is in. Hold on for the next moment.</span>
          </div>
        )}

        {answered && answerRevealed && (
          <div style={{
            background: myScore > 0 ? 'var(--hue-5-wash)' : 'var(--accent-wash)',
            border: `2px solid ${myScore > 0 ? 'var(--success)' : 'var(--accent)'}`,
            borderRadius: 'var(--radius-frame)',
            padding: '16px 24px',
            color: myScore > 0 ? 'var(--success)' : 'var(--accent)',
            fontWeight: 500,
            textAlign: 'center',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            boxShadow: `0 6px 16px ${myScore > 0 ? 'var(--success)' : 'var(--accent)'}20`,
            animation: 'slideUp 0.3s ease',
          }}>
            {myScore > 0 ? <><CheckCircle size={20} weight="fill" /><span>Yes! Great thinking! +{myScore} points</span></> : <><span>Not quite - great effort, let's keep going.</span></>}
          </div>
        )}

        {/* Choice buttons */}
        <div className="lqp-choice-grid">
          {choices.map((choice, i) => {
            const style = CHOICE_STYLES[i] || CHOICE_STYLES[0]
            const isMyChoice = myAnswer === i
            const isCorrect = choice.is_correct
            const selectedBorder = isMyChoice ? `4px solid ${style.badge}` : '4px solid transparent'
            let opacity = 1
            if (answerRevealed && !isCorrect) opacity = 0.3
            if (answered && !isMyChoice && !answerRevealed) opacity = 0.4

            return (
              <button
                key={i}
                id={`choice-${i}`}
                onClick={() => onAnswer(i)}
                disabled={answered || answerRevealed || timeLeft === 0}
                style={{
                  background: style.bg,
                  border: selectedBorder,
                  borderRadius: 'var(--radius-frame)',
                  padding: '24px 16px',
                  color: 'var(--text-inverse)',
                  fontWeight: 500,
                  fontSize: '1.02rem',
                  cursor: answered || answerRevealed || timeLeft === 0 ? 'default' : 'pointer',
                  opacity,
                  transition: 'all 0.2s ease-out',
                  textAlign: 'left',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  minHeight: 44,
                  boxShadow: isMyChoice ? `0 12px 28px ${style.badge}50` : 'var(--shadow)',
                  transform: isMyChoice ? 'scale(1.01)' : 'scale(1)',
                  position: 'relative',
                  overflow: 'hidden',
                }}
                onMouseEnter={(e) => {
                  if (!answered && !answerRevealed && timeLeft > 0) {
                    e.target.style.transform = 'scale(1.02)'
                    e.target.style.boxShadow = `0 16px 36px ${style.badge}50`
                  }
                }}
                onMouseLeave={(e) => {
                  e.target.style.transform = isMyChoice ? 'scale(1.01)' : 'scale(1)'
                  e.target.style.boxShadow = isMyChoice ? `0 12px 28px ${style.badge}50` : 'var(--shadow)'
                }}
              >
                <span style={{
                  fontWeight: 500,
                  fontSize: '1.4rem',
                  minWidth: 40,
                  textAlign: 'center',
                  background: 'color-mix(in srgb, var(--text-inverse) 25%, transparent)',
                  borderRadius: 'var(--radius-frame)',
                  padding: '8px 0',
                  lineHeight: 1,
                }}>
                  {style.label}
                </span>
                <span style={{ lineHeight: 1.4, flex: 1 }}>{choice.text}</span>
                {answerRevealed && isCorrect && (
                  <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>
                    <CheckCircle size={20} weight="fill" />
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
