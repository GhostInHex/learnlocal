import { useEffect, useRef } from 'react'
import { ArrowUpRight, PhoneOff, X } from 'lucide-react'
import { PersonaAvatarIcon } from '../utils/personaIcons'
import { Button } from './ui/button'
import { Card } from './ui/card'

export default function PersonaVoiceChat({ callData, onClose }) {
  const { call_url, persona } = callData
  const windowRef = useRef(null)

  // Open the call in a new tab immediately on mount
  useEffect(() => {
    windowRef.current = window.open(call_url, '_blank', 'noopener,noreferrer')
    return () => {
      // Try to close the tab when the widget is dismissed
      try { windowRef.current?.close() } catch (_) {}
    }
  }, [call_url])

  return (
    <Card className="fixed bottom-6 right-6 z-[1001] flex w-[300px] flex-col overflow-hidden rounded-[20px] p-0 shadow-[0_16px_48px_rgba(0,0,0,0.4)]">
      {/* Header */}
      <div className="flex shrink-0 items-center gap-2.5 border-b bg-muted px-3.5 py-3">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
          style={{ background: persona.color || 'hsl(var(--primary))' }}
        >
          <PersonaAvatarIcon iconKey={persona.icon} size={18} color="#fff" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[0.92rem] font-bold">{persona.name}</div>
          <div className="text-xs text-muted-foreground">Study buddy · here with you now</div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Hang up"
          className="h-8 w-8 text-muted-foreground"
        >
          <X className="h-[18px] w-[18px]" />
        </Button>
      </div>

      {/* Call launched notice */}
      <div
        className="flex flex-col items-center justify-center gap-3.5 px-5 py-7"
        style={{ background: `${persona.color || '#b5542c'}1f` }}
      >
        <div
          className="flex h-16 w-16 items-center justify-center rounded-full text-white"
          style={{ background: persona.color || 'hsl(var(--primary))' }}
        >
          <PersonaAvatarIcon iconKey={persona.icon} size={30} color="#fff" />
        </div>
        <div className="text-center">
          <div className="mb-1 text-[0.95rem] font-bold">
            {persona.name} is here and ready when you are
          </div>
          <div className="text-xs leading-relaxed text-muted-foreground">
            Your chat is open in another tab. Pop back here once you wrap up.
          </div>
        </div>
        <Button asChild className="gap-1.5 rounded-full px-[18px] py-2 text-[0.84rem] font-semibold">
          <a href={call_url} target="_blank" rel="noopener noreferrer">
            <ArrowUpRight className="h-3.5 w-3.5" />
            Jump back to the tab
          </a>
        </Button>
      </div>

      {/* End call button */}
      <div className="flex shrink-0 items-center justify-center border-t bg-muted px-3.5 py-2.5">
        <Button
          type="button"
          onClick={onClose}
          className="gap-2 rounded-full bg-[#ef4444] px-5 py-2 text-[0.86rem] font-bold text-white hover:bg-[#dc2626]"
        >
          <PhoneOff className="h-4 w-4" />
          Hang up
        </Button>
      </div>
    </Card>
  )
}
