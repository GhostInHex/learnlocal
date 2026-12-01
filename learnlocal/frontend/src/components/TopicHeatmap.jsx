import { useState } from 'react'
import { cn } from '../lib/utils'

function masteryColor(value) {
  if (value === null || value === undefined) return 'var(--color-border)'
  if (value < 0.45) return '#7f1d1d'
  if (value < 0.75) return '#78350f'
  return '#14532d'
}

function masteryLevel(value) {
  if (value === null || value === undefined) return 'nothing yet'
  if (value < 0.45) return 'just starting'
  if (value < 0.75) return 'building confidence'
  return 'going strong'
}

export default function TopicHeatmap({ students }) {
  const [tooltip, setTooltip] = useState(null)

  // Collect all unique topics
  const topicSet = new Set()
  for (const s of students) {
    for (const m of s.mastery_summary || []) {
      topicSet.add(m.topic)
    }
  }
  const topics = Array.from(topicSet).sort()

  if (topics.length === 0) {
    return (
      <p className="text-[0.9rem] text-muted-foreground">
        Topic progress will appear here once learners get started.
      </p>
    )
  }

  // Build lookup: studentId → topic → masteryValue
  const lookup = {}
  for (const s of students) {
    lookup[s.id] = {}
    for (const m of s.mastery_summary || []) {
      lookup[s.id][m.topic] = m
    }
  }

  const CELL = 24
  const NAME_WIDTH = 100
  const HEADER_HEIGHT = 80

  return (
    <div className="relative overflow-x-auto">
      <div
        className="inline-block"
        style={{ minWidth: NAME_WIDTH + topics.length * (CELL + 4) }}
      >
        {/* Topic headers */}
        <div className="flex" style={{ marginLeft: NAME_WIDTH }}>
          {topics.map(topic => (
            <div
              key={topic}
              className="flex items-end justify-center pb-1"
              style={{ width: CELL, marginRight: 4, height: HEADER_HEIGHT }}
            >
              <span
                className="block max-w-[72px] overflow-hidden text-ellipsis whitespace-nowrap text-[0.7rem] text-muted-foreground"
                style={{ transform: 'rotate(-45deg)', transformOrigin: 'bottom center' }}
              >
                {topic.slice(0, 10)}
              </span>
            </div>
          ))}
        </div>

        {/* Rows */}
        {students.map(s => (
          <div key={s.id} className="mb-1 flex items-center">
            <span
              className="shrink-0 overflow-hidden text-ellipsis whitespace-nowrap pr-2 text-[0.8rem] text-muted-foreground"
              style={{ width: NAME_WIDTH }}
            >
              {s.name.slice(0, 12)}
            </span>
            {topics.map(topic => {
              const entry = lookup[s.id]?.[topic]
              const val = entry?.mastery ?? null
              return (
                <div
                  key={topic}
                  onMouseEnter={e => setTooltip({
                    x: e.clientX, y: e.clientY,
                    text: `${s.name} - ${topic}: ${val !== null ? Math.round(val * 100) + '%' : 'nothing recorded yet'} (${masteryLevel(val)})`
                  })}
                  onMouseLeave={() => setTooltip(null)}
                  onClick={e => setTooltip(
                    tooltip ? null : {
                      x: e.clientX, y: e.clientY,
                      text: `${s.name} - ${topic}: ${val !== null ? Math.round(val * 100) + '%' : 'nothing recorded yet'} (${masteryLevel(val)})`
                    }
                  )}
                  className="shrink-0 cursor-pointer rounded-[var(--radius-sm)]"
                  style={{
                    width: CELL,
                    height: CELL,
                    marginRight: 4,
                    background: masteryColor(val),
                  }}
                />
              )
            })}
          </div>
        ))}
      </div>

      {tooltip && (
        <div
          className={cn(
            'pointer-events-none fixed z-[100] max-w-[240px] rounded-[var(--radius-sm)] border px-2.5 py-1.5 text-[0.8rem] shadow-lg'
          )}
          style={{
            left: tooltip.x + 12,
            top: tooltip.y - 8,
            background: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
            color: 'var(--color-text)',
          }}
        >
          {tooltip.text}
        </div>
      )}
    </div>
  )
}
