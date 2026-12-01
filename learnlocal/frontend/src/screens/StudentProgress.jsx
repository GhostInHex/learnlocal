import { useState, useEffect, useRef } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getStudentProgress, exportStudentWithPin, deleteStudent, downloadReportCard, getReportCardSms } from '../api/client'
import { Archive, CircleAlert, Download } from 'lucide-react'
import MasteryBadge from '../components/MasteryBadge'
import FormattedText from '../components/FormattedText'
import Spinner from '../components/Spinner'
import { Alert, AlertDescription } from '../components/ui/alert'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog'
import { Input } from '../components/ui/input'
import { Label } from '../components/ui/label'
import { Progress } from '../components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table'

const BASE = window.location.origin

const MASTERY_BAR_COLORS = {
  red:   '#FF9800',
  amber: 'hsl(var(--warning))',
  green: '#639922',
  grey:  '#AAAAAA',
}

function masteryColor(val) {
  if (val === null || val === undefined) return 'grey'
  if (val < 0.40) return 'red'
  if (val < 0.75) return 'amber'
  return 'green'
}

function relativeTime(iso) {
  if (!iso) return '—'
  const diff = Date.now() - new Date(iso).getTime()
  if (diff < 60000) return 'Just now'
  if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago'
  if (diff < 86400000) return Math.floor(diff / 3600000) + 'h ago'
  return Math.floor(diff / 86400000) + 'd ago'
}

function MasteryBar({ topic, mastery, level }) {
  return (
    <div className="mb-3">
      <div className="mb-1 flex justify-between text-[0.85rem]">
        <span className="text-foreground">{topic}</span>
        <span className="text-muted-foreground">{Math.round(mastery * 100)}%</span>
      </div>
      <Progress value={mastery * 100} className="h-2" indicatorClassName="" style={{ '--progress-bg': MASTERY_BAR_COLORS[masteryColor(mastery)] }} />
      <div className="mt-0.5 text-xs text-muted-foreground">{level}</div>
    </div>
  )
}

function ScoreSparkline({ quizzes, topic }) {
  const relevant = quizzes.filter(q => q.topic === topic).slice(0, 10).reverse()
  if (relevant.length === 0) return <span className="text-[0.8rem] text-muted-foreground">Nothing yet</span>

  const W = 180, H = 46
  const PAD = 6
  const scoreValue = (raw) => {
    const n = Number(raw)
    if (!Number.isFinite(n)) return 0
    return Math.max(0, Math.min(1, n > 1 ? n / 100 : n))
  }
  const points = relevant.map((q, i) => {
    const x = PAD + (i / Math.max(relevant.length - 1, 1)) * (W - PAD * 2)
    const y = PAD + (1 - scoreValue(q.score)) * (H - PAD * 2)
    return { x, y, score: scoreValue(q.score) }
  })
  const pts = points.map(({ x, y }) => {
    return `${x},${y}`
  }).join(' ')

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block max-w-full">
      <rect x="0" y="0" width={W} height={H} rx="10" fill="var(--color-surface-2)" />
      <line x1={PAD} x2={W - PAD} y1={H / 2} y2={H / 2} stroke="var(--color-border)" strokeWidth="1" />
      {points.length > 1 && <polyline points={pts} fill="none" stroke="var(--color-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
      {points.map(({ x, y, score }, i) => (
        <circle key={i} cx={x} cy={y} r={4} fill={score >= 0.75 ? 'var(--color-success)' : score >= 0.4 ? 'var(--color-primary)' : 'var(--color-danger)'} />
      ))}
    </svg>
  )
}

export default function StudentProgress() {
  const { studentId } = useParams()
  const navigate = useNavigate()
  const [reportLang, setReportLang] = useState('en')
  const [reportText, setReportText] = useState('')
  const [streaming, setStreaming] = useState(false)
  const abortRef = useRef(null)

  // Export and delete states
  const [exportOpen, setExportOpen] = useState(false)
  const [exportPin, setExportPin] = useState('')
  const [exportBusy, setExportBusy] = useState(false)
  const [exportError, setExportError] = useState('')
  const [deletePromptOpen, setDeletePromptOpen] = useState(false)
  const [deletePromptBusy, setDeletePromptBusy] = useState(false)
  const [deletePromptError, setDeletePromptError] = useState('')

  const { data: progress, isLoading, error } = useQuery({
    queryKey: ['student-progress', studentId],
    queryFn: () => getStudentProgress(studentId),
  })

  // Report card (parent one-pager) states
  const [cardBusy, setCardBusy] = useState(false)
  const [cardError, setCardError] = useState('')
  const [smsText, setSmsText] = useState('')
  const [smsBusy, setSmsBusy] = useState(false)

  // Export handler
  async function submitExport() {
    if (!exportPin) return
    setExportBusy(true)
    setExportError('')
    try {
      await exportStudentWithPin(studentId, exportPin)
      // Export successful, show delete confirmation
      setExportOpen(false)
      setExportPin('')
      setDeletePromptOpen(true)
    } catch (err) {
      setExportError(err.message || 'That download did not go through - shall we try again?')
    } finally {
      setExportBusy(false)
    }
  }

  // Delete confirmation handler
  async function confirmDeleteAfterExport() {
    setDeletePromptBusy(true)
    setDeletePromptError('')
    try {
      await deleteStudent(studentId)
      // Deletion successful, navigate back to dashboard
      navigate('/teacher?view=manage', { replace: true })
    } catch (err) {
      setDeletePromptError(err.message || 'That record stayed put - please try again in a moment.')
    } finally {
      setDeletePromptBusy(false)
    }
  }

  async function handleDownloadCard() {
    setCardBusy(true)
    setCardError('')
    try {
      await downloadReportCard(studentId, reportLang)
    } catch (err) {
      setCardError(err.message || 'The card did not download - please try again.')
    } finally {
      setCardBusy(false)
    }
  }

  async function handleCopySms() {
    setSmsBusy(true)
    try {
      const res = await getReportCardSms(studentId, reportLang)
      const text = res.sms || ''
      setSmsText(text)
      if (navigator.clipboard) await navigator.clipboard.writeText(text)
    } catch (_) {
      setSmsText('')
    } finally {
      setSmsBusy(false)
    }
  }

  async function handleGenerateReport() {
    if (streaming) {
      abortRef.current?.abort()
      return
    }
    setReportText('')
    setStreaming(true)
    const controller = new AbortController()
    abortRef.current = controller

    try {
      const res = await fetch(
        `${BASE}/api/students/${studentId}/report?language=${encodeURIComponent(reportLang)}`,
        { signal: controller.signal }
      )
      if (!res.ok) { setStreaming(false); return }
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buf = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        const lines = buf.split('\n')
        buf = lines.pop()
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const ev = JSON.parse(line.slice(6))
            if (ev.type === 'token') setReportText(t => t + ev.content)
            if (ev.type === 'done') setStreaming(false)
          } catch (_) {}
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') setStreaming(false)
    } finally {
      setStreaming(false)
    }
  }

  if (isLoading) return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <Spinner size={32} />
    </div>
  )

  if (error || !progress) return (
    <div className="min-h-screen bg-background p-6 text-destructive">
      We could not load this learner&apos;s page just now. <Link to="/teacher">← Go back</Link>
    </div>
  )

  const { student, mastery_by_topic, recent_quizzes, sessions, level } = progress

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex items-center gap-3 border-b bg-card px-5 py-3.5">
        <Link to="/teacher" className="inline-flex min-h-11 items-center pr-3 text-[0.9rem] text-muted-foreground no-underline">
          ← Back to class home
        </Link>
        <span className="flex-1 text-[1.05rem] font-bold">
          {student.name} — Learning progress
        </span>
        <Button
          type="button"
          onClick={() => setExportOpen(true)}
          className="gap-1.5 text-[0.9rem] font-semibold"
        >
          <Download className="h-4 w-4" />
          Save Profile as a File
        </Button>
        <MasteryBadge level={level} />
      </header>

      <main className="mx-auto max-w-[860px] px-4 py-6">

        {/* Summary strip */}
        <div className="mb-6 flex flex-wrap gap-4">
          {[
            ['Home language', student.language],
            ['Class level', student.grade_level],
            ['Age', student.age || '—'],
            ['Last here', relativeTime(student.last_active)],
            ['Topics explored', mastery_by_topic.length],
          ].map(([label, val]) => (
            <Card key={label} className="min-w-[100px] flex-1 p-[14px_18px] text-center">
              <div className="text-[1.2rem] font-bold text-primary">{val}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">{label}</div>
            </Card>
          ))}
        </div>

        {/* Mastery bars */}
        <Card className="mb-6">
          <CardContent className="p-5 px-4">
            <h2 className="mb-4 mt-0 text-base font-bold">How Each Topic Is Growing</h2>
            {mastery_by_topic.length === 0
              ? <p className="text-muted-foreground">No topics checked yet - learning will show up here soon.</p>
              : mastery_by_topic.map(m => (
                  <MasteryBar key={m.topic} topic={m.topic} mastery={m.mastery} level={m.level} />
                ))
            }
          </CardContent>
        </Card>

        {/* Quiz score sparklines */}
        {mastery_by_topic.length > 0 && recent_quizzes.length > 0 && (
          <Card className="mb-6">
            <CardContent className="p-5 px-4">
              <h2 className="mb-4 mt-0 text-base font-bold">Recent Practice Scores (last 10 for each topic)</h2>
              {mastery_by_topic.map(m => (
                <div key={m.topic} className="mb-3 flex items-center gap-4">
                  <span className="w-40 shrink-0 truncate whitespace-nowrap text-[0.85rem] text-muted-foreground">{m.topic}</span>
                  <ScoreSparkline quizzes={recent_quizzes} topic={m.topic} />
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Session history */}
        <Card className="mb-6">
          <CardContent className="p-5 px-4">
            <h2 className="mb-4 mt-0 text-base font-bold">Recent Learning Time</h2>
            {sessions.length === 0
              ? <p className="text-muted-foreground">No learning time yet - it will appear here.</p>
              : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      {['When', 'Messages shared', 'Topics covered'].map(h => (
                        <TableHead key={h}>{h}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sessions.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="text-muted-foreground">{relativeTime(s.started_at)}</TableCell>
                        <TableCell>{s.message_count}</TableCell>
                        <TableCell className="max-w-[200px] truncate whitespace-nowrap text-muted-foreground">
                          {(() => { try { return JSON.parse(s.topics_covered || '[]').join(', ') || '—' } catch { return '—' } })()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )
            }
          </CardContent>
        </Card>

        {/* Parent report card */}
        <Card className="mb-6">
          <CardContent className="p-5 px-4">
            <h2 className="mb-4 mt-0 text-base font-bold">Report Card for Home</h2>
            <p className="mt-0 text-[0.9rem] text-muted-foreground">
              A one-page summary to share with parents — works on paper, no internet needed.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Button
                type="button"
                onClick={handleDownloadCard}
                disabled={cardBusy}
                className="min-h-10 px-5 text-[0.9rem] font-semibold"
              >
                {cardBusy ? 'Preparing…' : 'Download Report Card (PDF)'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleCopySms}
                disabled={smsBusy}
                className="min-h-10 px-5 text-[0.9rem] font-semibold"
              >
                {smsBusy ? 'Copying…' : 'Copy SMS Summary'}
              </Button>
            </div>
            {cardError && <p className="text-[0.85rem] text-destructive">{cardError}</p>}
            {smsText && (
              <pre className="mt-3 whitespace-pre-wrap rounded-[var(--radius-md)] border bg-muted p-3 text-[0.85rem]">{smsText}</pre>
            )}
          </CardContent>
        </Card>

        {/* AI Report */}
        <Card className="mb-6">
          <CardContent className="p-5 px-4">
            <h2 className="mb-4 mt-0 text-base font-bold">Progress Story</h2>
            <div className="mb-4 flex flex-wrap items-center gap-2.5">
              <Select value={reportLang} onValueChange={setReportLang}>
                <SelectTrigger className="w-[160px] bg-muted text-[0.9rem]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[['en','English'],['ar','Arabic'],['fr','French'],['sw','Swahili'],['so','Somali'],['am','Amharic']].map(([code, label]) => (
                    <SelectItem key={code} value={code}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                onClick={handleGenerateReport}
                variant={streaming ? 'destructive' : 'default'}
                className="min-h-10 px-5 text-[0.9rem] font-semibold"
              >
                {streaming ? 'Stop for now' : 'Write the Progress Story'}
              </Button>
            </div>
            {(reportText || streaming) && (
              <div className="min-h-20 rounded-[var(--radius-md)] border bg-muted p-4 text-[0.9rem] leading-[1.7] text-foreground">
                <FormattedText text={reportText} fontSize={14} headingSize={16} color="var(--color-text)" />
                {streaming && <span className="ml-2 inline-flex align-middle"><Spinner size={14} /></span>}
              </div>
            )}
          </CardContent>
        </Card>

      </main>

      {/* Export Modal */}
      <Dialog open={exportOpen} onOpenChange={(open) => { if (!open) { setExportOpen(false); setExportPin(''); setExportError('') } }}>
        <DialogContent className="w-full max-w-[420px] p-6">
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex rounded-xl bg-accent p-2.5 text-accent-foreground">
                <Download className="h-5 w-5" />
              </span>
              <div>
                <DialogTitle className="text-[1.1rem]">Save This Learner&apos;s Profile</DialogTitle>
                <DialogDescription className="text-[0.85rem]">{student.name}</DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <p className="m-0 text-[0.9rem] text-muted-foreground">Type the learner&apos;s PIN to download a protected ZIP file.</p>
          <Input
            value={exportPin}
            onChange={(e) => setExportPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            maxLength={4}
            inputMode="numeric"
            placeholder="0000"
            className="bg-muted text-center text-base font-bold tracking-[4px]"
          />
          {exportError && (
            <Alert className="bg-accent">
              <AlertDescription className="text-[0.85rem] text-[hsl(var(--warning))]">{exportError}</AlertDescription>
            </Alert>
          )}
          <DialogFooter className="gap-2.5 sm:gap-2.5">
            <Button type="button" variant="outline" onClick={() => { setExportOpen(false); setExportPin(''); setExportError('') }} className="min-h-11 flex-1 text-[0.9rem] font-semibold">Not now</Button>
            <Button type="button" onClick={submitExport} disabled={exportBusy || !exportPin} className="min-h-11 flex-1 items-center justify-center gap-1.5 text-[0.9rem] font-semibold">
              {exportBusy ? 'Saving...' : 'Download ZIP'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog open={deletePromptOpen} onOpenChange={(open) => { if (!open && !deletePromptBusy) setDeletePromptOpen(false) }}>
        <DialogContent className="w-full max-w-[420px] p-6">
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex rounded-xl bg-red-50 p-2.5 text-[#dc2626] dark:bg-red-950">
                <CircleAlert className="h-5 w-5" />
              </span>
              <div>
                <DialogTitle className="text-[1.1rem]">Remove this learner&apos;s record?</DialogTitle>
                <DialogDescription className="text-[0.85rem]">{student.name}</DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <p className="m-0 text-[0.9rem] text-muted-foreground">Your ZIP is saved on this device. Would you like to remove this learner&apos;s record here as well?</p>
          {deletePromptError && (
            <Alert className="bg-accent">
              <AlertDescription className="text-[0.85rem] text-[hsl(var(--warning))]">{deletePromptError}</AlertDescription>
            </Alert>
          )}
          <DialogFooter className="gap-2.5 sm:gap-2.5">
            <Button type="button" variant="outline" onClick={() => { setDeletePromptOpen(false); setDeletePromptError(''); navigate('/teacher?view=manage', { replace: true }); }} className="min-h-11 flex-1 text-[0.9rem] font-semibold" disabled={deletePromptBusy}>Keep It</Button>
            <Button type="button" onClick={confirmDeleteAfterExport} disabled={deletePromptBusy} className="min-h-11 flex-1 items-center justify-center text-[0.9rem] font-semibold">
              {deletePromptBusy ? 'Removing...' : 'Remove Record'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
