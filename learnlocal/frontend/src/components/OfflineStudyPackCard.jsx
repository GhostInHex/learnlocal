import { useEffect, useState } from 'react'
import { ArrowClockwise, CheckCircle, DownloadSimple, WifiHigh, WifiSlash } from '@phosphor-icons/react'
import { downloadStudentBundle, getOfflineBundle, getQueuedEvents, syncStudentWithServer } from '../lib/offlineStore'

export default function OfflineStudyPackCard({ studentId }) {
  const [bundle, setBundle] = useState(null)
  const [pending, setPending] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [online, setOnline] = useState(navigator.onLine)
  const refresh = async () => {
    const [cached, queued] = await Promise.all([getOfflineBundle(studentId), getQueuedEvents(studentId)])
    setBundle(cached)
    setPending(queued.length)
  }
  useEffect(() => {
    refresh()
    const update = () => { setOnline(navigator.onLine); refresh() }
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update) }
  }, [studentId])

  const download = async () => {
    setBusy(true); setMessage('')
    try {
      const saved = await downloadStudentBundle(studentId)
      await refresh()
      const n = (saved.quizzes?.length || 0) + (saved.materials?.length || 0) + (saved.class_notes?.length || 0) + (saved.scanned_pages?.length || 0) + (saved.flashcards?.length || 0) + (saved.daily_practice?.questions?.length ? 1 : 0)
      setMessage(`Saved this study pack to your device${n ? ` (${n} learning items)` : ''}.`)
    } catch (error) { setMessage(error.message || 'Could not save the study pack.') }
    finally { setBusy(false) }
  }
  const sync = async () => {
    setBusy(true); setMessage('')
    try {
      const result = await syncStudentWithServer(studentId)
      await refresh()
      setMessage(`${result?.synced_count || 0} offline activities synced${result?.failed_ids?.length ? `; ${result.failed_ids.length} need another try` : '.'}`)
    } catch (_) { setMessage('Sync could not reach the classroom server. Your work is still saved on this device.') }
    finally { setBusy(false) }
  }
  return (
    <section className="surface-card" style={{ padding: 18, display: 'grid', gap: 12 }} aria-label="Offline study and sync">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span style={{ color: online ? 'var(--success)' : 'var(--accent)' }}>{online ? <WifiHigh size={21} weight="duotone" /> : <WifiSlash size={21} weight="duotone" />}</span><div style={{ flex: 1 }}><strong>Study anywhere</strong><div style={{ fontSize: '.82rem', color: 'var(--text-muted)' }}>{online ? 'Download lessons before leaving Wi‑Fi.' : 'You are offline. Saved lessons stay available.'}</div></div></div>
      <div style={{ color: 'var(--text-muted)', fontSize: '.82rem' }}>{bundle?.cached_at ? `Study pack saved ${new Date(bundle.cached_at).toLocaleString()}` : 'No study pack saved on this device yet.'} · {pending} item{pending === 1 ? '' : 's'} waiting to sync</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button type="button" className="pill-button primary" onClick={download} disabled={busy || !online}><DownloadSimple size={17} />{busy ? 'Please wait…' : bundle ? 'Update offline pack' : 'Download offline pack'}</button><button type="button" className="pill-button" onClick={sync} disabled={busy || !online || !pending}><ArrowClockwise size={17} />Sync now</button></div>
      {message && <div role="status" style={{ display: 'flex', gap: 6, alignItems: 'center', color: 'var(--text-muted)', fontSize: '.82rem' }}><CheckCircle size={16} color="var(--success)" />{message}</div>}
    </section>
  )
}
