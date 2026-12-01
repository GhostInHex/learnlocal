import { useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChartBar, CheckCircle, Gauge, GraduationCap, TrendUp } from '@phosphor-icons/react'
import { getStudentProgress } from '../api/client'

function MasteryRow({ topic, value }) {
  const pct = Math.round(value * 100)
  return (
    <div className="t5-mastery-row">
      <div className="t5-mastery-top">
        <div className="t5-name">{topic}</div>
        <div className="t5-mastery-pct">{pct}%</div>
      </div>
      <div className="t5-mastery-track">
        <div className="t5-mastery-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export default function GradesPage() {
  const { studentId } = useOutletContext()
  const { data: progress, isLoading } = useQuery({
    queryKey: ['student-progress', studentId],
    queryFn: () => getStudentProgress(studentId),
  })

  const mastery = progress?.mastery_by_topic || []
  const quizzes = progress?.recent_quizzes || []
  const avg = mastery.length ? Math.round((mastery.reduce((acc, m) => acc + m.mastery, 0) / mastery.length) * 100) : null

  return (
    <section className="t5-stack">
      <div className="surface-card t5-head">
        <h1 className="t5-title">
          <ChartBar size={22} weight="duotone" />
          <span>My Progress</span>
        </h1>
        <div className="t5-sub">See how far you have come. This is here to guide your next steps, gently.</div>
      </div>

      <div className="t5-grid-stats">
        {[
          [Gauge, 'Overall', avg === null ? '—' : `${avg}%`],
          [GraduationCap, 'Subjects Explored', mastery.length],
          [CheckCircle, 'Quizzes Tried', quizzes.length],
          [TrendUp, 'My Level', progress?.level || '—'],
        ].map(([Icon, label, value]) => (
          <div className="surface-card t5-stat" key={label}>
            <div className="t5-stat-row">
              <span className="icon-only t5-icon-sm">
                <Icon size={18} weight="duotone" />
              </span>
              <div>
                <div className="t5-stat-label">{label}</div>
                <div className="t5-stat-value">{isLoading ? '…' : value}</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="surface-card t5-panel-soft">
        <div className="t5-section-label">How each topic is growing</div>
        {isLoading ? (
          <div className="t5-muted-line">Loading your progress…</div>
        ) : mastery.length === 0 ? (
          <div className="t5-muted-line">No progress to show yet - try a quiz and watch this grow.</div>
        ) : (
          mastery.map((item, idx) => <MasteryRow key={`${item.topic}-${idx}`} topic={item.topic} value={item.mastery} />)
        )}
      </div>
    </section>
  )
}