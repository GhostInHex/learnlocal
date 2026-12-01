import { useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowSquareOut, BellSimple, ClipboardText, FileText, Megaphone, Play, X } from '@phosphor-icons/react'
import { listMaterials, listStudentQuizzes } from '../api/client'
import MaterialViewer from '../components/MaterialViewer'
import { QuizFlow } from './CoursePage'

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
        ...quizzes.map((item) => ({ id: `q-${item.id}`, icon: ClipboardText, kind: 'Assignment', title: item.title, meta: item.subject || 'General', timestamp: item.created_at, resource: item })),
        ...materials.map((item) => ({ id: `m-${item.id}`, icon: FileText, kind: 'Material', title: item.title, meta: item.subject || 'General', timestamp: item.created_at, resource: item })),
      ].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)),
    [quizzes, materials]
  )

  if (activeQuiz) {
    return (
      <section className="t5-stack">
        {viewingMaterial && <MaterialViewer material={viewingMaterial} onClose={() => setViewingMaterial(null)} />}
        <div className="surface-card t5-clip">
          <div className="t5-backbar">
            <button
              onClick={() => setActiveQuiz(null)}
              className="t5-backbtn"
            >
              <X size={14} /> Back
            </button>
            <span className="t5-backtitle">{activeQuiz.title}</span>
          </div>
          <QuizFlow quiz={activeQuiz} studentId={studentId} onDone={() => setActiveQuiz(null)} />
        </div>
      </section>
    )
  }

  return (
    <section className="t5-stack">
      {viewingMaterial && <MaterialViewer material={viewingMaterial} onClose={() => setViewingMaterial(null)} />}
      <div className="surface-card t5-head">
        <h1 className="t5-title">
          <Megaphone size={22} weight="duotone" />
          <span>News & Updates</span>
        </h1>
        <div className="t5-sub">Fresh tasks and readings from your teacher, all in one calm place.</div>
      </div>

      {qLoading || mLoading ? (
        <div className="surface-card t5-loading-line">Loading your updates…</div>
      ) : notes.length === 0 ? (
        <div className="surface-card t5-empty">
          <BellSimple size={30} weight="duotone" />
          <div className="t5-empty-icon">All quiet for now - new updates will show up here.</div>
        </div>
      ) : (
        <div className="t5-list">
          {notes.map((note) => {
            const Icon = note.icon
            return (
              <article key={note.id} className="surface-card t5-note">
                <div className="t5-note-row">
                  <span className="icon-only t5-icon-sm">
                    <Icon size={18} weight="duotone" />
                  </span>
                  <div className="t5-grow">
                    <div className="t5-note-row">
                      <span className="t5-name">{note.title}</span>
                      <span className="t5-kind">{note.kind}</span>
                      {isNew(note.timestamp) && (
                        <span className="t5-new">
                          New
                        </span>
                      )}
                    </div>
                    <div className="t5-meta">{note.meta}</div>
                  </div>
                  {note.kind === 'Assignment' ? (
                    <button
                      type="button"
                      onClick={() => setActiveQuiz(note.resource)}
                      className="pill-button primary t5-cta"
                    >
                      <Play size={15} weight="bold" />
                      <span>Start this task</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setViewingMaterial(note.resource)}
                      className="pill-button t5-cta"
                    >
                      <ArrowSquareOut size={15} weight="bold" />
                      <span>Open and read</span>
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}