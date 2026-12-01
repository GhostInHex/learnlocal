import { useEffect, useMemo, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  CalendarDots,
  ChatsCircle,
  GameController,
  House,
  Key,
  Moon,
  Radio,
  SignOut,
  Sun,
  TextAa,
  X,
} from '@phosphor-icons/react'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import NetworkStatusPill from '../../components/NetworkStatusPill'
import GetAppBanner from '../../components/GetAppBanner'
import ChangePinModal from './ChangePinModal'
import FontPickerModal from './FontPickerModal'

const NAV_ITEMS = [
  { to: '', label: 'My Learning', Icon: House, end: true, key: 'home' },
  { to: 'calendar', label: 'My Week', Icon: CalendarDots, key: 'calendar' },
]

const EXTRA_ITEMS = [
  { suffix: '/session', label: 'Study Help', Icon: ChatsCircle },
  { suffix: '/translate-learn', label: 'Translate to Learn', Icon: BookOpen },
  { suffix: '/live-translator', label: 'Listen Live', Icon: Radio },
]

const LIVE_QUIZ_ITEM = { to: '/join', label: 'Play a Live Quiz', Icon: GameController }

export function avatarColor(name) {
  const palette = ['var(--hue-1-mark)', 'var(--hue-2-mark)', 'var(--hue-5-mark)', 'var(--fail-mark)', 'var(--hue-3-mark)', 'var(--hue-4-mark)']
  let h = 0
  for (const c of name || '') h = c.charCodeAt(0) + ((h << 5) - h)
  return palette[Math.abs(h) % palette.length]
}

export function getInitials(name) {
  return (name || '?')
    .split(' ')
    .map((chunk) => chunk[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

function NavButton({ to, end, Icon, label, onClick }) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      title={label}
      style={({ isActive }) => ({
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-3)',
        textDecoration: 'none',
        borderRadius: 'var(--radius-frame)',
        border: 'none',
        borderLeft: `3px solid ${isActive ? 'var(--accent)' : 'transparent'}`,
        background: isActive ? 'var(--surface-selected)' : 'transparent',
        color: isActive ? 'var(--accent-strong)' : 'var(--text-1)',
        padding: 'var(--space-2) var(--space-3) var(--space-2) var(--space-2)',
      })}
    >
      <Icon size={20} weight="duotone" style={{ flexShrink: 0 }} />
      <span style={{ fontWeight: 500, fontSize: '0.95rem', lineHeight: 1.2 }}>{label}</span>
    </NavLink>
  )
}

function NavGroupLabel({ children }) {
  return (
    <div className="sl-nav-label">
      {children}
    </div>
  )
}

export default function Sidebar({ studentId, student, onNavigate }) {
  const navigate = useNavigate()
  const { logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [pinOpen, setPinOpen] = useState(false)
  const [fontModalOpen, setFontModalOpen] = useState(false)
  const [fontDraft, setFontDraft] = useState(() => localStorage.getItem('learnlocal_font') || 'default')
  const [fontChoice, setFontChoice] = useState(() => localStorage.getItem('learnlocal_font') || 'default')

  const syncFontAttribute = (choice) => {
    if (choice === 'opendyslexia' || choice === 'geist') {
      document.documentElement.setAttribute('data-font', choice)
    } else {
      document.documentElement.removeAttribute('data-font')
    }
  }

  useEffect(() => {
    const saved = localStorage.getItem('learnlocal_font') || 'default'
    setFontChoice(saved)
    setFontDraft(saved)
    syncFontAttribute(saved)
  }, [])

  const applyFontChoice = (choice) => {
    setFontChoice(choice)
    setFontDraft(choice)
    localStorage.setItem('learnlocal_font', choice)
    syncFontAttribute(choice)
  }

  const primaryLinks = useMemo(
    () => NAV_ITEMS.map((item) => ({ ...item, route: item.end ? `/student/${studentId}` : `/student/${studentId}/${item.to}` })),
    [studentId]
  )

  return (
    <div className="sl-shell-col">
      <div className="sl-brand">
        <img src="/icons/icon.svg" alt="LearnLocal" style={{ width: 40, height: 40, display: 'block', objectFit: 'contain' }} />
        <div>
          <div className="sl-brand-name">LearnLocal</div>
          <div className="sl-brand-sub">Learning for every learner</div>
        </div>
      </div>

      <div className="sl-user-row">
        <div
          className="sl-avatar"
          style={{ background: avatarColor(student?.name || '') }}
        >
          {getInitials(student?.name)}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{student?.name || 'Learner'}</div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-2)' }}>Class {student?.grade_level || '-'} - {student?.language?.toUpperCase() || '--'}</div>
        </div>
      </div>

      <div role="status" aria-live="polite">
        <NetworkStatusPill variant="inline" fullWidth dropdownAlign="left" />
      </div>

      <nav className="sl-nav" aria-label="Main sections">
        <div data-tour="student-learn" className="sl-nav-group">
          <NavGroupLabel>Learn</NavGroupLabel>
          {primaryLinks.map(({ route, end, label, Icon, key }) => (
            <NavButton key={key} to={route} end={end} label={label} Icon={Icon} onClick={onNavigate} />
          ))}
        </div>

        <div data-tour="student-tools" className="sl-nav-group">
          <NavGroupLabel>Tools</NavGroupLabel>
          {EXTRA_ITEMS.map(({ suffix, label, Icon }) => (
            <NavButton key={suffix} to={`/student/${studentId}${suffix}`} label={label} Icon={Icon} onClick={onNavigate} />
          ))}
          <NavButton to={LIVE_QUIZ_ITEM.to} label={LIVE_QUIZ_ITEM.label} Icon={LIVE_QUIZ_ITEM.Icon} onClick={onNavigate} />
        </div>
      </nav>

      <div className="sl-footer">
        <GetAppBanner compact />
        <button type="button" onClick={() => { setFontDraft(fontChoice); setFontModalOpen(true) }} className="pill-button" aria-label="Choose a reading font">
          <TextAa size={18} weight="duotone" />
          <span>Adjust Font</span>
        </button>
        <button type="button" onClick={toggleTheme} className="pill-button" aria-label="Switch light or dark">
          {theme === 'dark' ? <Sun size={18} weight="duotone" /> : <Moon size={18} weight="duotone" />}
          <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
        </button>
        <button type="button" className="pill-button" onClick={() => setPinOpen(true)}>
          <Key size={18} weight="duotone" />
          <span>New PIN</span>
        </button>
        <button
          type="button"
          className="pill-button"
          onClick={() => {
            logout()
            navigate('/login')
          }}
        >
          <SignOut size={18} weight="duotone" />
          <span>Log out</span>
        </button>
      </div>

      {fontModalOpen && (
        <FontPickerModal
          draft={fontDraft}
          onDraftChange={setFontDraft}
          onKeep={() => setFontModalOpen(false)}
          onUse={() => { applyFontChoice(fontDraft); setFontModalOpen(false) }}
          onClose={() => setFontModalOpen(false)}
        />
      )}

      {pinOpen && <ChangePinModal studentId={studentId} onClose={() => setPinOpen(false)} />}
    </div>
  )
}
