import {
  CalendarDots, ChartLine, ClipboardText,
  Key, Moon, Plus, Radio,
  ShieldCheck, SignOut, Student, Sun,
  UploadSimple, WifiHigh,
} from '@phosphor-icons/react'
import LanguageSelect from '../../components/LanguageSelect'
import NetworkStatusPill from '../../components/NetworkStatusPill'
import Spinner from '../../components/Spinner'
import { changeTeacherPassword } from '../../api/client'
import { ChangePasswordModal } from './DashboardWidgets'

function NavItem({ active, onClick, label, Icon, tour }) {
  return (
    <button type="button" data-tour={tour} onClick={onClick} className={`td-nav-btn${active ? ' active' : ''}`}>
      <span className="td-nav-icon"><Icon size={22} weight="duotone" /></span>
      <span>{label}</span>
    </button>
  )
}

export default function DashboardSidebar({
  isMobile,
  menuOpen,
  onCloseMenu,
  teacher,
  allLanguages,
  masterLang,
  canUpdateSettings,
  langSaved,
  onLangChange,
  selectedWeek,
  onSelectWeek,
  reportLoading,
  cardsLoading,
  allStudents,
  onDownloadReport,
  onDownloadAllCards,
  theme,
  onToggleTheme,
  passwordOpen,
  onPasswordOpen,
  onPasswordClose,
  onSignOut,
  view,
  onNavigate,
  onOpenCalendar,
  dataUpdatedAt,
  secsAgo,
  isLoading,
}) {
  if (isMobile && !menuOpen) return null

  const body = (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '2px 8px 4px' }}>
        <img src="/icons/icon.svg" alt="LearnLocal" style={{ width: 40, height: 40, display: 'block', objectFit: 'contain' }} />
        <span style={{ display: 'grid', gap: 1 }}>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: '1.18rem', lineHeight: 1.1 }}>LearnLocal</span>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Teacher home</span>
        </span>
      </div>
      <div style={{ padding: '13px 8px', display: 'flex', alignItems: 'center', gap: 12, borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
        <span style={{ width: 44, height: 44, borderRadius: 'var(--radius-full)', background: 'var(--accent)', color: 'var(--text-inverse)', display: 'grid', placeItems: 'center', fontWeight: 500, fontSize: '1.2rem', flexShrink: 0 }}>{(teacher?.display_name || teacher?.username || 'T').slice(0, 1).toUpperCase()}</span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{teacher?.display_name || teacher?.username || 'Teacher'}</div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>{teacher?.is_admin ? 'Teacher with admin access' : 'Teacher'}</div>
        </div>
      </div>
      <NetworkStatusPill variant="inline" fullWidth dropdownAlign="left" />
      <div style={{ display: 'grid', gap: 3 }}>
        <NavItem active={view === 'overview'} onClick={() => onNavigate('overview')} label="Class Overview" Icon={Student} />
        {teacher?.is_admin && (<NavItem tour="teacher-nav-people" active={view === 'manage'} onClick={() => onNavigate('manage')} label="People" Icon={ShieldCheck} />)}
        {teacher?.is_admin && (<NavItem active={view === 'diagnostics'} onClick={() => onNavigate('diagnostics')} label="System Health" Icon={ClipboardText} />)}
        <NavItem active={view === 'observability'} onClick={() => onNavigate('observability')} label="Observability" Icon={ChartLine} />
        <NavItem tour="teacher-nav-access" active={view === 'connect'} onClick={() => onNavigate('connect')} label="Student Access" Icon={WifiHigh} />
        <NavItem tour="teacher-nav-materials" active={view === 'materials'} onClick={() => onNavigate('materials')} label="Teaching Materials" Icon={UploadSimple} />
        <NavItem tour="teacher-nav-quiz" active={view === 'quiz-builder'} onClick={() => onNavigate('quiz-builder')} label="Build a Quiz" Icon={Plus} />
        <NavItem active={view === 'live-class'} onClick={() => onNavigate('live-class')} label="Teach Live" Icon={Radio} />
        <NavItem active={false} onClick={onOpenCalendar} label="Plan a Lesson" Icon={CalendarDots} />
        <div className="td-nav-section">
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 500 }}>Language for Reports</span>
          <LanguageSelect
            languages={allLanguages}
            value={masterLang}
            onChange={e => onLangChange(e.target.value)}
            disabled={!canUpdateSettings}
            format="code"
            style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-soft)', padding: '8px 12px', fontSize: '0.82rem', background: 'var(--surface-soft)', color: 'var(--text)', minHeight: 32, cursor: canUpdateSettings ? 'pointer' : 'not-allowed', opacity: canUpdateSettings ? 1 : 0.62, width: '100%', boxSizing: 'border-box' }}
          />
          {langSaved && <span style={{ fontSize: '0.78rem', color: 'var(--success)', fontWeight: 500 }}>Saved</span>}
        </div>
        <div className="td-nav-section">
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 500 }}>Class Report by Week</span>
          <input type="week" value={selectedWeek} onChange={e => onSelectWeek(e.target.value)} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-soft)', padding: '8px 12px', fontSize: '0.82rem', background: 'var(--surface-soft)', color: 'var(--text)', minHeight: 32, cursor: 'pointer', width: '100%', boxSizing: 'border-box' }} />
          <button type="button" onClick={onDownloadReport} disabled={reportLoading} className="td-cta-btn" style={{ justifyContent: 'center', minHeight: 44, fontWeight: 500, opacity: reportLoading ? 0.72 : 1 }}>{reportLoading && <Spinner size={14} color="var(--text-inverse)" />}{reportLoading ? 'Preparing…' : 'Download Report'}</button>
          <button type="button" onClick={onDownloadAllCards} disabled={cardsLoading || allStudents.length === 0} title="Download one PDF report card per student" className="td-cta-btn" style={{ justifyContent: 'center', minHeight: 44, fontWeight: 500, background: 'var(--surface-soft)', color: 'var(--text)', border: '1px solid var(--border)', opacity: cardsLoading ? 0.72 : 1 }}>{cardsLoading ? 'Saving cards…' : `Print All Report Cards (${allStudents.length})`}</button>
        </div>
      </div>
      <div style={{ marginTop: 'auto', display: 'grid', gap: 10 }}>
        <button type="button" onClick={onToggleTheme} className="pill-button">{theme === 'dark' ? <Sun size={18} weight="duotone" /> : <Moon size={18} weight="duotone" />}<span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span></button>
        <button type="button" onClick={onPasswordOpen} className="pill-button"><Key size={18} weight="duotone" /><span>Update Password</span></button>
        <button type="button" onClick={onSignOut} className="pill-button"><SignOut size={18} weight="duotone" /><span>Sign Out</span></button>
      </div>
      {passwordOpen && <ChangePasswordModal onClose={onPasswordClose} onSubmit={changeTeacherPassword} />}
      <span style={{ fontSize: 'var(--type-label-sm)', color: 'var(--text-muted)', textAlign: 'center', opacity: 0.7 }}>{dataUpdatedAt ? (secsAgo < 5 ? 'Up to date' : `Refreshed ${secsAgo}s ago`) : (isLoading ? 'Loading...' : '—')}</span>
    </>
  )

  if (isMobile) {
    return (
      <>
        <div onClick={onCloseMenu} style={{ position: 'fixed', inset: 0, background: 'var(--surface-overlay)', zIndex: 150 }} />
        <aside className="student-sidebar-scroll" style={{ position: 'fixed', top: 0, left: 0, width: '84vw', height: '100vh', background: 'var(--color-bg)', borderRight: '1px solid var(--color-border)', padding: '24px 16px 16px', display: 'flex', flexDirection: 'column', gap: '16px', zIndex: 160, overflowY: 'auto', boxSizing: 'border-box' }}>
          {body}
        </aside>
      </>
    )
  }

  return (
    <aside className="student-sidebar-scroll" style={{ height: '100vh', minHeight: 0, background: 'var(--color-bg)', borderRight: '1px solid var(--color-border)', padding: '24px 16px 16px', display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto', boxSizing: 'border-box' }}>
      {body}
    </aside>
  )
}
