import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useOutletContext } from 'react-router-dom'
import { ArrowSquareOut, BellSimple, CalendarDots, ClipboardText, Clock, FileText, Play, Sparkle, X } from '@phosphor-icons/react'
import { getStudentSchedule, listMaterials, listStudentQuizzes } from '../api/client'
import Spinner from '../components/Spinner'
import MaterialViewer from '../components/MaterialViewer'
import { QuizFlow } from './CoursePage'

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December']

function getCalendarDays(year, month) {
  const firstDay = new Date(year, month, 1)
  const lastDate = new Date(year, month + 1, 0).getDate()
  const days = []
  for (let i = 0; i < firstDay.getDay(); i++) days.push(null)
  for (let d = 1; d <= lastDate; d++) days.push(new Date(year, month, d))
  return days
}

function eventsForDay(events, date) {
  if (!date) return []
  const ds = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
  return events.filter(e => (e.start_datetime||'').startsWith(ds))
}

function fmtDate(iso) {
  if (!iso) return '—'
  try { return new Date(iso).toLocaleDateString([], { weekday:'long', year:'numeric', month:'long', day:'numeric' }) } catch { return iso }
}

function fmtTime(iso) {
  if (!iso) return ''
  try { return new Date(iso).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' }) } catch { return '' }
}

function EventDetailModal({ event, onClose }) {
  if (!event) return null
  return (
    <div className="modal-backdrop" style={{ position:'fixed', inset:0, background:'var(--surface-overlay)', zIndex:200, display:'flex', alignItems:'center', justifyContent:'center', padding:16 }}
      onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-panel" style={{ background:'var(--bg)', borderRadius: 'var(--radius-frame)', padding:28, maxWidth:420, width:'100%', boxShadow:'0 8px 32px var(--elev-overlay)', border:'1px solid var(--border)' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:16 }}>
          <div style={{ display:'inline-flex', alignItems:'center', gap: 'var(--space-2)' }}>
            <span className="icon-only" style={{ width:40, height:40, background:'var(--accent-wash)', color:'var(--accent)' }}>              <CalendarDots size={20} weight="duotone" />
            </span>
            <span className="t5-modal-name">{event.title}</span>
          </div>
          <button onClick={onClose} className="t5-modal-close">
            <X size={20} />
          </button>
        </div>

        {event.subject && (
          <div className="t5-chip">
            {event.subject}
          </div>
        )}

        <div className="t5-modal-lines">
          <div className="t5-modal-line">
            <CalendarDots size={16} color="var(--text-2)" />
            <span>{fmtDate(event.start_datetime)}</span>
          </div>
          <div className="t5-modal-line">
            <Clock size={16} color="var(--text-2)" />
            <span>{fmtTime(event.start_datetime)}{event.end_datetime ? ` — ${fmtTime(event.end_datetime)}` : ''}</span>
          </div>
          {event.description && (
            <div className="t5-modal-desc">
              {event.description}
            </div>
          )}
        </div>

        <button onClick={onClose} className="t5-modal-btn">
          Sounds Good
        </button>
      </div>
    </div>
  )
}

function isNew(iso) {
  return iso && Date.now() - new Date(iso).getTime() < 1000 * 60 * 60 * 24 * 2
}

export default function CalendarPage() {
  const { studentId } = useOutletContext()
  const [current, setCurrent] = useState(() => { const d=new Date(); return { year:d.getFullYear(), month:d.getMonth() } })
  const [selected, setSelected] = useState(null)
  const [activeQuiz, setActiveQuiz] = useState(null)
  const [viewingMaterial, setViewingMaterial] = useState(null)

  const { data: events=[], isLoading } = useQuery({ queryKey:['student-schedule'], queryFn:getStudentSchedule, refetchInterval:60000 })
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

  const calDays = useMemo(() => getCalendarDays(current.year, current.month), [current])
  const today = new Date()

  const upcoming = useMemo(() => {
    const now = new Date()
    const cutoff = new Date(now.getTime() + 7*86400000)
    return events
      .filter(e => { const d=new Date(e.start_datetime); return d>=now && d<=cutoff })
      .sort((a,b) => new Date(a.start_datetime)-new Date(b.start_datetime))
  }, [events])

  function prev() {
    setCurrent(c => c.month===0 ? {year:c.year-1,month:11} : {year:c.year,month:c.month-1})
  }
  function next() {
    setCurrent(c => c.month===11 ? {year:c.year+1,month:0} : {year:c.year,month:c.month+1})
  }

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
              <X size={14} /> Back to My Week
            </button>
            <span className="t5-backtitle">{activeQuiz.title}</span>
          </div>
          <QuizFlow quiz={activeQuiz} studentId={studentId} onDone={() => setActiveQuiz(null)} />
        </div>
      </section>
    )
  }

  return (
    <section className="t5-stack t5-stack-contained">
      {selected && <EventDetailModal event={selected} onClose={() => setSelected(null)} />}
      {viewingMaterial && <MaterialViewer material={viewingMaterial} onClose={() => setViewingMaterial(null)} />}

      <div className="surface-card t5-head">
        <h1 className="t5-title">
          <CalendarDots size={22} weight="duotone" />
          <span>My Timetable</span>
        </h1>
        <div className="t5-cal-sub">
          Here is what your teacher has planned. Tap any class to see more.
        </div>
        <div className="tid-banner t5-banner-gap">          One step at a time - just look at what is coming up next.
        </div>
      </div>

      {isLoading ? (
        <div className="surface-card t5-loading-center"><Spinner /></div>
      ) : (
        <div className="surface-card t5-head">          {/* Month nav */}
          <div className="t5-cal-nav">
            <button onClick={prev} className="pill-button t5-cal-nav-btn">←</button>
            <span className="t5-cal-month">{MONTH_NAMES[current.month]} {current.year}</span>
            <button onClick={next} className="pill-button t5-cal-nav-btn">→</button>
          </div>

          {/* Day headers */}
          <div className="t5-cal-dow">
            {DAY_NAMES.map(d => (
              <div key={d} className="t5-cal-dow-cell">{d}</div>
            ))}
          </div>

          {/* Calendar grid */}
          <div className="t5-cal-grid">
            {calDays.map((day, i) => {
              if (!day) return <div key={`e${i}`} />
              const isToday = day.toDateString()===today.toDateString()
              const dayEvs = eventsForDay(events, day)
              return (
                <div key={i} className={`t5-day${isToday ? ' t5-day-today' : ''}`}>
                  <div className={`t5-day-num${isToday ? ' t5-day-num-today' : ''}`}>{day.getDate()}</div>                  {dayEvs.slice(0,2).map((ev,ei) => (
                    <button key={ei} onClick={() => setSelected(ev)} title={ev.title} className="t5-day-ev">
                      {ev.title}
                    </button>
                  ))}
                  {dayEvs.length>2 && (
                    <button onClick={() => setSelected(dayEvs[2])} className="t5-day-more">
                      +{dayEvs.length-2} more to see
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Upcoming */}
      <div className="surface-card t5-head">
        <div className="t5-upcoming-head">Coming Up This Week</div>        {upcoming.length===0 ? (
          <div className="t5-upcoming-empty">
            <Sparkle size={24} weight="duotone" className="t5-upcoming-empty-icon" />
            No classes in the next 7 days - enjoy the quiet week ahead.
          </div>
        ) : upcoming.map(ev => (
          <button key={ev.id} onClick={() => setSelected(ev)} className="t5-upcoming">
            <span className="icon-only t5-upcoming-icon">
              <CalendarDots size={18} weight="duotone" />
            </span>
            <div className="t5-upcoming-main">
              <div className="t5-upcoming-title">{ev.title}</div>
              {ev.subject && <div className="t5-upcoming-subject">{ev.subject}</div>}
              {ev.description && <div className="t5-upcoming-desc">{ev.description}</div>}
            </div>
            <div className="t5-upcoming-when">
              <div>{new Date(ev.start_datetime).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'})}</div>
              <div className="t5-upcoming-time">
                <Clock size={11} /> {fmtTime(ev.start_datetime)}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Class News (merged from News & Notes) */}
      <div className="surface-card t5-head">
        <div className="t5-news-head">Class News</div>
        <div className="t5-news-sub">Fresh tasks and readings from your teacher, alongside your week.</div>        {qLoading || mLoading ? (
          <div className="t5-news-loading">Loading your updates…</div>
        ) : notes.length === 0 ? (
          <div className="t5-news-empty">
            <BellSimple size={24} weight="duotone" className="t5-upcoming-empty-icon" />
            All quiet for now - new updates will show up here.
          </div>
        ) : (
          <div className="t5-list">
            {notes.slice(0, 8).map((note) => {
              const Icon = note.icon
              return (
                <article key={note.id} className="t5-news-row">
                  <span className="icon-only t5-icon-sm-fixed">
                    <Icon size={18} weight="duotone" />
                  </span>
                  <div className="t5-grow-sm">
                    <div className="t5-note-row">
                      <span className="t5-name">{note.title}</span>
                      <span className="t5-kind">{note.kind}</span>
                      {isNew(note.timestamp) && (
                        <span className="t5-new-sm">New</span>
                      )}
                    </div>
                    <div className="t5-meta">{note.meta}</div>
                  </div>
                  {note.kind === 'Assignment' ? (
                    <button type="button" onClick={() => setActiveQuiz(note.resource)} className="pill-button primary t5-cta-sm">
                      <Play size={14} weight="bold" />
                      <span>Start</span>
                    </button>
                  ) : (
                    <button type="button" onClick={() => setViewingMaterial(note.resource)} className="pill-button t5-cta-sm">
                      <ArrowSquareOut size={14} weight="bold" />
                      <span>Read</span>
                    </button>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}