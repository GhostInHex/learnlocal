import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getSubjects } from '../api/client'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { cn } from '../lib/utils'

export default function SubjectComboInput({ value, onChange, required, error }) {
  const { data: subjects = [] } = useQuery({ queryKey: ['subjects'], queryFn: getSubjects })
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState(value || '')
  const [pendingSubject, setPendingSubject] = useState('')
  const ref = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    if (document.activeElement !== inputRef.current) setFilter(value || '')
    if (value) setPendingSubject('')
  }, [value])

  useEffect(() => {
    if (!open) return
    const handler = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const trimmed = filter.trim()
  const committed = String(value || '').trim()
  const filtered = subjects.filter(s => s.toLowerCase().includes(filter.toLowerCase()))
  const matchesExisting = !!trimmed && subjects.some(s => s.toLowerCase() === trimmed.toLowerCase())
  const isCommitted = !!trimmed && trimmed.toLowerCase() === committed.toLowerCase()
  const showAddPrompt = !!trimmed && !matchesExisting && !isCommitted
  const awaitingConfirm = showAddPrompt && pendingSubject.toLowerCase() === trimmed.toLowerCase()

  function select(val) {
    const clean = String(val || '').trim()
    onChange(clean)
    setFilter(clean)
    setPendingSubject('')
    setOpen(false)
  }

  function requestAdd(e) {
    e?.preventDefault()
    e?.stopPropagation()
    if (!trimmed) return
    setPendingSubject(trimmed)
    setOpen(false)
  }

  function confirmNew(e) {
    e?.preventDefault()
    e?.stopPropagation()
    const clean = (pendingSubject || trimmed).trim()
    if (clean) select(clean)
  }

  function cancelNew(e) {
    e?.preventDefault()
    e?.stopPropagation()
    setPendingSubject('')
    inputRef.current?.focus()
  }

  function handleDraftChange(next) {
    setFilter(next)
    setOpen(true)

    const clean = next.trim()
    if (pendingSubject && clean.toLowerCase() !== pendingSubject.toLowerCase()) {
      setPendingSubject('')
    }

    if (!clean) {
      onChange('')
      return
    }

    if (committed && clean.toLowerCase() !== committed.toLowerCase()) {
      onChange('')
    }
  }

  return (
    <div ref={ref} className="relative">
      <Input
        ref={inputRef}
        value={filter}
        onChange={e => handleDraftChange(e.target.value)}
        onFocus={() => setOpen(true)}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault()
            if (awaitingConfirm) confirmNew(e)
            else if (showAddPrompt) requestAdd(e)
            else if (filtered.length > 0) select(filtered[0])
          }
          if (e.key === 'Escape') {
            setPendingSubject('')
            setOpen(false)
          }
        }}
        placeholder="Try 'Mathematics'"
        aria-required={required ? 'true' : undefined}
        className={cn('bg-card text-[0.9rem]', error && 'border-orange-400')}
        autoComplete="off"
      />

      {error && <div className="mt-1 text-xs text-orange-400">{error}</div>}

      {open && filtered.length > 0 && (
        <div className="z-50 mt-1 max-h-[200px] overflow-y-auto rounded-[var(--radius-md)] border bg-card shadow-[0_4px_12px_rgba(0,0,0,0.1)]">
          {filtered.map(s => (
            <button
              key={s}
              type="button"
              onMouseDown={e => { e.preventDefault(); select(s) }}
              className={cn(
                'w-full cursor-pointer border-0 bg-transparent px-3 py-2 text-left text-[0.9rem] text-foreground hover:bg-muted',
                s === value && 'bg-muted'
              )}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {showAddPrompt && (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border bg-muted px-2.5 py-2 text-[0.82rem] text-foreground">
          <span>
            {awaitingConfirm
              ? `Shall we add "${pendingSubject}" to your subjects?`
              : `New subject "${trimmed}" - add it to the list?`}
          </span>
          <span className="ml-auto inline-flex gap-1.5">
            {awaitingConfirm && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onMouseDown={cancelNew}
                onClick={cancelNew}
                className="h-8 shrink-0 px-2.5 text-[0.8rem] font-semibold"
              >
                Not yet
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onMouseDown={awaitingConfirm ? confirmNew : requestAdd}
              onClick={awaitingConfirm ? confirmNew : requestAdd}
              className="h-8 shrink-0 px-2.5 text-[0.8rem] font-semibold"
            >
              {awaitingConfirm ? 'Yes, add it' : 'Add it'}
            </Button>
          </span>
        </div>
      )}
    </div>
  )
}
