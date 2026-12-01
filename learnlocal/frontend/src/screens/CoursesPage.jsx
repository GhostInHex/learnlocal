import { Link, useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, BookOpen, Gauge } from '@phosphor-icons/react'
import { getStudentProgress, getSubjects } from '../api/client'

function SubjectCard({ studentId, subject, mastery }) {
  const percent = mastery !== undefined ? Math.round(mastery * 100) : null

  return (
    <Link to={`/student/${studentId}/course/${encodeURIComponent(subject)}`} className="surface-card t5-subject-card">
      <span className="icon-only">
        <BookOpen size={20} weight="duotone" />
      </span>
      <div className="t5-name">{subject}</div>
      <div className="t5-subject-sub">Explore lessons and try practice at your own pace.</div>
      <div className="t5-subject-foot">
        <div className="t5-subject-meta">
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
    <section className="t5-stack">
      <div className="surface-card t5-head">
        <h1 className="t5-title">
          <BookOpen size={22} weight="duotone" />
          <span>My Learning</span>
        </h1>
        <p className="t5-sub">Pick any subject below and begin wherever feels good for you.</p>
      </div>

      {isLoading ? (
        <div className="surface-card t5-loading-roomy">Getting your subjects ready…</div>
      ) : subjects.length === 0 ? (
        <div className="surface-card t5-empty">
          <BookOpen size={34} weight="duotone" />
          <div className="t5-empty-icon">Nothing here yet - new subjects will appear here soon.</div>
        </div>
      ) : (
        <div className="t5-grid-subjects">
          {subjects.map((subject) => {
            const mastery = masteryList.find((item) => item.topic?.toLowerCase().includes(subject.toLowerCase()))?.mastery
            return <SubjectCard key={subject} studentId={studentId} subject={subject} mastery={mastery} />
          })}
        </div>
      )}
    </section>
  )
}