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
            <span className="icon-only" style={{ width:40, height:40, background:'var(--accent-wash)', color:'var(--accent)' }}>
              <CalendarDots size={20} weight="duotone" />
            </span>
            <span style={{ fontWeight: 500, fontSize:'1.1rem' }}>{event.title}</span>
          </div>
          <button onClick={onClose} style={{ border:'none', background:'none', cursor:'pointer', color:'var(--text-2)', padding:4, display:'flex' }}>
            <X size={20} />
          </button>
        </div>

        {event.subject && (
          <div style={{ display:'inline-block', background:'var(--accent-wash)', color:'var(--accent)', fontWeight: 500, fontSize:'0.82rem', padding: 'var(--space-1) var(--space-2)', borderRadius: 'var(--radius-full)', marginBottom:14 }}>
            {event.subject}
          </div>
        )}

        <div style={{ display:'grid', gap: 'var(--space-2)', fontSize:'0.9rem', color:'var(--text-1)' }}>
          <div style={{ display:'flex', alignItems:'center', gap: 'var(--space-2)' }}>
            <CalendarDots size={16} color="var(--text-2)" />
            <span>{fmtDate(event.start_datetime)}</span>
          </div>
          <div style={{ display:'flex', alignItems:'center', gap: 'var(--space-2)' }}>
            <Clock size={16} color="var(--text-2)" />
            <span>{fmtTime(event.start_datetime)}{event.end_datetime ? ` — ${fmtTime(event.end_datetime)}` : ''}</span>
          </div>
          {event.description && (
            <div style={{ marginTop:6, padding: 'var(--space-3) var(--space-4)', background:'var(--surface)', borderRadius: 'var(--radius-frame)', border:'1px solid var(--border)', lineHeight:1.6, color:'var(--text-2)', fontSize:'0.88rem' }}>
              {event.description}
            </div>
          )}
        </div>

        <button onClick={onClose} style={{ marginTop:20, width:'100%', padding: 'var(--space-3)', background:'var(--accent)', color:'var(--text-inverse)', border:'none', borderRadius: 'var(--radius-frame)', fontWeight: 500, cursor:'pointer', fontSize:'0.95rem' }}>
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
      <section style={{ display: 'grid', gap: 'var(--space-3)' }}>
        {viewingMaterial && <MaterialViewer material={viewingMaterial} onClose={() => setViewingMaterial(null)} />}
        <div className="surface-card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: 'var(--space-4) var(--space-4)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <button
              onClick={() => setActiveQuiz(null)}
              style={{ background: 'none', border: '1px solid var(--border)', color: 'var(--text-2)', borderRadius: 'var(--radius-soft)', padding: 'var(--space-2) var(--space-3)', cursor: 'pointer', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}
            >
              <X size={14} /> Back to My Week
            </button>
            <span style={{ fontWeight: 500, minWidth: 0 }}>{activeQuiz.title}</span>
          </div>
          <QuizFlow quiz={activeQuiz} studentId={studentId} onDone={() => setActiveQuiz(null)} />
        </div>
      </section>
    )
  }

  return (
    <section style={{ display:'grid', gap: 'var(--space-3)', alignContent:'start', maxWidth:1150, marginInline:'auto', width:'100%' }}>
      {selected && <EventDetailModal event={selected} onClose={() => setSelected(null)} />}
      {viewingMaterial && <MaterialViewer material={viewingMaterial} onClose={() => setViewingMaterial(null)} />}

      <div className="surface-card" style={{ padding:'var(--space-4)' }}>
        <h1 style={{ margin:0, display:'flex', alignItems:'center', gap: 'var(--space-2)', fontSize:20, lineHeight:1.2, fontWeight:500 }}>
          <CalendarDots size={22} weight="duotone" />
          <span>My Timetable</span>
        </h1>
        <div style={{ marginTop:6, color:'var(--text-2)', fontSize:'0.84rem' }}>
          Here is what your teacher has planned. Tap any class to see more.
        </div>
        <div className="tid-banner" style={{ marginTop:8 }}>
          One step at a time - just look at what is coming up next.
        </div>
      </div>

      {isLoading ? (
        <div className="surface-card" style={{ padding:24, display:'flex', justifyContent:'center' }}><Spinner /></div>
      ) : (
        <div className="surface-card" style={{ padding:'var(--space-4)' }}>
          {/* Month nav */}
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:12 }}>
            <button onClick={prev} className="pill-button" style={{ padding: 'var(--space-2) var(--space-4)' }}>←</button>
            <span style={{ fontWeight: 500 }}>{MONTH_NAMES[current.month]} {current.year}</span>
            <button onClick={next} className="pill-button" style={{ padding: 'var(--space-2) var(--space-4)' }}>→</button>
          </div>

          {/* Day headers */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(7,1fr)', gap: 'var(--space-0-5)', marginBottom:4 }}>
            {DAY_NAMES.map(d => (
              <div key={d} style={{ textAlign:'center', fontSize:'0.72rem', color:'var(--text-2)', fontWeight: 500, padding: 'var(--space-1) 0' }}>{d}</div>
            ))}
          </div>

          {/* Calendar grid */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(7,1fr)', gap: 'var(--space-0-5)' }}>
            {calDays.map((day, i) => {
              if (!day) return <div key={`e${i}`} />
              const isToday = day.toDateString()===today.toDateString()
              const dayEvs = eventsForDay(events, day)
              return (
                <div key={i} style={{
                  minHeight:46, padding: 'var(--space-1) var(--space-1) var(--space-0-5)',
                  borderRadius: 'var(--radius-soft)',
                  background: isToday ? 'var(--accent-wash)' : 'transparent',
                  border: `1px solid ${isToday ? 'var(--accent)' : 'var(--border)'}`,
                }}>
                  <div style={{ fontSize:'0.75rem', fontWeight:isToday?500:500, color:isToday?'var(--accent)':'var(--text-2)', marginBottom:2 }}>{day.getDate()}</div>
                  {dayEvs.slice(0,2).map((ev,ei) => (
                    <button key={ei} onClick={() => setSelected(ev)} title={ev.title} style={{
                      width:'100%', background:'var(--accent)', color:'var(--text-inverse)', fontSize:'0.62rem', fontWeight: 500,
                      borderRadius: 'var(--radius-inner)', padding: 'var(--space-0-5) var(--space-1)', marginBottom:1, border:'none', cursor:'pointer',
                      overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', textAlign:'left',
                      display:'block',
                    }}>
                      {ev.title}
                    </button>
                  ))}
                  {dayEvs.length>2 && (
                    <button onClick={() => setSelected(dayEvs[2])} style={{ background:'none', border:'none', fontSize:'0.6rem', color:'var(--text-2)', cursor:'pointer', padding:0 }}>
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
      <div className="surface-card" style={{ padding:'var(--space-4)' }}>
        <div style={{ fontWeight: 500, marginBottom:10, fontSize:'0.95rem' }}>Coming Up This Week</div>
        {upcoming.length===0 ? (
          <div style={{ color:'var(--text-2)', textAlign:'center', padding: 'var(--space-4) 0', fontSize:'0.9rem' }}>
            <Sparkle size={24} weight="duotone" style={{ display:'block', margin:'0 auto var(--space-2)' }} />
            No classes in the next 7 days - enjoy the quiet week ahead.
          </div>
        ) : upcoming.map(ev => (
          <button key={ev.id} onClick={() => setSelected(ev)} style={{
            width:'100%', display:'flex', gap: 'var(--space-2)', padding: 'var(--space-3) var(--space-2)',
            borderBottom:'1px solid var(--border)', background:'none', border:'none',
            cursor:'pointer', textAlign:'left', borderRadius: 'var(--radius-soft)', transition:'background 0.1s',
          }}
          onMouseEnter={e => e.currentTarget.style.background='var(--surface)'}
          onMouseLeave={e => e.currentTarget.style.background='none'}
          >
            <span className="icon-only" style={{ width:34, height:34, flexShrink:0, color:'var(--accent)', background:'var(--accent-wash)' }}>
              <CalendarDots size={18} weight="duotone" />
            </span>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontWeight: 500, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', color:'var(--text-1)' }}>{ev.title}</div>
              {ev.subject && <div style={{ fontSize:'0.78rem', color:'var(--accent)', fontWeight: 500 }}>{ev.subject}</div>}
              {ev.description && <div style={{ fontSize:'0.78rem', color:'var(--text-2)', marginTop:2, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{ev.description}</div>}
            </div>
            <div style={{ fontSize:'0.78rem', color:'var(--text-2)', textAlign:'right', flexShrink:0 }}>
              <div>{new Date(ev.start_datetime).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'})}</div>
              <div style={{ display:'flex', alignItems:'center', gap: 'var(--space-1)', justifyContent:'flex-end', marginTop:2 }}>
                <Clock size={11} /> {fmtTime(ev.start_datetime)}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Class News (merged from News & Notes) */}
      <div className="surface-card" style={{ padding:'var(--space-4)' }}>
        <div style={{ fontWeight: 500, marginBottom:4, fontSize:'0.95rem' }}>Class News</div>
        <div style={{ color:'var(--text-2)', fontSize:'0.82rem', marginBottom:10 }}>Fresh tasks and readings from your teacher, alongside your week.</div>
        {qLoading || mLoading ? (
          <div style={{ color:'var(--text-2)', fontSize:'0.88rem' }}>Loading your updates…</div>
        ) : notes.length === 0 ? (
          <div style={{ color:'var(--text-2)', textAlign:'center', padding: 'var(--space-3) 0', fontSize:'0.9rem' }}>
            <BellSimple size={24} weight="duotone" style={{ display:'block', margin:'0 auto var(--space-2)' }} />
            All quiet for now - new updates will show up here.
          </div>
        ) : (
          <div style={{ display:'grid', gap: 'var(--space-2)' }}>
            {notes.slice(0, 8).map((note) => {
              const Icon = note.icon
              return (
                <article key={note.id} style={{ display:'flex', alignItems:'center', gap: 'var(--space-2)', flexWrap:'wrap', padding: 'var(--space-2) var(--space-0-5)', borderBottom:'1px solid var(--border)' }}>
                  <span className="icon-only" style={{ width:34, height:34, flexShrink:0 }}>
                    <Icon size={18} weight="duotone" />
                  </span>
                  <div style={{ flex:'1 1 160px', minWidth:0 }}>
                    <div style={{ display:'flex', alignItems:'center', gap: 'var(--space-2)', flexWrap:'wrap' }}>
                      <span style={{ fontWeight: 500 }}>{note.title}</span>
                      <span style={{ color:'var(--text-2)', fontSize:'0.76rem' }}>{note.kind}</span>
                      {isNew(note.timestamp) && (
                        <span style={{ background: 'var(--hue-5-wash)', color:'var(--success)', fontSize:'0.7rem', padding: 'var(--space-0-5) var(--space-2)', borderRadius: 'var(--radius-full)' }}>New</span>
                      )}
                    </div>
                    <div style={{ color:'var(--text-2)', fontSize:'0.78rem' }}>{note.meta}</div>
                  </div>
                  {note.kind === 'Assignment' ? (
                    <button type="button" onClick={() => setActiveQuiz(note.resource)} className="pill-button primary" style={{ minHeight:36, fontWeight: 500, flexShrink:0 }}>
                      <Play size={14} weight="bold" />
                      <span>Start</span>
                    </button>
                  ) : (
                    <button type="button" onClick={() => setViewingMaterial(note.resource)} className="pill-button" style={{ minHeight:36, fontWeight: 500, flexShrink:0 }}>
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