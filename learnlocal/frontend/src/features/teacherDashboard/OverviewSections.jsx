import { Link } from 'react-router-dom'
import {
  ArrowClockwise,
  ChalkboardTeacher,
  ClipboardText,
  FileText,
  Plus,
  QrCode,
  Sparkle,
  UploadSimple,
} from '@phosphor-icons/react'
import MasteryBadge from '../../components/MasteryBadge'
import TopicHeatmap from '../../components/TopicHeatmap'
import TeacherCopilot from '../../components/TeacherCopilot'
import TeacherHackathonTools from '../../components/TeacherHackathonTools'
import { AlertBadge, AlertDot, SearchBox, relativeTime } from './DashboardWidgets'

// ── Heatmap legend ───────────────────────────────────────────────

function HeatmapLegend() {
  const items = [
    { color: 'var(--fail-mark)', label: 'Needs support (0–39%)' },
    { color: 'var(--warn-mark)', label: 'Developing (40–74%)' },
    { color: 'var(--hue-5-mark)', label: 'Advanced (75–100%)' },
    { color: 'var(--text-3)', label: 'No data yet' },
  ]
  return (
    <div style={{
      display: 'flex', gap: 16, flexWrap: 'wrap',
      marginTop: 14, paddingTop: 12,
      borderTop: '1px solid var(--color-border)',
    }}>
      {items.map(({ color, label }) => (
        <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
          <span style={{ width: 13, height: 13, borderRadius: 'var(--radius-frame)', background: color, flexShrink: 0, display: 'inline-block' }} />
          {label}
        </div>
      ))}
    </div>
  )
}

// ── HeatmapFromApi ───────────────────────────────────────────────

function HeatmapFromApi({ data }) {
  const { topics, students, grid } = data

  if (!topics?.length) {
    return (
      <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--color-text-hint)', fontSize: '0.9rem' }}>
        No topic results yet. Students will show up here once they have taken their first quiz.
      </div>
    )
  }

  const COLOR_MAP = { red: 'var(--fail-mark)', amber: 'var(--warn-mark)', green: 'var(--hue-5-mark)', grey: 'var(--text-3)' }
  const COL_W = 72

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', tableLayout: 'fixed', width: 'max-content' }}>
        <thead>
          <tr>
            <th style={{
              width: 130, minWidth: 130, padding: '8px 12px 8px 0',
              textAlign: 'left', fontSize: '0.72rem', color: 'var(--color-text-muted)',
              fontWeight: 500, borderBottom: '2px solid var(--color-border)',
            }}>
              Student
            </th>
            {topics.map(t => (
              <th key={t} style={{
                width: COL_W, minWidth: COL_W, maxWidth: COL_W,
                padding: '8px 4px', textAlign: 'center',
                fontSize: 'var(--type-label-sm)', color: 'var(--color-text-muted)', fontWeight: 500,
                borderBottom: '2px solid var(--color-border)',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }} title={t}>
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {students.map((s, ri) => (
            <tr key={s.id}>
              <td style={{
                padding: '4px 12px 4px 0', fontSize: '0.8rem',
                color: 'var(--color-text-muted)', fontWeight: 500,
                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                maxWidth: 130, borderBottom: '1px solid var(--color-border)',
              }} title={s.name}>
                {s.name}
              </td>
              {grid[ri]?.map((cell, ci) => {
                const pct = cell?.value != null ? Math.round((cell.value || 0) * 100) : null
                return (
                  <td key={ci}
                    title={`${s.name} — ${topics[ci]}: ${pct !== null ? pct + '%' : 'no data'}`}
                    style={{
                      height: 34, textAlign: 'center', verticalAlign: 'middle',
                      background: COLOR_MAP[cell?.color || 'grey'],
                      border: '2px solid var(--color-surface)',
                      fontSize: '0.68rem', fontWeight: 500,
                      color: 'var(--text-inverse)',
                      cursor: 'default',
                      borderRadius: 'var(--radius-inner)',
                    }}
                  >
                    {pct !== null ? `${pct}%` : ''}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function OverviewSections({
  isMobile,
  isLoading,
  error,
  allStudents,
  alertedStudents,
  heatmapData,
  materialSearch,
  onMaterialSearch,
  filteredMaterials,
  materials,
  onRefetchMaterials,
  onOpenStudent,
  onNavigateView,
  onReplayTour,
  quizSearch,
  onQuizSearch,
  filteredQuizzes,
  quizzes,
  onRefetchQuizzes,
}) {
  return (
    <div style={{ maxWidth: '960px', margin: '0 auto' }}>
      <section style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap', marginBottom: 22 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: isMobile ? '1.2rem' : '1.35rem', color: 'var(--color-text)' }}>Class at a Glance</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--color-text-muted)', fontSize: isMobile ? '0.85rem' : '0.9rem' }}>Your students, materials, and quizzes, plus the link and QR code to get everyone in.</p>
        </div>
        {isMobile && <button type="button" onClick={() => onNavigateView('connect')} className="td-cta-btn" style={{ minHeight: 44, fontWeight: 500, whiteSpace: 'nowrap' }}><QrCode size={16} weight="duotone" />Connect Students</button>}
        <button type="button" onClick={onReplayTour} className="pill-button" style={{ fontWeight: 500, whiteSpace: 'nowrap' }}><Sparkle size={16} weight="duotone" />Replay tour</button>
      </section>

      {error && <p style={{ color: 'var(--danger)', marginBottom: 16 }}>We could not load your dashboard: {error.message}</p>}

      <div data-tour="teacher-glance" style={{ display: 'flex', gap: isMobile ? '12px' : '16px', marginBottom: isMobile ? '24px' : '28px', flexWrap: 'wrap' }}>
        <div className="td-metric-card"><div style={{ fontSize: '2rem', fontWeight: 500, color: 'var(--color-primary)' }}>{isLoading ? '—' : allStudents.length}</div><div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginTop: 4 }}>Students in class</div></div>
        <div className="td-metric-card"><div style={{ fontSize: '2rem', fontWeight: 500, color: alertedStudents.length > 0 ? 'var(--warn-mark)' : 'var(--color-success)' }}>{isLoading ? '—' : alertedStudents.length}</div><div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginTop: 4 }}>Students to check in on</div></div>
        <div className="td-metric-card"><div style={{ fontSize: '2rem', fontWeight: 500, color: 'var(--color-primary)' }}>{isLoading ? '—' : (heatmapData?.topics?.length ?? '—')}</div><div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginTop: 4 }}>Topics covered so far</div></div>
      </div>

      <TeacherHackathonTools students={allStudents} />

      {alertedStudents.length > 0 && (
        <section style={{ marginBottom: isMobile ? '24px' : '32px' }}>
          <h2 className="td-section-title">Worth a Check-In</h2>
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', overflow: 'hidden' }}>
            {alertedStudents.map((student, i) => (
              <div key={student.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px 16px', flexWrap: 'wrap', borderBottom: i < alertedStudents.length - 1 ? '1px solid var(--color-border)' : 'none' }}>
                <AlertDot alerts={student.alerts} />
                <Link to={`/teacher/student/${student.id}`} style={{ fontWeight: 500, flex: 1, minWidth: 80, color: 'var(--color-text)', textDecoration: 'none' }}>{student.name}</Link>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{student.alerts.map(a => <AlertBadge key={a} type={a} />)}</div>
                <span style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>{Math.round((student.mastery_avg || 0) * 100)}% average mastery</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section data-tour="teacher-topics" style={{ marginBottom: isMobile ? '24px' : '32px' }}>
        <h2 className="td-section-title">How Each Topic Is Landing</h2>
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', padding: '24px 16px' }}>{isLoading ? <p style={{ color: 'var(--color-text-muted)' }}>Loading...</p> : heatmapData ? <HeatmapFromApi data={heatmapData} /> : <TopicHeatmap students={allStudents} />}<HeatmapLegend /></div>
      </section>

      <TeacherCopilot />

      <section style={{ marginBottom: isMobile ? '24px' : '32px' }}>
        <div style={{ display: isMobile ? 'grid' : 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap', gridTemplateColumns: isMobile ? '1fr' : undefined }}>
          <h2 className="td-section-title" style={{ marginBottom: 0 }}>Teaching Materials</h2>
          <SearchBox value={materialSearch} onChange={onMaterialSearch} placeholder="Search by title or who added it..." />
          <div style={{ display: 'flex', gap: 8 }}><button type="button" onClick={() => onRefetchMaterials()} className="td-refresh-btn"><ArrowClockwise size={14} /> Refresh</button><button type="button" onClick={() => onNavigateView('materials')} className="td-cta-btn"><UploadSimple size={14} /> Add New</button></div>
        </div>
        {isMobile && (
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', overflow: 'hidden' }}>
            {!materials || materials.length === 0 ? (
              <div style={{ padding: '32px 24px', textAlign: 'center', color: 'var(--color-text-muted)' }}><FileText size={32} weight="duotone" color="var(--color-primary)" style={{ marginBottom: 8 }} /><div style={{ fontWeight: 500, marginBottom: 6, color: 'var(--color-text)' }}>Nothing here yet</div><div style={{ fontSize: '0.85rem', marginBottom: 16, maxWidth: 340, margin: '0 auto 16px' }}>Add PDFs or images and the tutor will draw on them in lessons with your class.</div><button type="button" onClick={() => onNavigateView('materials')} className="td-cta-btn" style={{ display: 'inline-flex' }}><UploadSimple size={14} /> Add your first file</button></div>
            ) : (
              <div style={{ display: 'grid', gap: 10, padding: 10 }}>
                {filteredMaterials.length === 0 ? <div style={{ padding: 18, textAlign: 'center', color: 'var(--color-text-muted)' }}>Nothing matches that search.</div> : filteredMaterials.slice(0, 8).map((m) => (
                  <article key={m.id} style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', background: 'var(--color-surface-2)', padding: 12, display: 'grid', gap: 8 }}>
                    <div style={{ fontWeight: 500, wordBreak: 'break-word' }}>{m.title}</div>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.84rem' }}>{m.subject || 'General'} - {m.page_count || 1} page{(m.page_count || 1) === 1 ? '' : 's'}</div>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.82rem' }}>{m.uploaded_by_username || m.uploaded_by_display_name || '-'} - {relativeTime(m.created_at)}</div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', overflow: 'hidden', display: isMobile ? 'none' : 'block' }}>
          {!materials || materials.length === 0 ? <div style={{ padding: '32px 24px', textAlign: 'center', color: 'var(--color-text-muted)' }}><FileText size={32} weight="duotone" color="var(--color-primary)" style={{ marginBottom: 8 }} /><div style={{ fontWeight: 500, marginBottom: 6, color: 'var(--color-text)' }}>Nothing here yet</div><div style={{ fontSize: '0.85rem', marginBottom: 16, maxWidth: 340, margin: '0 auto 16px' }}>Add PDFs or images and the tutor will draw on them in lessons with your class.</div><button type="button" onClick={() => onNavigateView('materials')} className="td-cta-btn" style={{ display: 'inline-flex' }}><UploadSimple size={14} /> Add your first file</button></div> : <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: isMobile ? '100%' : 760 }}><thead><tr style={{ borderBottom: '1px solid var(--color-border)' }}>{['Title', 'Subject', 'Pages', 'Added by', 'Added'].map(h => <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.8rem', color: 'var(--color-text-muted)', fontWeight: 500, whiteSpace: isMobile ? 'normal' : 'nowrap' }}>{h}</th>)}</tr></thead><tbody>{filteredMaterials.length === 0 ? <tr><td colSpan={5} style={{ padding: '16px 16px', textAlign: 'center', color: 'var(--color-text-muted)' }}>Nothing matches that search.</td></tr> : filteredMaterials.slice(0, 8).map((m, i) => <tr key={m.id} style={{ borderBottom: i < Math.min(filteredMaterials.length, 8) - 1 ? '1px solid var(--color-border)' : 'none' }}><td style={{ padding: '12px 16px', fontWeight: 500, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.title}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)' }}>{m.subject || '—'}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)' }}>{m.page_count || 1}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>{m.uploaded_by_username || m.uploaded_by_display_name || '-'}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>{relativeTime(m.created_at)}</td></tr>)}</tbody></table>}
        </div>
      </section>

      <section style={{ marginBottom: isMobile ? '24px' : '32px' }}>
        <div style={{ display: isMobile ? 'grid' : 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap', gridTemplateColumns: isMobile ? '1fr' : undefined }}>
          <h2 className="td-section-title" style={{ marginBottom: 0 }}>Your Quizzes</h2>
          <SearchBox value={quizSearch} onChange={onQuizSearch} placeholder="Search by title or who made it..." />
          <div style={{ display: 'flex', gap: 8 }}><button type="button" onClick={() => onRefetchQuizzes()} className="td-refresh-btn"><ArrowClockwise size={14} /> Refresh</button><button type="button" onClick={() => onNavigateView('quiz-builder')} className="td-cta-btn"><Plus size={14} /> New Quiz</button></div>
        </div>
        {isMobile && (
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', overflow: 'hidden' }}>
            {!quizzes || quizzes.length === 0 ? (
              <div style={{ padding: '32px 24px', textAlign: 'center', color: 'var(--color-text-muted)' }}><ClipboardText size={32} weight="duotone" color="var(--color-primary)" style={{ marginBottom: 8 }} /><div style={{ fontWeight: 500, marginBottom: 6, color: 'var(--color-text)' }}>No quizzes created yet</div><div style={{ fontSize: '0.85rem', marginBottom: 16, maxWidth: 340, margin: '0 auto 16px' }}>Build short quizzes to help your class practise and remember what you have covered.</div><button type="button" onClick={() => onNavigateView('quiz-builder')} className="td-cta-btn" style={{ display: 'inline-flex' }}><Plus size={14} /> Build your first quiz</button></div>
            ) : (
              <div style={{ display: 'grid', gap: 10, padding: 10 }}>
                {filteredQuizzes.length === 0 ? <div style={{ padding: 18, textAlign: 'center', color: 'var(--color-text-muted)' }}>Nothing matches that search.</div> : filteredQuizzes.slice(0, 8).map((q) => (
                  <article key={q.id} style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', background: 'var(--color-surface-2)', padding: 12, display: 'grid', gap: 8 }}>
                    <div style={{ fontWeight: 500, wordBreak: 'break-word' }}>{q.title}</div>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.84rem' }}>{q.subject || 'General'} - {Array.isArray(q.questions) ? q.questions.length : 'No'} questions</div>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.82rem' }}>Made by {q.created_by_username || q.created_by_display_name || '-'} - {q.assigned_to === 'all' ? 'For all students' : 'For selected students'}</div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', overflow: 'auto', display: isMobile ? 'none' : 'block' }}>
          {!quizzes || quizzes.length === 0 ? <div style={{ padding: '32px 24px', textAlign: 'center', color: 'var(--color-text-muted)' }}><ClipboardText size={32} weight="duotone" color="var(--color-primary)" style={{ marginBottom: 8 }} /><div style={{ fontWeight: 500, marginBottom: 6, color: 'var(--color-text)' }}>No quizzes created yet</div><div style={{ fontSize: '0.85rem', marginBottom: 16, maxWidth: 340, margin: '0 auto 16px' }}>Build short quizzes to help your class practise and remember what you have covered.</div><button type="button" onClick={() => onNavigateView('quiz-builder')} className="td-cta-btn" style={{ display: 'inline-flex' }}><Plus size={14} /> Build your first quiz</button></div> : <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: isMobile ? '100%' : 760 }}><thead><tr style={{ borderBottom: '1px solid var(--color-border)' }}>{['Title', 'Subject', 'Questions', 'Made by', 'Given to'].map(h => <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.8rem', color: 'var(--color-text-muted)', fontWeight: 500, whiteSpace: isMobile ? 'normal' : 'nowrap' }}>{h}</th>)}</tr></thead><tbody>{filteredQuizzes.length === 0 ? <tr><td colSpan={5} style={{ padding: '16px 16px', textAlign: 'center', color: 'var(--color-text-muted)' }}>Nothing matches that search.</td></tr> : filteredQuizzes.slice(0, 8).map((q, i) => <tr key={q.id} style={{ borderBottom: i < Math.min(filteredQuizzes.length, 8) - 1 ? '1px solid var(--color-border)' : 'none' }}><td style={{ padding: '12px 16px', fontWeight: 500, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{q.title}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)' }}>{q.subject || '—'}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)' }}>{Array.isArray(q.questions) ? q.questions.length : '—'}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>{q.created_by_username || q.created_by_display_name || '-'}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)' }}>{q.assigned_to === 'all' ? 'All students' : 'Selected students'}</td></tr>)}</tbody></table>}
        </div>
      </section>

      <section>
        <h2 className="td-section-title">Everyone in Your Class</h2>
        {isMobile && (
          <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', overflow: 'hidden' }}>
            {isLoading ? <p style={{ padding: 16, color: 'var(--color-text-muted)' }}>Loading...</p> : allStudents.length === 0 ? <div style={{ padding: '40px 24px', textAlign: 'center', color: 'var(--color-text-muted)' }}><ChalkboardTeacher size={36} weight="duotone" color="var(--color-primary)" style={{ marginBottom: 10 }} /><div style={{ fontWeight: 500, fontSize: '1.05rem', marginBottom: 8, color: 'var(--color-text)' }}>Your class list is empty</div><div style={{ fontSize: '0.9rem', maxWidth: 380, margin: '0 auto', lineHeight: 1.6 }}>Open Student Access to share the QR code and address for your classroom hotspot.</div></div> : (
              <div style={{ display: 'grid', gap: 10, padding: 10 }}>
                {allStudents.map((s) => (
                  <button key={s.id} type="button" onClick={() => onOpenStudent(s.id)} style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', background: 'var(--color-surface-2)', padding: 12, display: 'grid', gap: 8, textAlign: 'left', cursor: 'pointer', color: 'var(--color-text)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <AlertDot alerts={s.alerts} />
                      <span style={{ fontWeight: 500, flex: 1, minWidth: 0, wordBreak: 'break-word' }}>{s.name}</span>
                      {s.mastery_summary?.length > 0 ? <MasteryBadge level={s.mastery_summary[0]?.level} /> : null}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, color: 'var(--color-text-muted)', fontSize: '0.84rem' }}>
                      <span>{s.language}</span>
                      <span>Grade {s.grade_level}</span>
                      <span>{Math.round((s.mastery_avg || 0) * 100)}% average mastery</span>
                    </div>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.82rem' }}>{relativeTime(s.last_active)}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', overflow: 'hidden', overflowX: 'auto', display: isMobile ? 'none' : 'block' }}>
          {isLoading ? <p style={{ padding: 16, color: 'var(--color-text-muted)' }}>Loading...</p> : allStudents.length === 0 ? <div style={{ padding: '40px 24px', textAlign: 'center', color: 'var(--color-text-muted)' }}><ChalkboardTeacher size={36} weight="duotone" color="var(--color-primary)" style={{ marginBottom: 10 }} /><div style={{ fontWeight: 500, fontSize: '1.05rem', marginBottom: 8, color: 'var(--color-text)' }}>Your class list is empty</div><div style={{ fontSize: '0.9rem', maxWidth: 380, margin: '0 auto', lineHeight: 1.6 }}>Open Student Access to share the QR code and address for your classroom hotspot.</div></div> : <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 540 }}><thead><tr style={{ borderBottom: '1px solid var(--color-border)' }}>{['', 'Name', 'Language', 'Grade', 'Average Mastery', 'Current Level', 'Last Active'].map(h => <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: '0.8rem', color: 'var(--color-text-muted)', fontWeight: 500, whiteSpace: 'nowrap' }}>{h}</th>)}</tr></thead><tbody>{allStudents.map((s, i) => <tr key={s.id} onClick={() => onOpenStudent(s.id)} style={{ borderBottom: i < allStudents.length - 1 ? '1px solid var(--color-border)' : 'none', cursor: 'pointer' }} onMouseEnter={e => { e.currentTarget.style.background = 'var(--color-surface-2)' }} onMouseLeave={e => { e.currentTarget.style.background = '' }}><td style={{ padding: '12px 8px 12px 16px', width: 30 }}><AlertDot alerts={s.alerts} /></td><td style={{ padding: '12px 16px', fontWeight: 500, whiteSpace: 'nowrap' }}>{s.name}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)' }}>{s.language}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)' }}>{s.grade_level}</td><td style={{ padding: '12px 16px' }}>{Math.round((s.mastery_avg || 0) * 100)}%</td><td style={{ padding: '12px 16px' }}>{s.mastery_summary?.length > 0 ? <MasteryBadge level={s.mastery_summary[0]?.level} /> : <span style={{ color: 'var(--color-text-hint)' }}>—</span>}</td><td style={{ padding: '12px 16px', color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>{relativeTime(s.last_active)}</td></tr>)}</tbody></table>}
        </div>
      </section>
    </div>
  )
}
