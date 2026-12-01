import { useEffect, useState } from 'react'
import { ArrowUpRight, X } from 'lucide-react'
import { getMaterialFileUrl } from '../api/client'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { cn } from '../lib/utils'

function fileExt(path) {
  return (path || '').split('.').pop().toLowerCase()
}

function fileLabel(path) {
  const ext = fileExt(path)
  if (ext === 'pdf') return { label: 'PDF', bg: '#f6e2d3', color: '#9a4523', border: '#dfae8f' }
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return { label: 'Picture', bg: '#e6ecd9', color: '#4f7d4a', border: '#b3c69c' }
  return { label: 'Document', bg: '#e6ecd9', color: '#4f7d4a', border: '#b3c69c' }
}

function TypeBadge({ path }) {
  const { label, bg, color, border } = fileLabel(path)
  return (
    <Badge
      variant="outline"
      className="shrink-0 rounded-[var(--radius-sm)] text-[0.7rem] font-bold"
      style={{ background: bg, color, borderColor: border }}
    >
      {label}
    </Badge>
  )
}

export default function MaterialViewer({ material, onClose }) {
  const [txt, setTxt] = useState(null)
  const url = getMaterialFileUrl(material.id)
  const ext = fileExt(material.file_path)
  const isPdf = ext === 'pdf'
  const isImg = ['png', 'jpg', 'jpeg', 'webp'].includes(ext)
  const isTxt = ext === 'txt'

  useEffect(() => {
    let active = true
    setTxt(null)
    if (!isTxt) return () => { active = false }
    fetch(url)
      .then((r) => r.text())
      .then((text) => { if (active) setTxt(text) })
      .catch(() => { if (active) setTxt('We could not open this file just now. Please try again in a moment.') })
    return () => { active = false }
  }, [isTxt, url])

  return (
    <div className="fixed inset-0 z-[1000] flex flex-col bg-black/95">
      <div className="flex flex-wrap items-center gap-3 border-b bg-card px-4 py-3">
        <Button type="button" variant="outline" size="sm" onClick={onClose} className="gap-1.5 rounded-[var(--radius-md)] text-[0.88rem] text-muted-foreground">
          <X className="h-3.5 w-3.5" />
          <span>Back</span>
        </Button>
        <span className="min-w-0 flex-[1_1_180px] truncate whitespace-nowrap font-bold">{material.title}</span>
        <TypeBadge path={material.file_path} />
        <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-[var(--radius-md)] text-[0.82rem] text-muted-foreground">
          <a href={url} target="_blank" rel="noreferrer">
            <ArrowUpRight className="h-3.5 w-3.5" />
            <span>Open separately</span>
          </a>
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        {isPdf && <iframe src={url} className="h-full w-full border-0" title={material.title} />}
        {isImg && (
          <div className="flex h-full items-start justify-center overflow-auto p-6">
            <img src={url} alt={material.title} className="max-w-full rounded-[var(--radius-lg)]" />
          </div>
        )}
        {isTxt && (
          <div className="h-full overflow-auto p-6">
            <pre className="mx-auto max-w-[760px] whitespace-pre-wrap font-inherit text-[0.95rem] leading-[1.7] text-foreground">{txt ?? 'Opening your file…'}</pre>
          </div>
        )}
      </div>
    </div>
  )
}
