import { encouragement } from './helpers'

export default function ResultPanel({
  quizResult,
  quizData,
  currentTopic,
  onKeepLearning,
}) {
  const correct = Math.round(quizResult.score * (quizData?.questions?.length || 1))
  const total = quizData?.questions?.length || 1
  const levelChanged = quizResult.new_level !== (quizResult.previous_level || quizResult.new_level)

  return (
    <section className="surface-card tutor-panel" style={{ padding: 24, alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      <div style={{ fontSize: '3rem', fontWeight: 500, color: 'var(--accent)', marginBottom: 8 }}>
        {correct} / {total}
      </div>
      <p style={{ color: 'var(--text-2)', marginBottom: 24 }}>all done - nice work finishing</p>
      {levelChanged && (
        <div style={{ background: 'var(--surface-selected)', color: 'var(--text-1)', border: '1px solid var(--border)', borderRadius: 'var(--radius-frame)', padding: 'var(--space-3) var(--space-5)', marginBottom: 20, fontWeight: 500 }}>
          You have grown to {quizResult.new_level.charAt(0).toUpperCase() + quizResult.new_level.slice(1)} - well done!
        </div>
      )}
      <div style={{ width: '100%', maxWidth: 420, marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-2)', fontSize: '0.86rem', marginBottom: 6 }}>
          <span>Understanding: {currentTopic || 'this topic'}</span>
          <span>{Math.round(quizResult.mastery * 100)}%</span>
        </div>
        <div style={{ height: 10, background: 'var(--surface-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${quizResult.mastery * 100}%`, background: 'var(--accent)' }} />
        </div>
      </div>
      <p style={{ fontSize: '1.05rem', marginBottom: 28 }}>{encouragement(quizResult.score)}</p>
      <button type="button" onClick={onKeepLearning} className="pill-button primary" style={{ minWidth: 180, justifyContent: 'center' }}>
        Keep Going
      </button>
    </section>
  )
}
