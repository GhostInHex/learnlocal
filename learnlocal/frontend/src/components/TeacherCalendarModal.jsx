import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Pencil, Plus, Trash2, X } from 'lucide-react'
import { getTeacherSchedule, createScheduledClass, updateScheduledClass, deleteScheduledClass, getSubjects } from '../api/client'
import Spinner from './Spinner'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { Dialog, DialogContent } from './ui/dialog'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { Textarea } from './ui/textarea'
import { cn } from '../lib/utils'

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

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
  const ds = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  return events.filter(e => (e.start_datetime || '').startsWith(ds))
}

function toLocalDatetimeInput(iso) {
  if (!iso) return ''
  try { return iso.slice(0, 16) } catch { return '' }
}

const BLANK_FORM = { title: '', subject: '', description: '', start_datetime: '', end_datetime: '' }

export default function TeacherCalendarModal({ onClose }) {
  const qc = useQueryClient()
  const [current, setCurrent] = useState(() => { const d = new Date(); return { year: d.getFullYear(), month: d.getMonth() } })
  const [view, setView] = useState('month')
  const [form, setForm] = useState(BLANK_FORM)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [viewingEvent, setViewingEvent] = useState(null)
  const [formError, setFormError] = useState('')

  const { data: events = [], isLoading } = useQuery({ queryKey: ['teacher-schedule'], queryFn: getTeacherSchedule, refetchInterval: 30000 })
  const { data: subjects = [] } = useQuery({ queryKey: ['subjects'], queryFn: getSubjects })

  const createMut = useMutation({
    mutationFn: createScheduledClass,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['teacher-schedule'] }); resetForm() },
  })
  const updateMut = useMutation({
    mutationFn: ({ id, body }) => updateScheduledClass(id, body),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['teacher-schedule'] }); resetForm() },
  })
  const deleteMut = useMutation({
    mutationFn: deleteScheduledClass,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['teacher-schedule'] }); setViewingEvent(null) },
  })

  function resetForm() { setForm(BLANK_FORM); setShowForm(false); setEditingId(null); setFormError('') }

  function openCreate(date) {
    const ds = date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T09:00` : ''
    setForm({ ...BLANK_FORM, start_datetime: ds, end_datetime: ds ? ds.replace('T09:00', 'T10:00') : '' })
    setEditingId(null)
    setViewingEvent(null)
    setShowForm(true)
  }

  function openEdit(ev) {
    setForm({ title: ev.title, subject: ev.subject || '', description: ev.description || '', start_datetime: toLocalDatetimeInput(ev.start_datetime), end_datetime: toLocalDatetimeInput(ev.end_datetime) })
    setEditingId(ev.id)
    setViewingEvent(null)
    setShowForm(true)
  }

  function submitForm(e) {
    e.preventDefault()
    if (!form.title.trim()) { setFormError('Give this class a title to continue.'); return }
    if (!form.start_datetime) { setFormError('Pick a start date and time to continue.'); return }
    if (!form.end_datetime) { setFormError('Pick an end date and time to continue.'); return }
    setFormError('')
    const body = { ...form, subject: form.subject || null, description: form.description || null }
    if (editingId) updateMut.mutate({ id: editingId, body })
    else createMut.mutate(body)
  }

  const calDays = getCalendarDays(current.year, current.month)
  const today = new Date()

  // Week view: get Mon–Sun of current week relative to current date
  const weekDays = (() => {
    const d = new Date(current.year, current.month, today.getDate())
    const dow = d.getDay()
    const mon = new Date(d); mon.setDate(d.getDate() - dow)
    return Array.from({ length: 7 }, (_, i) => { const x = new Date(mon); x.setDate(mon.getDate() + i); return x })
  })()

  const isPending = createMut.isPending || updateMut.isPending

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent
        className="flex max-h-[90vh] w-full max-w-[900px] flex-col overflow-hidden p-0"
        onMouseDown={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center gap-2.5 border-b bg-card px-5 py-3.5">
          <CalendarDays className="h-5 w-5 text-primary" />
          <span className="flex-1 text-base font-bold">Your Teaching Calendar</span>

          <div className="flex gap-1.5">
            {/* Month/Week toggle */}
            <div className="flex overflow-hidden rounded-lg border">
              {['month', 'week'].map(v => (
                <Button
                  key={v}
                  variant={view === v ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => setView(v)}
                  className="rounded-none px-3 text-xs font-semibold capitalize"
                >
                  {v}
                </Button>
              ))}
            </div>
            <Button onClick={() => openCreate(null)} size="sm" className="gap-1.5 text-[0.85rem] font-semibold">
              <Plus className="h-3.5 w-3.5" /> Add class
            </Button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Calendar area */}
          <div className="min-w-0 flex-1 overflow-auto p-4">
            {/* Nav */}
            <div className="mb-3 flex items-center gap-2.5">
              <Button variant="outline" size="icon" className="h-8 w-10" onClick={() => setCurrent(c => { const m = c.month===0?11:c.month-1; return { year: c.month===0?c.year-1:c.year, month: m } })}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="flex-1 text-center font-bold">{MONTH_NAMES[current.month]} {current.year}</span>
              <Button variant="outline" size="icon" className="h-8 w-10" onClick={() => setCurrent(c => { const m = c.month===11?0:c.month+1; return { year: c.month===11?c.year+1:c.year, month: m } })}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            {isLoading ? <div className="flex justify-center p-8"><Spinner /></div> : view === 'month' ? (
              <>
                <div className="mb-1 grid grid-cols-7 gap-px">
                  {DAY_NAMES.map(d => <div key={d} className="px-0 py-[3px] text-center text-xs font-semibold text-muted-foreground">{d}</div>)}
                </div>
                <div className="grid grid-cols-7 gap-px">
                  {calDays.map((day, i) => {
                    if (!day) return <div key={`e${i}`} className="min-h-[72px]" />
                    const isToday = day.toDateString() === today.toDateString()
                    const dayEvs = eventsForDay(events, day)
                    return (
                      <div
                        key={i}
                        onClick={() => openCreate(day)}
                        className={cn(
                          'min-h-[72px] cursor-pointer rounded-md border px-1 pb-0.5 pt-1 transition-colors hover:bg-muted',
                          isToday ? 'border-primary bg-accent' : 'border-border bg-card'
                        )}
                      >
                        <div className={cn('mb-0.5 text-xs', isToday ? 'font-bold text-primary' : 'text-muted-foreground')}>{day.getDate()}</div>
                        {dayEvs.slice(0, 2).map((ev, ei) => (
                          <div key={ei} onClick={e => { e.stopPropagation(); setViewingEvent(ev) }} title={ev.title} className="mb-px cursor-pointer truncate whitespace-nowrap rounded-[3px] bg-primary px-1 py-px text-[0.65rem] font-semibold text-primary-foreground">
                            {ev.title}
                          </div>
                        ))}
                        {dayEvs.length > 2 && <div className="text-[0.62rem] text-muted-foreground">+{dayEvs.length - 2} others</div>}
                      </div>
                    )
                  })}
                </div>
              </>
            ) : (
              /* Week view */
              <div className="grid grid-cols-7 gap-1">
                {weekDays.map((day, i) => {
                  const isToday = day.toDateString() === today.toDateString()
                  const dayEvs = eventsForDay(events, day)
                  return (
                    <div key={i} className={cn('min-h-[160px] overflow-hidden rounded-lg border', isToday ? 'border-primary' : 'border-border')}>
                      <div onClick={() => openCreate(day)} className={cn('cursor-pointer px-2 py-1.5 text-center', isToday ? 'bg-primary' : 'bg-muted')}>
                        <div className={cn('text-[0.7rem]', isToday ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{DAY_NAMES[day.getDay()]}</div>
                        <div className={cn('text-base font-bold', isToday ? 'text-primary-foreground' : 'text-foreground')}>{day.getDate()}</div>
                      </div>
                      <div className="p-1">
                        {dayEvs.map((ev, ei) => (
                          <div key={ei} onClick={() => setViewingEvent(ev)} className="mb-[3px] cursor-pointer rounded bg-primary px-1.5 py-1 text-[0.7rem] font-semibold text-primary-foreground">
                            <div className="truncate whitespace-nowrap">{ev.title}</div>
                            <div className="text-[0.62rem] opacity-80">{ev.start_datetime?.slice(11, 16)}</div>
                          </div>
                        ))}
                        {dayEvs.length === 0 && (
                          <div onClick={() => openCreate(day)} className="cursor-pointer p-1.5 text-center text-[0.7rem] text-muted-foreground">Tap to add</div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Side panel: form or event detail */}
          {(showForm || viewingEvent) && (
            <div className="w-[280px] shrink-0 overflow-y-auto border-l bg-card p-4">
              {showForm ? (
                <form onSubmit={submitForm}>
                  <div className="mb-3.5 text-[0.95rem] font-bold">{editingId ? 'Adjust this class' : 'Plan a new class'}</div>

                  <Label className="mb-1 block text-xs text-muted-foreground">Class title *</Label>
                  <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="For example: Maths, working with fractions" required />

                  <Label className="mb-1 mt-2.5 block text-xs text-muted-foreground">Subject area</Label>
                  <select value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))} className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring">
                    <option value="">Pick one (optional)</option>
                    {subjects.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>

                  <Label className="mb-1 mt-2.5 block text-xs text-muted-foreground">Notes for the class</Label>
                  <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={2} placeholder="Anything learners should know beforehand (optional)" className="resize-y" />

                  <Label className="mb-1 mt-2.5 block text-xs text-muted-foreground">Begins *</Label>
                  <Input type="datetime-local" value={form.start_datetime} onChange={e => setForm(f => ({ ...f, start_datetime: e.target.value }))} required />

                  <Label className="mb-1 mt-2.5 block text-xs text-muted-foreground">Ends *</Label>
                  <Input type="datetime-local" value={form.end_datetime} onChange={e => setForm(f => ({ ...f, end_datetime: e.target.value }))} required />

                  {formError && <div className="mt-2 text-xs text-[hsl(var(--warning))]">{formError}</div>}

                  <div className="mt-3.5 flex gap-2">
                    <Button type="submit" disabled={isPending} className="flex-1 gap-1.5">
                      {isPending ? <Spinner size={16} color="#fff" /> : editingId ? 'Keep these changes' : 'Add to calendar'}
                    </Button>
                    <Button type="button" variant="outline" size="icon" onClick={resetForm}>
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </form>
              ) : viewingEvent ? (
                <div>
                  <div className="mb-2.5 flex items-start justify-between gap-2">
                    <span className="text-[0.95rem] font-bold leading-snug">{viewingEvent.title}</span>
                    <Button variant="ghost" size="icon" onClick={() => setViewingEvent(null)} className="h-7 w-7 shrink-0 text-muted-foreground">
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  {viewingEvent.subject && <div className="mb-1.5 text-[0.82rem] font-semibold text-primary">{viewingEvent.subject}</div>}
                  {viewingEvent.description && <div className="mb-2.5 text-[0.85rem] leading-relaxed text-muted-foreground">{viewingEvent.description}</div>}
                  <div className="mb-1 flex items-center gap-1.5 text-[0.82rem] text-muted-foreground">
                    <Clock className="h-[13px] w-[13px]" /> {viewingEvent.start_datetime?.slice(0, 16).replace('T', ' ')} → {viewingEvent.end_datetime?.slice(11, 16)}
                  </div>
                  <div className="mt-3.5 flex gap-2">
                    <Button onClick={() => openEdit(viewingEvent)} variant="outline" className="flex-1 gap-1.5 text-[0.85rem] font-semibold">
                      <Pencil className="h-3.5 w-3.5" /> Make changes
                    </Button>
                    <Button onClick={() => { if (window.confirm('Remove this class from the calendar?')) deleteMut.mutate(viewingEvent.id) }} variant="outline" className="gap-1 border-orange-300 bg-orange-50 px-3 text-[0.85rem] font-semibold text-orange-600 hover:bg-orange-100 dark:border-orange-800 dark:bg-orange-950 dark:text-orange-400">
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
