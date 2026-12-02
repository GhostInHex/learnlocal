import { useQuery } from '@tanstack/react-query'
import { getObservabilitySummary } from '../api/client'

function MetricTile({ label, value, hint }) {
  return (
    <div className="t5-panel">
      <div className="t5-metric-label">{label}</div>
      <div className="t5-metric-value">{value}</div>
      {hint && <div className="t5-diag-note">{hint}</div>}
    </div>
  )
}

function TrafficChart({ series }) {
  const width = 560
  const height = 120
  const pad = 8
  const max = Math.max(1, ...series.map(p => p.total))
  const n = series.length
  const step = (width - pad * 2) / Math.max(1, n - 1)
  const pts = series.map((p, i) => {
    const x = pad + i * step
    const y = height - pad - (p.total / max) * (height - pad * 2)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Requests per minute">
      <polyline points={pts} fill="none" stroke="var(--color-primary)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {series.map((p, i) => {
        if (p.errors === 0) return null
        const x = pad + i * step
        const y = height - pad - (p.total / max) * (height - pad * 2)
        return <circle key={p.minute} cx={x} cy={y} r="4" fill="var(--danger)" />
      })}
    </svg>
  )
}

export default function ObservabilityPanel() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['observability-summary'],
    queryFn: getObservabilitySummary,
    refetchInterval: 2000,
  })

  const perMinute = data?.per_minute || []
  const routes = data?.routes || []
  const recent = data?.recent || []

  return (
    <main className="t5-diag">
      <div className="t5-diag-inner">
        <section className="t5-diag-head">
          <div>
            <h1 className="t5-diag-h1">Observability</h1>
            <p className="t5-diag-sub">
              Live request traffic, errors, latency and connected devices. Refreshes every 2 seconds.
            </p>
          </div>
          <span className={`t5-ready ${isError ? 't5-ready-bad' : 't5-ready-ok'}`}>
            {isError ? 'Feed unreachable' : isLoading ? 'Connecting…' : 'Live'}
          </span>
        </section>

        <section className="t5-diag-metrics">
          <MetricTile label="Requests / min" value={data?.requests_per_minute ?? '--'} />
          <MetricTile label="Total Requests" value={data?.total_requests ?? '--'} />
          <MetricTile
            label="Error Rate"
            value={data ? `${(data.error_rate * 100).toFixed(1)}% (${data.error_count})` : '--'}
            hint="failed requests ÷ total"
          />
          <MetricTile label="Avg Latency" value={data?.avg_latency_ms != null ? `${data.avg_latency_ms} ms` : '--'} />
          <MetricTile label="P95 Latency" value={data?.p95_latency_ms != null ? `${data.p95_latency_ms} ms` : '--'} />
          <MetricTile label="Active Devices" value={data?.active_devices ?? '--'} hint="seen in the last 5 min" />
        </section>

        <section className="t5-panel">
          <h2 className="t5-panel-title">Requests per minute (last 30 min, red dots mark errors)</h2>
          {perMinute.length > 0 ? <TrafficChart series={perMinute} /> : <div className="t5-diag-empty">No traffic recorded yet.</div>}
        </section>

        <section className="t5-panel">
          <h2 className="t5-panel-title">Traffic by Route</h2>
          <div className="t5-diag-scroll">
            <table className="t5-dtable">
              <thead>
                <tr>{['Route', 'Hits', 'Errors', 'Avg', 'P95'].map(h => <th key={h}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {routes.map(r => (
                  <tr key={r.route}>
                    <td>{r.route}</td>
                    <td>{r.hits}</td>
                    <td>{r.errors}</td>
                    <td>{r.avg_latency_ms} ms</td>
                    <td>{r.p95_latency_ms} ms</td>
                  </tr>
                ))}
                {routes.length === 0 && (
                  <tr><td className="t5-dtable-center" colSpan={5}>No requests recorded yet. Use the app and watch this table fill up.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="t5-panel">
          <h2 className="t5-panel-title">Live Activity</h2>
          <div className="t5-diag-scroll">
            <table className="t5-dtable">
              <thead>
                <tr>{['Method', 'Path', 'Status', 'Latency', 'Ago'].map(h => <th key={h}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {recent.map((e, i) => (
                  <tr key={`${e.method}-${e.path}-${i}`}>
                    <td>{e.method}</td>
                    <td>{e.path}</td>
                    <td>{e.status}</td>
                    <td>{e.latency_ms} ms</td>
                    <td>{e.seconds_ago}s</td>
                  </tr>
                ))}
                {recent.length === 0 && (
                  <tr><td className="t5-dtable-center" colSpan={5}>Waiting for the first request…</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  )
}
