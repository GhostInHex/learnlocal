import { Link, useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, BookOpen, Gauge } from '@phosphor-icons/react'
import { getStudentProgress, getSubjects } from '../api/client'

function SubjectCard({ studentId, subject, mastery }) {
  const percent = mastery !== undefined ? Math.round(mastery * 100) : null

  return (
    <Link to={`/student/${studentId}/course/${encodeURIComponent(subject)}`} className="surface-card" style={{ textDecoration: 'none', padding: 14, display: 'grid', gap: 'var(--space-2)' }}>
      <span className="icon-only">
        <BookOpen size={20} weight="duotone" />
      </span>
      <div style={{ fontWeight: 500 }}>{subject}</div>
      <div style={{ color: 'var(--text-2)', fontSize: '0.82rem' }}>Explore lessons and try practice at your own pace.</div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)', color: 'var(--text-2)', fontSize: '0.82rem' }}>
          <Gauge size={14} weight="duotone" />
          <span>{percent === null ? 'Ready when you are' : `${percent}% explored`}</span>
        </div>
        <ArrowRight size={14} weight="bold" color="var(--accent)" />
      </div>
    </Link>
  )
}

export default function CoursesPage() {
  const { studentId } = useOutletContext()

  const { data: subjects = [], isLoading } = useQuery({ queryKey: ['subjects'], queryFn: getSubjects })
  const { data: progress } = useQuery({ queryKey: ['student-progress', studentId], queryFn: () => getStudentProgress(studentId) })

  const masteryList = progress?.mastery_by_topic || []

  return (
    <section style={{ display: 'grid', gap: 'var(--space-3)' }}>
      <div className="surface-card" style={{ padding: 16 }}>
        <h1 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 20, lineHeight: 1.2, fontWeight: 500 }}>
          <BookOpen size={22} weight="duotone" />
          <span>My Learning</span>
        </h1>
        <p style={{ margin: 'var(--space-2) 0 0', color: 'var(--text-2)', fontSize: '0.84rem' }}>Pick any subject below and begin wherever feels good for you.</p>
      </div>

      {isLoading ? (
        <div className="surface-card" style={{ padding: 18, color: 'var(--text-2)' }}>Getting your subjects ready…</div>
      ) : subjects.length === 0 ? (
        <div className="surface-card" style={{ padding: 22, textAlign: 'center', color: 'var(--text-2)' }}>
          <BookOpen size={34} weight="duotone" />
          <div style={{ marginTop: 8 }}>Nothing here yet - new subjects will appear here soon.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 'var(--space-2)' }}>
          {subjects.map((subject) => {
            const mastery = masteryList.find((item) => item.topic?.toLowerCase().includes(subject.toLowerCase()))?.mastery
            return <SubjectCard key={subject} studentId={studentId} subject={subject} mastery={mastery} />
          })}
        </div>
      )}
    </section>
  )
}