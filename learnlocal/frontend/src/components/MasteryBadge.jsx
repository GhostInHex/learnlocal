import { Badge } from './ui/badge'
import { cn } from '../lib/utils'

const LEVEL_CLASSES = {
  beginner: 'border-transparent bg-[#1e3a5f] text-[#60a5fa] hover:bg-[#1e3a5f]/80',
  intermediate: 'border-transparent bg-[#3b2e0a] text-[#fbbf24] hover:bg-[#3b2e0a]/80',
  advanced: 'border-transparent bg-[#14532d] text-[#4ade80] hover:bg-[#14532d]/80',
}

export default function MasteryBadge({ level }) {
  if (!level || !LEVEL_CLASSES[level]) return null
  return (
    <Badge className={cn('px-2.5 py-0.5 text-xs font-semibold capitalize', LEVEL_CLASSES[level])}>
      {level}
    </Badge>
  )
}
