import { useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, CircleCheck, Gauge, GraduationCap, TrendingUp } from 'lucide-react'
import { getStudentProgress } from '../api/client'
import { Card, CardContent } from '../components/ui/card'
import { Progress } from '../components/ui/progress'

function MasteryRow({ topic, value }) {
  const pct = Math.round(value * 100)
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="font-semibold">{topic}</div>
        <div className="text-[0.82rem] text-muted-foreground">{pct}%</div>
      </div>
      <Progress value={pct} className="h-2" />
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
    <section className="grid gap-3">
      <Card>
        <CardContent className="p-4">
          <h1 className="m-0 inline-flex items-center gap-2 text-[1.2rem]">
            <BarChart3 className="h-[22px] w-[22px]" />
            <span>My Progress</span>
          </h1>
          <div className="mt-2 text-[0.84rem] text-muted-foreground">See how far you have come. This is here to guide your next steps, gently.</div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-2.5">
        {[
          [Gauge, 'Overall', avg === null ? '—' : `${avg}%`],
          [GraduationCap, 'Subjects Explored', mastery.length],
          [CircleCheck, 'Quizzes Tried', quizzes.length],
          [TrendingUp, 'My Level', progress?.level || '—'],
        ].map(([Icon, label, value]) => (
          <Card key={label}>
            <CardContent className="p-3.5">
              <div className="inline-flex items-center gap-2">
                <span className="grid h-[34px] w-[34px] place-items-center rounded-[var(--radius-md)] border bg-muted text-muted-foreground">
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <div>
                  <div className="text-xs text-muted-foreground">{label}</div>
                  <div className="font-extrabold">{isLoading ? '…' : value}</div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="grid gap-2.5 p-4">
          <div className="font-bold">How each topic is growing</div>
          {isLoading ? (
            <div className="text-muted-foreground">Loading your progress…</div>
          ) : mastery.length === 0 ? (
            <div className="text-muted-foreground">No progress to show yet - try a quiz and watch this grow.</div>
          ) : (
            mastery.map((item, idx) => <MasteryRow key={`${item.topic}-${idx}`} topic={item.topic} value={item.mastery} />)
          )}
        </CardContent>
      </Card>
    </section>
  )
}
