export default function CountdownRing({ seconds, total }) {
  const radius = 45
  const circumference = 2 * Math.PI * radius
  const progress = seconds / total
  const offset = circumference * (1 - progress)
  const color = seconds > 15 ? 'var(--hue-1-mark)' : seconds > 10 ? 'var(--hue-2-mark)' : seconds > 5 ? 'var(--hue-5-mark)' : 'var(--fail-mark)'

  return (
    <div className="lqp-ring-wrap">
      <svg width={140} height={140} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={70} cy={70} r={radius} fill="none" stroke="var(--border)" strokeWidth={6} opacity={0.3} />
        <circle
          cx={70} cy={70} r={radius}
          fill="none"
          stroke={color}
          strokeWidth={6}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 1s linear, stroke 0.3s', filter: `drop-shadow(0 0 8px ${color}60)` }}
        />
      </svg>
      <div className="lqp-ring-center">
        <div style={{ fontSize: '2.2rem', fontWeight: 500, color, textShadow: `0 0 12px ${color}40` }}>
          {seconds}
        </div>
        <div style={{ fontSize: 'var(--type-label-sm)', fontWeight: 500, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          seconds left
        </div>
      </div>
    </div>
  )
}
