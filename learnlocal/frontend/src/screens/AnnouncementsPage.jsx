import { useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, BellRing, ClipboardList, FileText, Megaphone, Play, X } from 'lucide-react'
import { listMaterials, listStudentQuizzes } from '../api/client'
import MaterialViewer from '../components/MaterialViewer'
import { QuizFlow } from './CoursePage'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'

function isNew(iso) {
  return iso && Date.now() - new Date(iso).getTime() < 1000 * 60 * 60 * 24 * 2
}

export default function AnnouncementsPage() {
  const { studentId } = useOutletContext()
  const [activeQuiz, setActiveQuiz] = useState(null)
  const [viewingMaterial, setViewingMaterial] = useState(null)
  const { data: quizzes = [], isLoading: qLoading } = useQuery({
    queryKey: ['student-quizzes', studentId],
    queryFn: () => listStudentQuizzes(studentId),
    enabled: !!studentId,
  })
  const { data: materials = [], isLoading: mLoading } = useQuery({ queryKey: ['materials'], queryFn: listMaterials })

  const notes = useMemo(
    () =>
      [
        ...quizzes.map((item) => ({ id: `q-${item.id}`, icon: ClipboardList, kind: 'Assignment', title: item.title, meta: item.subject || 'General', timestamp: item.created_at, resource: item })),
        ...materials.map((item) => ({ id: `m-${item.id}`, icon: FileText, kind: 'Material', title: item.title, meta: item.subject || 'General', timestamp: item.created_at, resource: item })),
      ].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)),
    [quizzes, materials]
  )

  if (activeQuiz) {
    return (
      <section className="grid gap-3">
        {viewingMaterial && <MaterialViewer material={viewingMaterial} onClose={() => setViewingMaterial(null)} />}
        <Card className="overflow-hidden p-0">
          <div className="flex flex-wrap items-center gap-3 border-b px-3.5 py-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActiveQuiz(null)}
              className="gap-1.5 text-[0.85rem] text-muted-foreground"
            >
              <X className="h-3.5 w-3.5" /> Back
            </Button>
            <span className="min-w-0 font-bold">{activeQuiz.title}</span>
          </div>
          <QuizFlow quiz={activeQuiz} studentId={studentId} onDone={() => setActiveQuiz(null)} />
        </Card>
      </section>
    )
  }

  return (
    <section className="grid gap-3">
      {viewingMaterial && <MaterialViewer material={viewingMaterial} onClose={() => setViewingMaterial(null)} />}
      <Card>
        <CardContent className="p-4">
          <h1 className="m-0 inline-flex items-center gap-2 text-[1.2rem]">
            <Megaphone className="h-[22px] w-[22px]" />
            <span>News & Updates</span>
          </h1>
          <div className="mt-2 text-[0.84rem] text-muted-foreground">Fresh tasks and readings from your teacher, all in one calm place.</div>
        </CardContent>
      </Card>

      {qLoading || mLoading ? (
        <Card><CardContent className="p-4 text-muted-foreground">Loading your updates…</CardContent></Card>
      ) : notes.length === 0 ? (
        <Card><CardContent className="p-6 text-center text-muted-foreground">
          <BellRing className="mx-auto h-[30px] w-[30px]" />
          <div className="mt-2">All quiet for now - new updates will show up here.</div>
        </CardContent></Card>
      ) : (
        <div className="grid gap-2">
          {notes.map((note) => {
            const Icon = note.icon
            return (
              <Card key={note.id}>
                <CardContent className="p-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="grid h-[34px] w-[34px] place-items-center rounded-[var(--radius-md)] border bg-muted text-muted-foreground">
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                    <div className="min-w-0 flex-[1_1_180px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{note.title}</span>
                        <span className="text-xs text-muted-foreground">{note.kind}</span>
                        {isNew(note.timestamp) && (
                          <Badge variant="success" className="rounded-full px-2 py-0.5 text-xs">
                            New
                          </Badge>
                        )}
                      </div>
                      <div className="text-[0.8rem] text-muted-foreground">{note.meta}</div>
                    </div>
                    {note.kind === 'Assignment' ? (
                      <Button
                        type="button"
                        onClick={() => setActiveQuiz(note.resource)}
                        className="min-h-[38px] shrink-0 gap-1.5 rounded-full font-bold"
                      >
                        <Play className="h-[15px] w-[15px]" />
                        <span>Start this task</span>
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setViewingMaterial(note.resource)}
                        className="min-h-[38px] shrink-0 gap-1.5 rounded-full font-bold"
                      >
                        <ArrowUpRight className="h-[15px] w-[15px]" />
                        <span>Open and read</span>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </section>
  )
}
