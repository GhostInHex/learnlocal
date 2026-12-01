import { useEffect, useRef, useState } from 'react'
import { Users, X, AudioWaveform } from 'lucide-react'
import { getPersonas } from '../api/client'
import { PERSONA_ICON_KEYS, PersonaAvatarIcon } from '../utils/personaIcons'
import { Button } from './ui/button'
import { Card, CardContent } from './ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { cn } from '../lib/utils'

export default function PersonaPickerPopup({ onSelect, onDismiss }) {
  const [personas, setPersonas] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getPersonas()
      .then(d => setPersonas(d.personas || []))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onDismiss() }}>
      <DialogContent className="w-full max-w-[520px] p-6 pt-5">
        <DialogHeader>
          <div className="mb-1.5 flex items-center gap-2.5">
            <AudioWaveform className="h-6 w-6 text-primary" />
            <DialogTitle className="text-[1.12rem] font-extrabold">Chat with a study buddy</DialogTitle>
          </div>
          <DialogDescription className="text-[0.88rem] leading-relaxed">
            Pick a buddy to talk things through with. They listen, walk through ideas with you, and speak your language.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center p-8 text-muted-foreground">
            Finding your buddies…
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2.5">
            {personas.map((p, i) => (
              <PersonaCard
                key={p.id}
                persona={p}
                fallbackIconKey={PERSONA_ICON_KEYS[i] || 'flower'}
                onSelect={() => onSelect(p)}
              />
            ))}
          </div>
        )}

        <div className="mt-1 flex items-center gap-2 rounded-xl border bg-muted p-2.5 px-3.5 text-[0.82rem] text-muted-foreground">
          <Users className="h-4 w-4 shrink-0" />
          <span>What you share here stays between you and your buddy.</span>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function PersonaCard({ persona, fallbackIconKey, onSelect }) {
  const [hovered, setHovered] = useState(false)

  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        'flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 px-3 py-4 text-center transition-all',
        hovered ? 'border-primary bg-accent' : 'border-border bg-muted'
      )}
    >
      <div
        className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full text-white"
        style={{ background: persona.color || 'hsl(var(--primary))' }}
      >
        <PersonaAvatarIcon iconKey={persona.icon || fallbackIconKey} size={24} color="#fff" />
      </div>
      <div className="text-[0.92rem] font-bold text-foreground">
        {persona.name}
      </div>
      <div className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">
        {persona.style}
      </div>
    </button>
  )
}
