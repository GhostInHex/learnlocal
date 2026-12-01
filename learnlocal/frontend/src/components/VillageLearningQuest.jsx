import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Fire, Medal, Sparkle, Trophy } from '@phosphor-icons/react'

const keyFor = (studentId) => `learnlocal_quest_${studentId}`

function readQuest(studentId) {
  try { return JSON.parse(localStorage.getItem(keyFor(studentId)) || '{"days":{}}') } catch (_) { return { days: {} } }
}

export function recordQuestPractice(studentId, result) {
  if (!studentId || !result) return
  const quest = readQuest(studentId)
  const date = result.date || new Date().toISOString().slice(0, 10)
  const entry = {
    correct: Math.max(0, Number(result.correct_count) || 0),
    total: Math.max(0, Number(result.total) || 0),
    topics: [...new Set((result.topics || []).filter(Boolean))],
    recorded_at: new Date().toISOString(),
    pending_sync: !!result.pending_sync,
  }
  if (result.activity_id) {
    quest.activities ||= {}
    if (quest.activities[result.activity_id]) return
    quest.activities[result.activity_id] = { ...entry, date, type: result.type || 'scan_practice' }
  } else {
    // Daily practice credit is once per day; scans use their own idempotency key.
    if (quest.days[date]) return
    quest.days[date] = entry
  }
  try { localStorage.setItem(keyFor(studentId), JSON.stringify(quest)) } catch (_) {}
}

export default function VillageLearningQuest({ studentId }) {
  const [revision, setRevision] = useState(0)
  const quest = useMemo(() => readQuest(studentId), [studentId, revision])
  const days = Object.values(quest.days || {})
  const activities = Object.values(quest.activities || {})
  const allActivities = [...days, ...activities]
  const activeDays = new Set([
    ...Object.keys(quest.days || {}),
    ...activities.map((activity) => activity.date).filter(Boolean),
  ]).size
  const totalCorrect = allActivities.reduce((sum, day) => sum + day.correct, 0)
  const points = days.reduce((sum, day) => sum + 10 + day.correct * 5, 0)
    + activities.reduce((sum, activity) => sum + activity.correct * 5, 0)
  const topicCount = new Set(allActivities.flatMap((day) => day.topics || [])).size
  const today = new Date().toISOString().slice(0, 10)
  const missions = [
    { label: 'Complete today’s practice', detail: 'Finish one daily practice set', done: !!quest.days?.[today] },
    { label: 'Get 5 answers right', detail: 'Build confidence one question at a time', done: totalCorrect >= 5 },
    { label: 'Explore 2 topics', detail: 'Practise questions from two different topics', done: topicCount >= 2 },
  ]
  const badges = [
    { label: 'First Steps', earned: days.length >= 1 },
    { label: 'Five Bright Answers', earned: totalCorrect >= 5 },
    { label: 'Curious Explorer', earned: topicCount >= 2 },
  ]

  return (
    <section className="surface-card" style={{ padding: 20, display: 'grid', gap: 17 }} aria-labelledby="village-quest-title">
      <header style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <span style={{ width: 44, height: 44, borderRadius: 14, background: 'var(--accent-soft)', color: 'var(--accent)', display: 'grid', placeItems: 'center' }}><Trophy size={23} weight="duotone" /></span>
        <div style={{ flex: 1 }}><h2 id="village-quest-title" style={{ margin: 0, fontSize: '1.15rem' }}>Village Learning Quest</h2><div style={{ color: 'var(--text-muted)', fontSize: '.85rem' }}>Small steps add up. Your points come from completed practice.</div></div>
        <div style={{ display: 'flex', gap: 7, alignItems: 'center', fontWeight: 800, color: 'var(--accent)' }}><Sparkle size={18} weight="fill" />{points} points</div>
      </header>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
        {missions.map((mission) => <div key={mission.label} style={{ padding: 12, borderRadius: 12, background: 'var(--surface-soft)', border: '1px solid var(--border)' }}><div style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 700 }}><span aria-hidden="true" style={{ color: mission.done ? 'var(--success)' : 'var(--text-muted)' }}>{mission.done ? '✓' : '○'}</span>{mission.label}</div><div style={{ color: 'var(--text-muted)', fontSize: '.8rem', margin: '5px 0 0 20px' }}>{mission.detail}</div></div>)}
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', color: 'var(--text-muted)', fontSize: '.85rem' }}><Fire size={17} weight="fill" color="var(--accent)" />{activeDays} practice {activeDays === 1 ? 'day' : 'days'} · {totalCorrect} correct answers <span style={{ marginLeft: 4 }}>Badges:</span>{badges.filter((badge) => badge.earned).length ? badges.filter((badge) => badge.earned).map((badge) => <span key={badge.label} title={badge.label} aria-label={`${badge.label} badge`} style={{ color: 'var(--accent)' }}><Medal size={20} weight="duotone" /></span>) : <span>Complete a mission to earn your first badge.</span>}
        <button type="button" className="pill-button" onClick={() => setRevision((value) => value + 1)} style={{ marginLeft: 'auto', minHeight: 34 }}>Refresh</button>
      </div>
      <Link to={`/student/${studentId}/practice`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: 'var(--accent-strong)', textDecoration: 'none', width: 'fit-content' }}>Continue today’s practice <ArrowRight size={16} /></Link>
    </section>
  )
}
