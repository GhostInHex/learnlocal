import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getHealth, getPerformanceDiagnostics } from '../api/client'

export default function DiagnosticsPanel() {
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 980)

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 980)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const { data: health } = useQuery({
    queryKey: ['system-health-diagnostics'],
    queryFn: getHealth,
    refetchInterval: 10000,
  })
  const { data: diagnostics } = useQuery({
    queryKey: ['performance-diagnostics'],
    queryFn: () => getPerformanceDiagnostics(80),
    refetchInterval: 5000,
  })

  const lanes = diagnostics?.scheduler?.lanes || health?.scheduler?.lanes || {}
  const recent = diagnostics?.recent || []
  const jobs = diagnostics?.jobs?.recent || health?.jobs?.recent || []
  const summary = diagnostics?.summary || {}
  const readiness = [
    ['Ollama', health?.ollama_ok],
    ['Database', health?.db_ok],
    ['ASR', health?.speech?.ready],
    ['TTS', health?.tts?.ready],
    ['Embeddings', health?.embedding?.ready],
  ]

  return (
    <main className="t5-diag">
      <div className="t5-diag-inner">
        <section className="t5-diag-head">
          <div>
            <h1 className="t5-diag-h1">System Health Check</h1>
            <p className="t5-diag-sub">
              How the local services are running, what is cached, and whether offline files are ready.
            </p>
          </div>
          <div className="t5-diag-readiness">
            {readiness.map(([label, ok]) => (
              <span key={label} className={`t5-ready ${ok ? 't5-ready-ok' : 't5-ready-bad'}`}>
                {label}: {ok ? 'Ready' : 'Needs attention'}
              </span>
            ))}
          </div>
        </section>

        <section className="t5-diag-metrics">
          <MetricTile label="AI Requests (Recent)" value={summary.recent_count ?? 0} />
          <MetricTile label="Requests Running Now" value={summary.active_count ?? 0} />
          <MetricTile label="P50 Latency" value={summary.p50_latency_ms ? `${summary.p50_latency_ms} ms` : '--'} />
          <MetricTile label="P95 Latency" value={summary.p95_latency_ms ? `${summary.p95_latency_ms} ms` : '--'} />
        </section>

        <section className="t5-diag-lanes">
          {Object.entries(lanes).map(([lane, data]) => (
            <div key={lane} className="t5-panel">
              <h2 className="t5-panel-title">{lane.replaceAll('_', ' ')}</h2>
              <div className="t5-panel-row"><span>Active</span><strong>{data.active ?? 0}/{data.limit ?? 1}</strong></div>
              <div className="t5-panel-row"><span>Completed</span><strong>{data.completed ?? 0}</strong></div>
              <div className="t5-panel-row"><span>Timed out</span><strong>{data.timed_out ?? 0}</strong></div>
              <div className="t5-panel-row"><span>Timeout limit</span><strong>{data.timeout_seconds ?? '--'}s</strong></div>
            </div>
          ))}
        </section>

        <section className="t5-panel">
          <h2 className="t5-panel-title">Recent AI Activity</h2>
          {isMobile ? (
            <div className="t5-diag-cards">
              {recent.slice(0, 12).map(event => (
                <div key={event.trace_id} className="t5-diag-card">
                  <div className="t5-diag-card-head">
                    <strong className="t5-diag-card-name">{event.feature}</strong>
                    <span className="t5-diag-card-status">{event.status}</span>
                  </div>
                  <div className="t5-diag-card-grid">
                    <div>Lane: <strong className="t5-diag-strong">{event.lane}</strong></div>
                    <div>Cache: <strong className="t5-diag-strong">{event.cache_status}</strong></div>
                    <div>TTFE: <strong className="t5-diag-strong">{event.time_to_first_event_ms ?? '--'}</strong></div>
                    <div>Latency: <strong className="t5-diag-strong">{event.total_latency_ms ?? '--'}</strong></div>
                    <div>Input: <strong className="t5-diag-strong">{event.input_size}</strong></div>
                    <div>Output: <strong className="t5-diag-strong">{event.output_size}</strong></div>
                  </div>
                </div>
              ))}
              {recent.length === 0 && <div className="t5-diag-empty">No AI activity recorded yet.</div>}
            </div>
          ) : (
            <div className="t5-diag-scroll">
              <table className="t5-dtable">
              <thead>
                <tr>
                  {['Feature', 'Lane', 'Cache', 'TTFE', 'Latency', 'Input', 'Output', 'Status'].map(h => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recent.slice(0, 18).map(event => (
                  <tr key={event.trace_id}>
                    <td>{event.feature}</td>
                    <td>{event.lane}</td>
                    <td>{event.cache_status}</td>
                    <td>{event.time_to_first_event_ms ?? '--'}</td>
                    <td>{event.total_latency_ms ?? '--'}</td>
                    <td>{event.input_size}</td>
                    <td>{event.output_size}</td>
                    <td>{event.status}</td>
                  </tr>
                ))}
                {recent.length === 0 && (
                  <tr><td className="t5-dtable-center" colSpan={8}>No AI activity recorded yet.</td></tr>
                )}
              </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="t5-panel">
          <h2 className="t5-panel-title">Work Running in the Background</h2>
          <div className="t5-diag-jobs">
            {jobs.slice(0, 12).map(job => (
              <div key={job.id} className="t5-job">
                <span className="t5-job-name">{job.name}</span>
                <span className="t5-job-meta">{job.status} | {job.progress}%</span>
              </div>
            ))}
            {jobs.length === 0 && <span className="t5-diag-note">No background jobs to show yet.</span>}
          </div>
        </section>
      </div>
    </main>
  )
}

function MetricTile({ label, value }) {
  return (
    <div className="t5-panel">
      <div className="t5-metric-label">{label}</div>
      <div className="t5-metric-value">{value}</div>
    </div>
  )
}


