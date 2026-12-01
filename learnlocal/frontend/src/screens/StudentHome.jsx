import { Link, useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  BarChart3,
  MessagesSquare,
  ListChecks,
  Sparkles,
} from 'lucide-react'
import { getStudentProgress, getSubjects, listStudentQuizzes } from '../api/client'
import { ProductTour, useProductTour } from '../components/ProductTour'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'

const STUDENT_TOUR_STEPS = [
  {
    target: null,
    title: 'Welcome to your learning space',
    content: 'This is your home for learning. This short tour shows you where everything lives. Press Esc at any time to leave the tour.',
    placement: 'center',
  },
  {
    target: '[data-tour="student-learn"]',
    title: 'Learn',
    content: 'These pages are for your learning: your home, your courses, your work, your progress, your week and class news.',
    placement: 'right',
  },
  {
    target: '[data-tour="student-tools"]',
    title: 'Tools to help you',
    content: 'Study Help, Translate to Learn and Listen Live are here when you would like extra support, along with live quizzes with your class.',
    placement: 'right',
  },
  {
    target: '[data-tour="student-progress"]',
    title: 'See how you are growing',
    content: 'This band shows your subjects, your tasks, your understanding and your level. It grows a little more each time you learn.',
    placement: 'bottom',
  },
  {
    target: null,
    title: 'You are ready',
    content: 'Tap any card to begin. You can watch this tour again any time with the Replay tour button on this page.',
    placement: 'center',
  },
]

function SummaryCell({ label, value }) {
  return (
    <div className="bg-card px-[18px] py-4">
      <div className="text-[0.7rem] font-bold uppercase tracking-[0.08em] text-muted-foreground">
        {label}
      </div>
      <div className="font-display mt-1 text-[1.55rem] font-bold leading-[1.15]">
        {value}
      </div>
    </div>
  )
}

function ExploreRow({ to, Icon, label, hint }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3.5 border-b px-0.5 py-3.5 no-underline last:border-b-0"
    >
      <span className="grid h-11 w-11 place-items-center rounded-[14px] border-transparent bg-accent text-accent-foreground">
        <Icon className="h-5 w-5" />
      </span>
      <span className="grid flex-1 gap-0.5">
        <span className="text-[0.98rem] font-bold">{label}</span>
        <span className="text-[0.83rem] text-muted-foreground">{hint}</span>
      </span>
      <ArrowRight className="h-4 w-4 text-muted-foreground" />
    </Link>
  )
}

export default function StudentHome() {
  const { student, studentId } = useOutletContext()
  const tour = useProductTour(STUDENT_TOUR_STEPS, {
    storageKey: 'learnlocal_tour_seen_student',
    autoStart: true,
    autoStartDelay: 900,
  })
  const { data: subjects = [] } = useQuery({ queryKey: ['subjects'], queryFn: getSubjects })
  const { data: progress } = useQuery({ queryKey: ['student-progress', studentId], queryFn: () => getStudentProgress(studentId) })
  const { data: quizzes = [] } = useQuery({
    queryKey: ['student-quizzes', studentId],
    queryFn: () => listStudentQuizzes(studentId),
    enabled: !!studentId,
  })

  const masteryAvg = progress?.mastery_by_topic?.length
    ? Math.round((progress.mastery_by_topic.reduce((acc, item) => acc + item.mastery, 0) / progress.mastery_by_topic.length) * 100)
    : null

  return (
    <section className="grid gap-[30px]">
      <header className="grid gap-3.5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.09em] text-primary">
              <Sparkles className="h-3.5 w-3.5" />
              Your learning space
            </div>
            <h1 className="mb-1.5 mt-2 text-[2rem] leading-[1.1]">
              {student?.name || 'Learner'}
            </h1>
            <div className="max-w-[460px] text-[0.92rem] text-muted-foreground">
              Tap a card below to visit each part of your learning.
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button type="button" variant="outline" onClick={tour.start} className="gap-2 rounded-full font-bold">
              <Sparkles className="h-[18px] w-[18px]" />
              <span>Replay tour</span>
            </Button>
            <Button asChild className="gap-2 rounded-full font-bold">
              <Link to={`/student/${studentId}/practice`}>
                <ListChecks className="h-[18px] w-[18px]" />
                <span>Today&apos;s Practice</span>
              </Link>
            </Button>
            <Button asChild variant="outline" className="gap-2 rounded-full font-bold">
              <Link to={`/session/${studentId}`}>
                <MessagesSquare className="h-[18px] w-[18px]" />
                <span>Ask the AI Tutor</span>
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <Card data-tour="student-progress" className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-px overflow-hidden border bg-border p-0">
        <SummaryCell label="My subjects" value={subjects.length} />
        <SummaryCell label="Tasks to do" value={quizzes.length} />
        <SummaryCell label="Understanding" value={masteryAvg === null ? '—' : `${masteryAvg}%`} />
        <SummaryCell label="My level" value={progress?.level || '—'} />
      </Card>

      <div>
        <div className="mb-1 text-xs font-bold uppercase tracking-[0.09em] text-muted-foreground">
          Explore
        </div>
        <Card className="px-4 py-1">
          <ExploreRow to={`/student/${studentId}/courses`} Icon={BookOpen} label="Courses" hint="Learn one topic at a time" />
          <ExploreRow to={`/student/${studentId}/assignments`} Icon={ListChecks} label="Assignments" hint="Short tasks to help you practise" />
          <ExploreRow to={`/student/${studentId}/grades`} Icon={BarChart3} label="My progress" hint="See how far you have come" />
          <ExploreRow to={`/student/${studentId}/calendar`} Icon={CalendarDays} label="Calendar" hint="See what is coming up" />
        </Card>
      </div>

      <div data-tour="student-courses">
        <div className="mb-1 text-xs font-bold uppercase tracking-[0.09em] text-muted-foreground">
          Topics you are learning now
        </div>
        {subjects.length === 0 ? (
          <div className="pt-2 text-[0.88rem] text-muted-foreground">
            Nothing here yet. Your teacher will add topics for you soon.
          </div>
        ) : (
          <Card className="px-4 py-1">
            {subjects.slice(0, 5).map((subject) => (
              <Link
                key={subject}
                to={`/student/${studentId}/course/${encodeURIComponent(subject)}`}
                className="flex items-center justify-between gap-2.5 border-b px-0.5 py-3 font-semibold no-underline last:border-b-0"
              >
                <span className="inline-flex items-center gap-2.5">
                  <BookOpen className="h-4 w-4 text-primary" />
                  <span>{subject}</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              </Link>
            ))}
          </Card>
        )}
      </div>
      <ProductTour {...tour.props} />
    </section>
  )
}
