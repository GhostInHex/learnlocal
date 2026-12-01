export const TOOL_LABELS = {
  detect_language: 'Listening for your language...',
  retrieve_curriculum: 'Finding the right lesson for you...',
  generate_quiz: 'Putting together a few questions...',
  update_progress: 'Marking how far you have come...',
}

export function encouragement(score) {
  if (score === 1) return 'Every single one - that is wonderful work!'
  if (score >= 0.75) return 'Really strong work. You should feel proud of that.'
  if (score >= 0.5) return 'You are getting there. A little more practice will help it stick.'
  return 'Good try. Let us go through it once more, together.'
}

export function sessionDateLabel(value) {
  if (!value) return 'Earlier chat'
  try {
    return new Date(value).toLocaleString()
  } catch (_) {
    return value
  }
}

export function previewText(value) {
  return String(value || 'A chat with your tutor')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
}
