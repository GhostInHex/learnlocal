import FormattedText from '../../components/FormattedText'
import Spinner from '../../components/Spinner'

export const C = {
  primary: 'var(--accent)',
  primaryLight: 'var(--surface-selected)',
  surface: 'var(--surface)',
  surfaceAlt: 'var(--surface-card)',
  border: 'var(--border)',
  textPrimary: 'var(--text-1)',
  textSecondary: 'var(--text-2)',
  accentGreen: 'var(--success)',
  hover: 'var(--surface-card)',
  danger: 'var(--accent)',
  warningSurface: 'var(--surface-selected)',
}

export function cleanMarkdownText(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/^```[a-zA-Z]*\s*$/gm, '')
    .replace(/^```\s*$/gm, '')
    .replace(/`/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd()
}

export function renderInlineMarkdown(text) {
  const cleaned = String(text || '').replace(/_{2}(.+?)_{2}/g, '**$1**')
  const parts = cleaned.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2).replace(/\*/g, '')}</strong>
    }
    return <span key={i}>{part.replace(/\*/g, '')}</span>
  })
}

export function renderMarkdown(text, opts = {}) {
  if (!text) return null
  return <FormattedText text={text} {...opts} color={C.textPrimary} />
}

export function langName(languages, code) {
  return languages.find(l => l.code === code)?.name || code
}

export function sessionDateLabel(value) {
  if (!value) return 'Saved earlier'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Saved earlier'
  return date.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function sessionPreview(session) {
  return (session.translated_preview || session.tutor_preview || session.preview || 'Learning material in your language')
    .replace(/\s+/g, ' ')
    .trim()
}

export function SkeletonLines() {
  return (
    <div className="tl-skeleton">
      {['100%', '85%', '95%', '60%'].map((w, i) => (
        <div key={i} className="tl-skeleton-line" style={{ height: i % 2 === 0 ? 16 : 12, width: w }} />
      ))}
    </div>
  )
}

