import TtsButton from './TtsButton'

export default function QuizCard({
  question,
  options,
  onAnswer,
  answered,
  selectedAnswer,
  correctAnswer,
  language = 'en',
}) {
  function optionStyle(opt) {
    const base = {
      display: 'block',
      width: '100%',
      minHeight: '52px',
      padding: 'var(--space-3) var(--space-4)',
      marginBottom: 'var(--space-2)',
      border: '1px solid var(--border-strong)',
      borderRadius: 'var(--radius-soft)',
      background: 'var(--surface-card)',
      color: 'var(--text-1)',
      fontSize: '1rem',
      textAlign: 'left',
      cursor: answered ? 'default' : 'pointer',
      transition: 'background 0.2s, border-color 0.2s',
    }
    if (!answered) return base
    if (opt === correctAnswer) {
      return { ...base, background: 'var(--hue-5-wash)', borderColor: 'var(--hue-5-line)', color: 'var(--hue-5-label)' }
    }
    if (opt === selectedAnswer && opt !== correctAnswer) {
      return { ...base, background: 'var(--hue-3-wash)', borderColor: 'var(--button-primary)', color: 'var(--text-1)' }
    }
    return { ...base, opacity: 0.5 }
  }

  return (
    <div style={{ padding: '0 var(--space-1)' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-2)', marginBottom: 'var(--space-5)' }}>
        <p style={{
          fontSize: '1.1rem',
          fontWeight: 500,
          color: 'var(--text-1)',
          lineHeight: 1.5,
          flex: 1,
          margin: 0,
        }}>
          {question}
        </p>
        <TtsButton text={question} language={language} panelId="quiz-question" small />
      </div>
      {options.map(opt => (
        <button
          key={opt}
          style={optionStyle(opt)}
          disabled={answered}
          onClick={() => !answered && onAnswer(opt)}
        >
          {opt}
        </button>
      ))}
    </div>
  )
}