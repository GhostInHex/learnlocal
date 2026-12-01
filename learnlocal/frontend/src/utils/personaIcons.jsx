import { BookOpenText, Flame, Flower2, Leaf, Sparkles, Star, Target } from 'lucide-react'

export const PERSONA_ICON_KEYS = ['flower', 'star', 'leaf', 'book', 'fire', 'target']

const PERSONA_ICON_MAP = {
  flower: Flower2,
  star: Star,
  leaf: Leaf,
  book: BookOpenText,
  fire: Flame,
  target: Target,
}

export function PersonaAvatarIcon({ iconKey, size = 24, color = 'currentColor' }) {
  const Icon = PERSONA_ICON_MAP[iconKey] || Sparkles

  return <Icon size={size} color={color} />
}
