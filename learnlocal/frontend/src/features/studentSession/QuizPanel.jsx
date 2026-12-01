import QuizCard from '../../components/QuizCard'

export default function QuizPanel({
  quizData,
  quizIndex,
  currentTopic,
  pendingAnswer,
  conversationLanguage,
  onQuizAnswer,
}) {
  const q = quizData.questions[quizIndex]
  const total = quizData.questions.length

  return (
    <section className="surface-card tutor-panel" style={{ padding: 22 }}>
      <div className="ss-quiz-head">
        <div>
          <div style={{ fontWeight: 500, fontSize: '1.08rem' }}>Show What You Know</div>
          {currentTopic && <div style={{ color: 'var(--text-2)', fontSize: '0.86rem' }}>{currentTopic}</div>}
        </div>
        <span style={{ color: 'var(--text-2)', fontSize: '0.86rem' }}>{quizIndex + 1} of {total}</span>
      </div>
      <div className="ss-progress-track">
        <div style={{ height: '100%', width: `${((quizIndex + 1) / total) * 100}%`, background: 'var(--accent)' }} />
      </div>
      <QuizCard
        question={q.question}
        options={q.options}
        onAnswer={onQuizAnswer}
        answered={pendingAnswer !== null}
        selectedAnswer={pendingAnswer?.answer}
        correctAnswer={pendingAnswer?.correctAnswer}
        language={conversationLanguage}
      />
    </section>
  )
}
