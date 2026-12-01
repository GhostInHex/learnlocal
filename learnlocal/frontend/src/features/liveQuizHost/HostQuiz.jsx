import { ArrowLeft, ArrowRight, CheckCircle, ClipboardText, Eye, HourglassHigh, Trophy } from '@phosphor-icons/react'
import AnswerBar from './AnswerBar'

const CHOICE_COLORS = ['var(--hue-1-mark)', 'var(--hue-2-mark)', 'var(--hue-5-mark)', 'var(--fail-mark)']
const CHOICE_LABELS = ['A', 'B', 'C', 'D']

export default function HostQuiz({
  gameInfo,
  totalQ,
  currentQIndex,
  participantCount,
  answerCount,
  answerDist,
  isRevealed,
  actionLoading,
  onBack,
  onReveal,
  onNext,
}) {
  const currentQ = gameInfo?.current_question
  const choices = currentQ?.choices || []

  return (
    <div className="lqp-page lqh-quiz">
      {/* Top bar */}
      <div className="lqh-topbar">
        <button
          onClick={onBack}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            background: 'transparent', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-frame)', padding: '8px 16px',
            color: 'var(--text)', cursor: 'pointer',
            fontSize: '0.9rem', fontWeight: 500,
            transition: 'all 0.2s',
          }}
          onMouseEnter={(e) => {
            e.target.style.background = 'var(--accent-soft)'
            e.target.style.borderColor = 'var(--accent)'
            e.target.style.color = 'var(--accent)'
          }}
          onMouseLeave={(e) => {
            e.target.style.background = 'transparent'
            e.target.style.borderColor = 'var(--border)'
            e.target.style.color = 'var(--text)'
          }}
        >
          <ArrowLeft size={16} weight="bold" />
          My Dashboard
        </button>

        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 500, fontSize: '1.05rem', color: 'var(--text)' }}>
            {gameInfo?.quiz_title || 'Class Quiz'}
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 500 }}>
            Question {currentQIndex + 1} of {totalQ} • {participantCount} playing
          </div>
        </div>

        <div style={{
          background: 'var(--accent-soft)',
          color: 'var(--accent)',
          borderRadius: 'var(--radius-frame)',
          padding: '12px 16px',
          fontSize: '0.9rem',
          fontWeight: 500,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          border: '1px solid var(--accent)',
        }}>
          <ClipboardText size={18} weight="bold" />
          <span>{answerCount} of {participantCount} have answered</span>
        </div>
      </div>

      <div className="lqh-quiz-body">
        {/* Question card */}
        <div className="lqh-question-card">
          <div className="lqp-q-count">
            Question {currentQIndex + 1} of {totalQ}
          </div>
          <h2 className="lqh-question-text">
            {currentQ?.body || 'Bringing up the question…'}
          </h2>
        </div>

        {/* Answer stats or waiting message */}
        {isRevealed ? (
          <div className="lqh-question-card">
            <div className="lqh-answers-label">
              How the Class Answered
            </div>
            <div className="lqh-stats-row">
              {choices.map((choice, i) => (
                <AnswerBar
                  key={i}
                  choice={choice}
                  count={answerDist[i] || 0}
                  total={Math.max(answerCount, 1)}
                  isCorrect={choice.is_correct}
                  label={CHOICE_LABELS[i]}
                  color={CHOICE_COLORS[i]}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="lqh-question-card">
            <div style={{ marginBottom: 16 }}><HourglassHigh size={52} weight="fill" color="var(--accent)" /></div>
            <div style={{ color: 'var(--text-muted)', fontSize: '1.05rem', fontWeight: 500, marginBottom: 20 }}>
              Waiting for your class to choose… take your time, everyone.
            </div>
            <div style={{
              marginTop: 20,
              height: 8,
              background: 'var(--border)',
              borderRadius: 'var(--radius-soft)',
              overflow: 'hidden',
            }}>
              <div style={{
                height: '100%',
                background: 'var(--accent)',
                width: participantCount > 0 ? `${(answerCount / participantCount) * 100}%` : '0%',
                transition: 'width 0.5s ease',
                borderRadius: 'var(--radius-soft)',
              }} />
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: 12, fontWeight: 500 }}>
              {answerCount} of {participantCount} answers in
            </div>
          </div>
        )}

        {/* Choice labels */}
        <div className="lqh-choice-grid">
          {choices.map((choice, i) => (
            <div
              key={i}
              style={{
                background: `${CHOICE_COLORS[i]}20`,
                border: `2px solid ${CHOICE_COLORS[i]}55`,
                borderRadius: 'var(--radius-frame)',
                padding: '16px 24px',
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                opacity: isRevealed && !choice.is_correct ? 0.4 : 1,
                transition: 'all 0.3s',
                cursor: 'default',
              }}
            >
              <span style={{
                background: CHOICE_COLORS[i],
                borderRadius: 'var(--radius-frame)',
                width: 32,
                height: 32,
                display: 'grid',
                placeItems: 'center',
                fontWeight: 500,
                fontSize: '0.95rem',
                color: 'var(--text-inverse)',
                flexShrink: 0,
              }}>
                {CHOICE_LABELS[i]}
              </span>
              <span style={{ fontWeight: 500, fontSize: '0.95rem', color: 'var(--text)' }}>{choice.text}</span>
              {isRevealed && choice.is_correct && (
                <span style={{ marginLeft: 'auto', color: CHOICE_COLORS[i], fontWeight: 500 }}><CheckCircle size={20} weight="fill" /></span>
              )}
            </div>
          ))}
        </div>

        {/* Control buttons */}
        <div className="lqh-controls">
          {!isRevealed && (
            <button
              id="reveal-btn"
              onClick={onReveal}
              disabled={actionLoading}
              className="lqh-cta"
              style={{
                boxShadow: `0 8px 20px var(--accent)40`,
                transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                opacity: actionLoading ? 0.7 : 1,
                transform: actionLoading ? 'scale(0.98)' : 'scale(1)',
              }}
              onMouseEnter={(e) => !actionLoading && (e.target.style.transform = 'scale(1.04)')}
              onMouseLeave={(e) => !actionLoading && (e.target.style.transform = 'scale(1)')}
            >
              <Eye size={20} weight="bold" />
              <span>Show the Answer</span>
            </button>
          )}
          {isRevealed && (
            <button
              id="next-question-btn"
              onClick={onNext}
              disabled={actionLoading}
              className="lqh-cta"
              style={{
                boxShadow: `0 8px 20px var(--accent)40`,
                transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                opacity: actionLoading ? 0.7 : 1,
                transform: actionLoading ? 'scale(0.98)' : 'scale(1)',
              }}
              onMouseEnter={(e) => !actionLoading && (e.target.style.transform = 'scale(1.04)')}
              onMouseLeave={(e) => !actionLoading && (e.target.style.transform = 'scale(1)')}
            >
              {currentQIndex + 1 >= totalQ ? <><Trophy size={20} weight="bold" /><span>Celebrate Results</span></> : <><ArrowRight size={20} weight="bold" /><span>On to the Next Question</span></>}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
