import { Link, useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, BookOpen, Gauge } from 'lucide-react'
import { getStudentProgress, getSubjects } from '../api/client'
import { Card, CardContent } from '../components/ui/card'

function SubjectCard({ studentId, subject, mastery }) {
  const percent = mastery !== undefined ? Math.round(mastery * 100) : null

  return (
    <Link to={`/student/${studentId}/course/${encodeURIComponent(subject)}`} className="no-underline">
      <Card className="grid gap-2.5 p-3.5 transition-colors hover:border-primary">
        <span className="grid h-[52px] w-[52px] place-items-center rounded-[var(--radius-md)] border bg-accent text-accent-foreground">
          <BookOpen className="h-5 w-5" />
        </span>
        <div className="font-bold">{subject}</div>
        <div className="text-[0.82rem] text-muted-foreground">Explore lessons and try practice at your own pace.</div>
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[0.82rem] text-muted-foreground">
            <Gauge className="h-3.5 w-3.5" />
            <span>{percent === null ? 'Ready when you are' : `${percent}% explored`}</span>
          </div>
          <ArrowRight className="h-3.5 w-3.5 text-primary" />
        </div>
      </Card>
    </Link>
  )
}

export default function CoursesPage() {
  const { studentId } = useOutletContext()

  const { data: subjects = [], isLoading } = useQuery({ queryKey: ['subjects'], queryFn: getSubjects })
  const { data: progress } = useQuery({ queryKey: ['student-progress', studentId], queryFn: () => getStudentProgress(studentId) })

  const masteryList = progress?.mastery_by_topic || []

  return (
    <section className="grid gap-3">
      <Card>
        <CardContent className="p-4">
          <h1 className="m-0 inline-flex items-center gap-2 text-[1.2rem]">
            <BookOpen className="h-[22px] w-[22px]" />
            <span>My Learning</span>
          </h1>
          <p className="mb-0 mt-2 text-[0.84rem] text-muted-foreground">Pick any subject below and begin wherever feels good for you.</p>
        </CardContent>
      </Card>

      {isLoading ? (
        <Card><CardContent className="p-[18px] text-muted-foreground">Getting your subjects ready…</CardContent></Card>
      ) : subjects.length === 0 ? (
        <Card><CardContent className="p-[22px] text-center text-muted-foreground">
          <BookOpen className="mx-auto h-[34px] w-[34px]" />
          <div className="mt-2">Nothing here yet - new subjects will appear here soon.</div>
        </CardContent></Card>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-2.5">
          {subjects.map((subject) => {
            const mastery = masteryList.find((item) => item.topic?.toLowerCase().includes(subject.toLowerCase()))?.mastery
            return <SubjectCard key={subject} studentId={studentId} subject={subject} mastery={mastery} />
          })}
        </div>
      )}
    </section>
  )
}
