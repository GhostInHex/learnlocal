import { useEffect, useRef, useState } from 'react'
import { getNetworkMode, setNetworkMode } from '../api/client'
import { cn } from '../lib/utils'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { RadioGroup, RadioGroupItem } from './ui/radio-group'
import { Label } from './ui/label'

const POLL_MS = 30000

function readDisplay(status) {
  if (!status) return { label: 'Checking connection…', dot: 'hsl(var(--border))', pulse: false }
  const network = status?.network || {}
  if (network.use_26b) {
    return {
      label: 'Connected',
      dot: '#2e7d32',
      pulse: true,
    }
  }
  if (network.connected) {
    return {
      label: 'Learning offline',
      dot: 'hsl(var(--primary))',
      pulse: false,
    }
  }
  return {
    label: 'Offline for now',
    dot: 'rgba(255,255,255,0.72)',
    pulse: false,
  }
}

export default function NetworkStatusPill({
  variant = 'fixed-center',
  fullWidth = false,
  dropdownAlign = 'center',
  style,
}) {
  const [status, setStatus] = useState(null)
  const [open, setOpen] = useState(false)
  const [selectedMode, setSelectedMode] = useState('auto')
  const [toast, setToast] = useState('')
  const rootRef = useRef(null)
  const toastTimerRef = useRef(null)

  async function refreshStatus() {
    try {
      const data = await getNetworkMode()
      setStatus(data)
      setSelectedMode(data.mode || 'auto')
    } catch (_) {
      setStatus({ mode: 'auto', network: { connected: false, latency_ms: null, use_26b: false } })
    }
  }

  function showToast(message) {
    setToast(message)
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(''), 3000)
  }

  async function applyMode() {
    try {
      const data = await setNetworkMode(selectedMode)
      setStatus(data)
      setOpen(false)
      showToast(selectedMode === 'offline' ? 'Staying on this device now' : 'Choosing the best connection for you')
    } catch (_) {
      showToast('That did not go through - nothing changed')
    }
  }

  useEffect(() => {
    refreshStatus()
    const interval = setInterval(refreshStatus, POLL_MS)
    const onModelSwitch = () => {
      showToast('Now helping you from this device')
      refreshStatus()
    }
    const onPointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false)
    }
    window.addEventListener('learnlocal:model-switch', onModelSwitch)
    window.addEventListener('pointerdown', onPointerDown)
    return () => {
      clearInterval(interval)
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
      window.removeEventListener('learnlocal:model-switch', onModelSwitch)
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [])

  const display = readDisplay(status)
  const fixed = variant === 'fixed-center'
  const dropdownPosition = dropdownAlign === 'left'
    ? 'left-0'
    : dropdownAlign === 'right'
      ? 'right-0'
      : 'left-1/2 -translate-x-1/2'

  return (
    <div
      ref={rootRef}
      style={style}
      className={cn(
        fixed ? 'fixed left-1/2 top-4 z-[500] -translate-x-1/2' : 'relative z-[30]',
        fullWidth ? 'block w-full' : 'inline-flex'
      )}
    >
      <style>{`
        @keyframes learnlocal-network-pulse {
          0% { box-shadow: 0 0 0 0 rgba(46, 125, 50, 0.35); }
          70% { box-shadow: 0 0 0 7px rgba(46, 125, 50, 0); }
          100% { box-shadow: 0 0 0 0 rgba(46, 125, 50, 0); }
        }
      `}</style>
      <Button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        variant={fullWidth ? 'secondary' : 'default'}
        className={cn(
          'h-7 gap-2 rounded-[14px] px-3 text-xs font-bold shadow-md',
          fullWidth && 'h-[46px] w-full rounded-[14px] px-3.5 text-[0.92rem] shadow-none'
        )}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span
          aria-hidden="true"
          className="h-2 w-2 rounded-full border border-white/55"
          style={{
            background: display.dot,
            animation: display.pulse ? 'learnlocal-network-pulse 1.6s infinite' : 'none',
          }}
        />
        {display.label}
      </Button>

      {open && (
        <div
          role="menu"
          className={cn(
            'absolute top-[calc(100%+8px)] w-[200px] rounded-lg border bg-card p-3 text-card-foreground shadow-xl',
            fullWidth && 'w-full rounded-[14px]',
            dropdownPosition
          )}
        >
          <RadioGroup value={selectedMode} onValueChange={setSelectedMode} className="mb-3 grid gap-2.5">
            <div className="flex items-center gap-2 text-[13px]">
              <RadioGroupItem value="auto" id="net-auto" />
              <Label htmlFor="net-auto">Choose for me</Label>
            </div>
            <div className="flex items-center gap-2 text-[13px]">
              <RadioGroupItem value="offline" id="net-offline" />
              <Label htmlFor="net-offline">Stay offline</Label>
            </div>
          </RadioGroup>
          <Button type="button" onClick={applyMode} className="w-full rounded-lg">
            Use this setting
          </Button>
        </div>
      )}

      {toast && (
        <Badge
          role="status"
          variant="secondary"
          className={cn(
            'absolute min-w-[180px] px-3 py-2 text-xs font-semibold text-primary shadow-xl',
            fullWidth && 'w-full',
            open ? 'top-[162px]' : 'top-[calc(100%+8px)]',
            dropdownAlign === 'left' ? 'left-0' : dropdownAlign === 'right' ? 'right-0' : 'left-1/2 -translate-x-1/2'
          )}
        >
          {toast}
        </Badge>
      )}
    </div>
  )
}
