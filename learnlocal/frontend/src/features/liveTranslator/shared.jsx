import FormattedText, { normalizeOutputText } from '../../components/FormattedText'
import Spinner from '../../components/Spinner'

export const C = {
  primary: 'var(--accent)',
  primaryLight: 'var(--surface-selected)',
  surface: 'var(--surface)',
  surfaceAlt: 'var(--surface-card)',
  border: 'var(--border)',
  textPrimary: 'var(--text-1)',
  textSecondary: 'var(--text-2)',
  danger: 'var(--accent)',
  dangerLight: 'var(--surface-selected)',
  green: 'var(--success)',
}

// ── Markdown renderer (subset) ─────────────────────────────────
export function renderMarkdown(text) {
  if (!text) return null
  return <FormattedText text={text} fontSize={15} headingSize={16} color={C.textPrimary} />
}

export function cleanOutput(value) {
  return normalizeOutputText(value || '')
}

export function cleanChunkOutput(chunk) {
  const next = { ...(chunk || {}) }
  if (typeof next.translated === 'string') next.translated = cleanOutput(next.translated)
  if (typeof next.text === 'string') next.text = cleanOutput(next.text)
  return next
}

export function langName(languages, code) {
  return languages.find(l => l.code === code)?.name || code
}

// ── Pulsing dot indicator ──────────────────────────────────────
export function TypingDots() {
  return (
    <div style={{ display: 'flex', padding: 'var(--space-2) 0', alignItems: 'center' }}>
      <Spinner size={18} color={C.primary} />
    </div>
  )
}

