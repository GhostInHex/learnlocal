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
      <section style={{ display: 'grid', gap: 'var(--space-3)' }}>
        {viewingMaterial && <MaterialViewer material={viewingMaterial} onClose={() => setViewingMaterial(null)} />}
        <div className="surface-card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: 'var(--space-4) var(--space-4)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <button
              onClick={() => setActiveQuiz(null)}
              style={{ background: 'none', border: '1px solid var(--border)', color: 'var(--text-2)', borderRadius: 'var(--radius-soft)', padding: 'var(--space-2) var(--space-3)', cursor: 'pointer', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}
            >
              <X size={14} /> Back
            </button>
            <span style={{ fontWeight: 500, minWidth: 0 }}>{activeQuiz.title}</span>
          </div>
          <QuizFlow quiz={activeQuiz} studentId={studentId} onDone={() => setActiveQuiz(null)} />
        </div>
      </section>
    )
  }

  return (
    <section style={{ display: 'grid', gap: 'var(--space-3)' }}>
      {viewingMaterial && <MaterialViewer material={viewingMaterial} onClose={() => setViewingMaterial(null)} />}
      <div className="surface-card" style={{ padding: 16 }}>
        <h1 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 20, lineHeight: 1.2, fontWeight: 500 }}>
          <Megaphone size={22} weight="duotone" />
          <span>News & Updates</span>
        </h1>
        <div style={{ marginTop: 8, color: 'var(--text-2)', fontSize: '0.84rem' }}>Fresh tasks and readings from your teacher, all in one calm place.</div>
      </div>

      {qLoading || mLoading ? (
        <div className="surface-card" style={{ padding: 16, color: 'var(--text-2)' }}>Loading your updates…</div>
      ) : notes.length === 0 ? (
        <div className="surface-card" style={{ padding: 24, textAlign: 'center', color: 'var(--text-2)' }}>
          <BellSimple size={30} weight="duotone" />
          <div style={{ marginTop: 8 }}>All quiet for now - new updates will show up here.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
          {notes.map((note) => {
            const Icon = note.icon
            return (
              <article key={note.id} className="surface-card" style={{ padding: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                  <span className="icon-only" style={{ width: 34, height: 34 }}>
                    <Icon size={18} weight="duotone" />
                  </span>
                  <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 500 }}>{note.title}</span>
                      <span style={{ color: 'var(--text-2)', fontSize: '0.78rem' }}>{note.kind}</span>
                      {isNew(note.timestamp) && (
                        <span style={{ background: 'var(--hue-5-wash)', color: 'var(--success)', fontSize: '0.72rem', padding: 'var(--space-0-5) var(--space-2)', borderRadius: 'var(--radius-full)' }}>
                          New
                        </span>
                      )}
                    </div>
                    <div style={{ color: 'var(--text-2)', fontSize: '0.8rem' }}>{note.meta}</div>
                  </div>
                  {note.kind === 'Assignment' ? (
                    <button
                      type="button"
                      onClick={() => setActiveQuiz(note.resource)}
                      className="pill-button primary"
                      style={{ minHeight: 38, fontWeight: 500, flexShrink: 0 }}
                    >
                      <Play size={15} weight="bold" />
                      <span>Start this task</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setViewingMaterial(note.resource)}
                      className="pill-button"
                      style={{ minHeight: 38, fontWeight: 500, flexShrink: 0 }}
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