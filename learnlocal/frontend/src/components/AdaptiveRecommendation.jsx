import { Link } from 'react-router-dom'
import { ArrowRight, Lightbulb, TrendUp } from '@phosphor-icons/react'

export default function AdaptiveRecommendation({ studentId, progress }) {
  const topics = progress?.mastery_by_topic || []
  const sorted = [...topics].filter((item) => Number.isFinite(Number(item.mastery))).sort((a, b) => Number(a.mastery) - Number(b.mastery))
  const focus = sorted[0]
  const strength = sorted[sorted.length - 1]
  return (
    <section className="surface-card" style={{ padding: 18, display: 'grid', gap: 12 }} aria-labelledby="next-step-heading">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Lightbulb size={22} weight="duotone" color="var(--accent)" /><h2 id="next-step-heading" style={{ margin: 0, fontSize: '1.05rem' }}>Your next learning step</h2></div>
      {focus ? <><p style={{ margin: 0, color: 'var(--text-muted)', lineHeight: 1.55 }}>Your progress shows <strong style={{ color: 'var(--text)' }}>{focus.topic}</strong> is ready for more practice ({Math.round(Number(focus.mastery) * 100)}% mastery). Try a short set and use hints when you need them.</p><Link to={`/student/${studentId}/practice`} className="pill-button primary" style={{ width: 'fit-content', fontWeight: 700 }}>Practise {focus.topic} <ArrowRight size={16} /></Link>{strength && strength.topic !== focus.topic && <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: '.82rem' }}><TrendUp size={16} color="var(--success)" />A strength to build on: {strength.topic} ({Math.round(Number(strength.mastery) * 100)}%).</div>}</> : <p style={{ margin: 0, color: 'var(--text-muted)' }}>Complete a practice or quiz and we’ll use your results to suggest what to learn next.</p>}
    </section>
  )
}
