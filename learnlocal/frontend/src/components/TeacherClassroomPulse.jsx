import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowClockwise, Bell, ChartBar, UsersThree, WarningCircle } from '@phosphor-icons/react'

function percent(value) { return Math.round((Number(value) || 0) * 100) }

export default function TeacherClassroomPulse({ students = [], heatmapData, loading, error, onRefresh }) {
  const navigate = useNavigate()
  const [filter, setFilter] = useState('all')
  const rows = useMemo(() => students.map((student) => {
    const mastery = (student.mastery_summary || []).map((item) => ({ ...item, value: percent(item.mastery) }))
    const weakest = mastery.reduce((low, item) => !low || item.value < low.value ? item : low, null)
    return { ...student, mastery, weakest }
  }).filter((student) => filter === 'all' || (filter === 'support' ? (student.alerts?.length || 0) > 0 || (student.weakest && student.weakest.value < 40) : (student.mastery_avg || 0) >= 0.75)), [students, filter])
  const supportCount = students.filter((student) => (student.alerts?.length || 0) > 0 || (student.mastery_summary || []).some((item) => percent(item.mastery) < 40)).length
  const topics = heatmapData?.topics || [...new Set(students.flatMap((student) => (student.mastery_summary || []).map((item) => item.topic)))].sort()
  return (
    <section style={{ maxWidth: 1050, margin: '0 auto', display: 'grid', gap: 18 }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <span style={{ width: 46, height: 46, borderRadius: 14, background: 'var(--accent-soft)', color: 'var(--accent)', display: 'grid', placeItems: 'center' }}><ChartBar size={25} weight="duotone" /></span>
        <div style={{ flex: 1 }}><h1 style={{ margin: 0, fontSize: '1.45rem' }}>Classroom Pulse</h1><p style={{ margin: '5px 0 0', color: 'var(--text-muted)' }}>A live view of learner activity and topic understanding.</p></div>
        <button type="button" className="pill-button" onClick={onRefresh}><ArrowClockwise size={17} />Refresh</button>
      </header>
      {error && <div role="alert" style={{ color: 'var(--danger, #b42318)' }}>{error}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        {[{ icon: <UsersThree size={21} />, value: students.length, label: 'Learners' }, { icon: <Bell size={21} />, value: supportCount, label: 'To check in on' }, { icon: <ChartBar size={21} />, value: topics.length, label: 'Topics with data' }].map((metric) => <div key={metric.label} className="surface-card" style={{ padding: 17, display: 'flex', gap: 12, alignItems: 'center' }}><span style={{ color: 'var(--accent)' }}>{metric.icon}</span><div><strong style={{ fontSize: '1.4rem' }}>{loading ? '—' : metric.value}</strong><div style={{ fontSize: '.82rem', color: 'var(--text-muted)' }}>{metric.label}</div></div></div>)}
      </div>
      <div className="surface-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><h2 style={{ fontSize: '1.05rem', margin: 0, flex: 1 }}>Learners and next steps</h2><select aria-label="Filter learners" value={filter} onChange={(event) => setFilter(event.target.value)} style={{ minHeight: 38, background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 9, padding: '0 10px' }}><option value="all">Everyone</option><option value="support">Needs support</option><option value="strong">Strong progress</option></select></div>
        {loading ? <p style={{ color: 'var(--text-muted)' }}>Loading classroom data…</p> : rows.length ? <div style={{ display: 'grid', gap: 8 }}>{rows.map((student) => <button key={student.id} type="button" onClick={() => navigate(`/teacher/student/${student.id}`)} style={{ textAlign: 'left', cursor: 'pointer', color: 'var(--text)', background: 'var(--surface-soft)', border: '1px solid var(--border)', borderRadius: 11, padding: '12px 14px', display: 'grid', gridTemplateColumns: 'minmax(120px, 1fr) auto auto', gap: 12, alignItems: 'center' }}><span style={{ fontWeight: 700 }}>{student.name || 'Learner'}<small style={{ display: 'block', color: 'var(--text-muted)', fontWeight: 400, marginTop: 3 }}>Grade {student.grade_level || '—'} · {student.language || '—'}</small></span><span style={{ fontSize: '.82rem', color: student.weakest && student.weakest.value < 40 ? 'var(--danger, #b42318)' : 'var(--text-muted)' }}>{student.weakest ? `Focus: ${student.weakest.topic} (${student.weakest.value}%)` : 'No topic data yet'}</span><span aria-label="Open learner progress" style={{ color: 'var(--accent)' }}>View →</span></button>)}</div> : <p style={{ color: 'var(--text-muted)' }}>No learners match this filter.</p>}
      </div>
      {heatmapData?.topics?.length > 0 && <div className="surface-card" style={{ padding: 18 }}><h2 style={{ fontSize: '1.05rem', margin: '0 0 12px' }}>Topic heatmap</h2><div style={{ overflowX: 'auto' }}><table style={{ borderCollapse: 'collapse', minWidth: '100%', fontSize: '.82rem' }}><thead><tr><th style={{ textAlign: 'left', padding: 9, borderBottom: '1px solid var(--border)' }}>Learner</th>{heatmapData.topics.map((topic) => <th key={topic} title={topic} style={{ padding: 9, borderBottom: '1px solid var(--border)', maxWidth: 110 }}>{topic}</th>)}</tr></thead><tbody>{(heatmapData.students || []).map((student, index) => <tr key={student.id || student.name || index}><td style={{ padding: 9, borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>{student.name}</td>{heatmapData.topics.map((topic, col) => { const cell = heatmapData.grid?.[index]?.[col]; const value = cell?.value == null ? null : Number(cell.value); return <td key={topic} title={value == null ? 'No results yet' : `${percent(value)}%`} style={{ textAlign: 'center', padding: 7 }}><span style={{ display: 'inline-block', width: 32, minHeight: 22, borderRadius: 5, background: value == null ? 'var(--border)' : value < .4 ? '#e7a39b' : value < .75 ? '#f3d38a' : '#9acb9c' }}>{value == null ? '—' : `${percent(value)}%`}</span></td>})}</tr>)}</tbody></table></div></div>}
      {supportCount > 0 && <div style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--text-muted)', fontSize: '.85rem' }}><WarningCircle size={17} color="var(--accent)" />Check-in flags come from classroom alerts and low mastery data.</div>}
    </section>
  )
}
