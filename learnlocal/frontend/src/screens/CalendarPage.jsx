import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useOutletContext } from 'react-router-dom'
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Sparkles, X } from 'lucide-react'
import { getStudentSchedule } from '../api/client'
import Spinner from '../components/Spinner'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog'
import { cn } from '../lib/utils'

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
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="w-full max-w-[420px] p-7">
        <DialogHeader>
          <div className="flex items-start justify-between gap-2.5">
            <div className="inline-flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-[var(--radius-md)] bg-accent text-accent-foreground">
                <CalendarDays className="h-5 w-5" />
              </span>
              <DialogTitle className="text-[1.1rem] font-extrabold">{event.title}</DialogTitle>
            </div>
          </div>
        </DialogHeader>

        {event.subject && (
          <Badge variant="secondary" className="w-fit bg-accent font-bold text-accent-foreground">
            {event.subject}
          </Badge>
        )}

        <div className="grid gap-2.5 text-[0.9rem] text-foreground">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="h-4 w-4 text-muted-foreground" />
            <span>{fmtDate(event.start_datetime)}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Clock className="h-4 w-4 text-muted-foreground" />
            <span>{fmtTime(event.start_datetime)}{event.end_datetime ? ` — ${fmtTime(event.end_datetime)}` : ''}</span>
          </div>
          {event.description && (
            <div className="rounded-[10px] border bg-card p-3 text-[0.88rem] leading-relaxed text-muted-foreground">
              {event.description}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button onClick={onClose} className="w-full py-[11px] text-[0.95rem] font-bold">
            Sounds Good
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function CalendarPage() {
  useOutletContext()
  const [current, setCurrent] = useState(() => { const d=new Date(); return { year:d.getFullYear(), month:d.getMonth() } })
  const [selected, setSelected] = useState(null)

  const { data: events=[], isLoading } = useQuery({ queryKey:['student-schedule'], queryFn:getStudentSchedule, refetchInterval:60000 })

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

  return (
    <section className="grid gap-3">
      {selected && <EventDetailModal event={selected} onClose={() => setSelected(null)} />}

      <Card>
        <CardContent className="p-4">
          <h1 className="m-0 inline-flex items-center gap-2 text-[1.2rem]">
            <CalendarDays className="h-[22px] w-[22px]" />
            <span>My Timetable</span>
          </h1>
          <div className="mt-2 text-[0.84rem] text-muted-foreground">
            Here is what your teacher has planned. Tap any class to see more.
          </div>
          <div className="mt-2.5 rounded-xl border bg-accent px-3 py-2.5 text-[0.86rem] text-foreground">
            One step at a time - just look at what is coming up next.
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <Card><CardContent className="flex justify-center p-6"><Spinner /></CardContent></Card>
      ) : (
        <Card>
          <CardContent className="p-4">
            {/* Month nav */}
            <div className="mb-3 flex items-center justify-between">
              <Button variant="outline" size="sm" onClick={prev} className="rounded-full px-3.5">←</Button>
              <span className="font-bold">{MONTH_NAMES[current.month]} {current.year}</span>
              <Button variant="outline" size="sm" onClick={next} className="rounded-full px-3.5">→</Button>
            </div>

            {/* Day headers */}
            <div className="mb-1 grid grid-cols-7 gap-0.5">
              {DAY_NAMES.map(d => (
                <div key={d} className="px-0 py-1 text-center text-xs font-semibold text-muted-foreground">{d}</div>
              ))}
            </div>

            {/* Calendar grid */}
            <div className="grid grid-cols-7 gap-0.5">
              {calDays.map((day, i) => {
                if (!day) return <div key={`e${i}`} />
                const isToday = day.toDateString()===today.toDateString()
                const dayEvs = eventsForDay(events, day)
                return (
                  <div key={i} className={cn(
                    'min-h-[54px] rounded-md border px-1 pb-0.5 pt-1',
                    isToday ? 'border-primary bg-accent' : 'border-border bg-transparent'
                  )}>
                    <div className={cn('mb-0.5 text-xs', isToday ? 'font-bold text-primary' : 'text-muted-foreground')}>{day.getDate()}</div>
                    {dayEvs.slice(0,2).map((ev,ei) => (
                      <button key={ei} onClick={() => setSelected(ev)} title={ev.title} className="mb-px block w-full cursor-pointer truncate whitespace-nowrap rounded-[3px] border-0 bg-primary px-1 py-0.5 text-left text-[0.62rem] font-semibold text-primary-foreground">
                        {ev.title}
                      </button>
                    ))}
                    {dayEvs.length>2 && (
                      <button onClick={() => setSelected(dayEvs[2])} className="cursor-pointer border-0 bg-transparent p-0 text-[0.6rem] text-muted-foreground">
                        +{dayEvs.length-2} more to see
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Upcoming */}
      <Card>
        <CardContent className="p-4">
          <div className="mb-2.5 text-[0.95rem] font-bold">Coming Up This Week</div>
          {upcoming.length===0 ? (
            <div className="px-0 py-4 text-center text-[0.9rem] text-muted-foreground">
              <Sparkles className="mx-auto mb-2 block h-6 w-6" />
              No classes in the next 7 days - enjoy the quiet week ahead.
            </div>
          ) : upcoming.map(ev => (
            <button key={ev.id} onClick={() => setSelected(ev)} className="flex w-full cursor-pointer gap-2.5 rounded-lg border-0 border-b bg-transparent px-2 py-3 text-left transition-colors last:border-b-0 hover:bg-muted">
              <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[var(--radius-md)] bg-accent text-accent-foreground">
                <CalendarDays className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate whitespace-nowrap font-bold text-foreground">{ev.title}</div>
                {ev.subject && <div className="text-xs font-semibold text-primary">{ev.subject}</div>}
                {ev.description && <div className="mt-0.5 truncate whitespace-nowrap text-xs text-muted-foreground">{ev.description}</div>}
              </div>
              <div className="shrink-0 text-right text-xs text-muted-foreground">
                <div>{new Date(ev.start_datetime).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'})}</div>
                <div className="mt-0.5 flex items-center justify-end gap-1">
                  <Clock className="h-[11px] w-[11px]" /> {fmtTime(ev.start_datetime)}
                </div>
              </div>
            </button>
          ))}
        </CardContent>
      </Card>
    </section>
  )
}
