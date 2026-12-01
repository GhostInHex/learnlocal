const LEVEL_STYLES = {
  beginner: { background: 'var(--hue-3-wash)', color: 'var(--hue-3-label)', border: '1px solid', borderColor: 'var(--hue-3-line)' },
  intermediate: { background: 'var(--warn-wash)', color: 'var(--warn-text)', border: '1px solid', borderColor: 'var(--warn-line)' },
  advanced: { background: 'var(--hue-5-wash)', color: 'var(--hue-5-label)', border: '1px solid', borderColor: 'var(--hue-5-line)' },
}

export default function MasteryBadge({ level }) {
  if (!level || !LEVEL_STYLES[level]) return null
  return (
    <span style={{
      ...LEVEL_STYLES[level],
      padding: '2px 10px',
      borderRadius: 'var(--radius-sm)',
      fontSize: '0.75rem',
      fontWeight: 600,
      textTransform: 'capitalize',
      display: 'inline-block',
    }}>
      {level}
    </span>
  )
}
