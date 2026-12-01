import { Suspense, useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  BookOpen,
  CalendarDays,
  MessagesSquare,
  BarChart3,
  DoorOpen,
  Gamepad2,
  House,
  KeyRound,
  ListChecks,
  Menu,
  Megaphone,
  Moon,
  Radio,
  LogOut,
  Sparkles,
  GraduationCap,
  Type,
  Sun,
  X,
} from 'lucide-react'
import { getStudent, changeStudentPin, getHealth } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import NetworkStatusPill from './NetworkStatusPill'
import GetAppBanner from './GetAppBanner'
import { cn } from '../lib/utils'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { Avatar, AvatarFallback } from './ui/avatar'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'
import { RadioGroup, RadioGroupItem } from './ui/radio-group'
import { Sheet, SheetContent } from './ui/sheet'
import { Separator } from './ui/separator'

function ChangePinModal({ studentId, onClose }) {
  const [form, setForm] = useState({ current_pin: '', new_pin: '', confirm_pin: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)

  function onlyDigits(val) {
    return val.replace(/\D/g, '').slice(0, 4)
  }

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!form.current_pin || !form.new_pin || !form.confirm_pin) {
      setError('A few boxes are still empty - fill them all in to continue.')
      return
    }
    if (!/^\d{4}$/.test(form.new_pin)) {
      setError('Your new PIN needs 4 numbers - no more, no fewer.')
      return
    }
    if (form.new_pin !== form.confirm_pin) {
      setError('Those two new PINs look different - check them and try again.')
      return
    }
    setSaving(true)
    try {
      await changeStudentPin({ student_id: studentId, current_pin: form.current_pin, new_pin: form.new_pin, confirm_pin: form.confirm_pin })
      setDone(true)
      setTimeout(onClose, 1200)
    } catch (err) {
      setError(err.message || 'Your PIN stayed the same - that update did not go through.')
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-[340px]">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-accent text-accent-foreground">
              <KeyRound className="h-[18px] w-[18px]" />
            </span>
            <DialogTitle>Set a new PIN</DialogTitle>
          </div>
        </DialogHeader>

        {done ? (
          <p className="py-3 text-center font-bold text-[hsl(var(--success))]">All set - your new PIN is ready to use!</p>
        ) : (
          <form onSubmit={submit} className="grid gap-3.5">
            {[
              ['current_pin', 'The PIN you use now'],
              ['new_pin', 'Your new PIN'],
              ['confirm_pin', 'Type the new PIN again'],
            ].map(([key, label]) => (
              <div key={key} className="grid gap-1.5">
                <Label className="text-xs text-muted-foreground">{label}</Label>
                <Input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  autoComplete="off"
                  value={form[key]}
                  onChange={(e) => setForm(f => ({ ...f, [key]: onlyDigits(e.target.value) }))}
                  placeholder="••••"
                  className="bg-muted text-center text-lg tracking-[0.25em]"
                />
              </div>
            ))}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="submit" disabled={saving} className="w-full">
                {saving ? 'Saving…' : 'Save new PIN'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

const NAV_ITEMS = [
  { to: '', label: 'Home', Icon: House, end: true, key: 'home' },
  { to: 'practice', label: "Today's Practice", Icon: ListChecks, key: 'practice' },
  { to: 'courses', label: 'My Courses', Icon: BookOpen, key: 'courses' },
  { to: 'assignments', label: 'My Work', Icon: ListChecks, key: 'assignments' },
  { to: 'grades', label: 'My Progress', Icon: BarChart3, key: 'grades' },
  { to: 'calendar', label: 'My Week', Icon: CalendarDays, key: 'calendar' },
  { to: 'announcements', label: 'News & Notes', Icon: Megaphone, key: 'announcements' },
]

const EXTRA_ITEMS = [
  { suffix: '/session', label: 'Study Help', Icon: MessagesSquare },
  { suffix: '/translate-learn', label: 'Translate to Learn', Icon: BookOpen },
  { suffix: '/live-translator', label: 'Listen Live', Icon: Radio },
]

const LIVE_QUIZ_ITEM = { to: '/join', label: 'Play a Live Quiz', Icon: Gamepad2 }

export function avatarColor(name) {
  const palette = ['#b5542c', '#b07e2b', '#5d8148', '#a85b47', '#75813f', '#96503a']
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
      className={({ isActive }) => cn(
        'flex items-center gap-2.5 rounded-xl border-l-[3px] py-2 pl-2.5 pr-3 text-[0.95rem] font-semibold leading-tight no-underline',
        isActive
          ? 'border-l-primary bg-accent text-accent-foreground'
          : 'border-l-transparent text-foreground hover:bg-muted'
      )}
    >
      <Icon className="h-5 w-5 shrink-0" />
      <span>{label}</span>
    </NavLink>
  )
}

function NavGroupLabel({ children }) {
  return (
    <div className="mt-1.5 px-3 text-[0.68rem] font-bold uppercase tracking-[0.09em] text-muted-foreground">
      {children}
    </div>
  )
}

function FontPickerDialog({ open, onOpenChange, fontDraft, setFontDraft, applyFontChoice }) {
  const options = [
    ['default', 'Standard lettering'],
    ['geist', 'Geist, clean modern lettering'],
    ['opendyslexia', 'OpenDyslexia, easier to read'],
  ]
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-accent text-accent-foreground">
              <Type className="h-[18px] w-[18px]" />
            </span>
            <DialogTitle>Pick your reading font</DialogTitle>
          </div>
        </DialogHeader>
        <RadioGroup value={fontDraft} onValueChange={setFontDraft} className="grid gap-2.5">
          {options.map(([value, label]) => (
            <Label
              key={value}
              htmlFor={`font-${value}`}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border bg-muted p-2.5"
            >
              <RadioGroupItem value={value} id={`font-${value}`} />
              <span>{label}</span>
            </Label>
          ))}
        </RadioGroup>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>
            Keep current
          </Button>
          <Button type="button" className="flex-1" onClick={() => { applyFontChoice(fontDraft); onOpenChange(false) }}>
            Use this font
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Sidebar({ studentId, student, onNavigate }) {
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
    <div className="flex h-full flex-col gap-4 px-4 pb-4 pt-5">
      <div className="flex items-center gap-2.5 px-1.5">
        <img src="/icons/icon.svg" alt="LearnLocal" className="block h-10 w-10 object-contain" />
        <div>
          <div className="font-display text-[1.18rem] font-bold leading-tight">LearnLocal</div>
          <div className="text-xs text-muted-foreground">Learning for every learner</div>
        </div>
      </div>

      <div className="flex items-center gap-3 border-y px-1.5 py-3">
        <Avatar className="h-11 w-11 shrink-0 text-base font-extrabold text-white" style={{ background: avatarColor(student?.name || '') }}>
          <AvatarFallback className="bg-transparent text-base font-extrabold text-white">
            {getInitials(student?.name)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="truncate font-bold">{student?.name || 'Learner'}</div>
          <div className="text-xs text-muted-foreground">Class {student?.grade_level || '-'} - {student?.language?.toUpperCase() || '--'}</div>
        </div>
      </div>

      <div role="status" aria-live="polite">
        <NetworkStatusPill variant="inline" fullWidth dropdownAlign="left" />
      </div>

      <nav className="flex flex-col gap-1" aria-label="Main sections">
        <div data-tour="student-learn" className="flex flex-col gap-1">
          <NavGroupLabel>Learn</NavGroupLabel>
          {primaryLinks.map(({ route, end, label, Icon, key }) => (
            <NavButton key={key} to={route} end={end} label={label} Icon={Icon} onClick={onNavigate} />
          ))}
        </div>

        <div data-tour="student-tools" className="flex flex-col gap-1">
          <NavGroupLabel>Tools</NavGroupLabel>
          {EXTRA_ITEMS.map(({ suffix, label, Icon }) => (
            <NavButton key={suffix} to={`/student/${studentId}${suffix}`} label={label} Icon={Icon} onClick={onNavigate} />
          ))}
          <NavButton to={LIVE_QUIZ_ITEM.to} label={LIVE_QUIZ_ITEM.label} Icon={LIVE_QUIZ_ITEM.Icon} onClick={onNavigate} />
        </div>
      </nav>

      <div className="mt-auto grid gap-2 border-t pt-3.5">
        <GetAppBanner compact />
        <Button type="button" variant="outline" className="w-full justify-start rounded-full" onClick={() => { setFontDraft(fontChoice); setFontModalOpen(true) }} aria-label="Choose a reading font">
          <Type className="h-[18px] w-[18px]" />
          <span>Adjust Font</span>
        </Button>
        <Button type="button" variant="outline" className="w-full justify-start rounded-full" onClick={toggleTheme} aria-label="Switch light or dark">
          {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
        </Button>
        <Button type="button" variant="outline" className="w-full justify-start rounded-full" onClick={() => setPinOpen(true)}>
          <KeyRound className="h-[18px] w-[18px]" />
          <span>New PIN</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          className="w-full justify-start rounded-full"
          onClick={() => {
            logout()
            navigate('/')
          }}
        >
          <LogOut className="h-[18px] w-[18px]" />
          <span>Log out</span>
        </Button>
      </div>

      <FontPickerDialog
        open={fontModalOpen}
        onOpenChange={setFontModalOpen}
        fontDraft={fontDraft}
        setFontDraft={setFontDraft}
        applyFontChoice={applyFontChoice}
      />

      {pinOpen && <ChangePinModal studentId={studentId} onClose={() => setPinOpen(false)} />}
    </div>
  )
}

export default function StudentLayout() {
  const { studentId } = useParams()
  const [isMobile, setIsMobile] = useState(window.innerWidth < 980)
  const [menuOpen, setMenuOpen] = useState(false)
  const [isOffline, setIsOffline] = useState(() => !navigator.onLine)
  const [showQuickExitModal, setShowQuickExitModal] = useState(false)
  const [isExiting, setIsExiting] = useState(false)

  // Platform detection (treat as desktop only when pywebview quit API is available)
  const getPlatform = () => {
    const ua = navigator.userAgent.toLowerCase()
    const isMobileDevice = /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/.test(ua)
    const hasPyWebViewQuit = typeof window !== 'undefined' && window.pywebview && window.pywebview.api && typeof window.pywebview.api.quit === 'function'

    if (hasPyWebViewQuit) return 'desktop'
    if (isMobileDevice) return 'mobile'
    return 'browser'
  }

  const showGoodbyePage = () => {
    document.body.innerHTML = `
      <div style="
        display: flex;
        align-items: center;
        justify-content: center;
        height: 100vh;
        background: var(--bg);
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        color: var(--text);
        text-align: center;
        padding: 20px;
      ">
        <div style="max-width: 520px;">
          <h1 style="font-size: 1.5rem; margin-bottom: 16px;">It is safe to close this window now</h1>
          <p style="color: var(--text-muted); margin: 0; line-height: 1.6;">
            Still here? Press <strong>Ctrl+W</strong> (Windows/Linux) or <strong>Cmd+W</strong> (Mac),
            or close the app from your device controls.
          </p>
        </div>
      </div>
    `
  }

  // Perform the actual exit with robust fallbacks and timeout
  const confirmExit = async () => {
    const platform = getPlatform()

    const fallbackDelay = 800 // ms

    // Give immediate visible feedback that the Exit click was handled.
    setIsExiting(true)

    try {
      if (platform === 'desktop') {
        // Prefer the pywebview API, but guard with a timeout fallback.
        let finished = false
        setTimeout(() => {
          try {
            const quitApi = window.pywebview && window.pywebview.api && window.pywebview.api.quit
            if (typeof quitApi === 'function') {
              void quitApi.call(window.pywebview.api)
            } else {
              console.warn('pywebview quit API is unavailable')
            }
          } catch (err) {
            console.error('pywebview.api.quit() failed:', err)
          }
        }, 0)
        setTimeout(() => {
          if (!finished) {
            console.warn('Quit did not complete, falling back to window.close() and goodbye page')
            try { window.close() } catch (_) {}
            showGoodbyePage()
          }
        }, fallbackDelay)
        return
      }

      if (platform === 'mobile') {
        // Many mobile browsers/webviews disallow window.close(); replace content
        // and attempt benign navigations that reduce visibility of the app.
        try {
          window.location.href = 'about:blank'
        } catch (_) {}
        setTimeout(() => showGoodbyePage(), 250)
        return
      }

      // Browser/tab path: try window.close(), opener, PWA, then goodbye page.
      try {
        const closed = window.close()
        if (closed) return
      } catch (err) {
        console.error('window.close() error:', err)
      }

      if (window.opener && !window.opener.closed) {
        try { window.opener.focus(); window.close(); return } catch (_) {}
      }

      if (window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches) {
        try { window.close(); return } catch (_) {}
      }

      // Final fallback: show goodbye page so user can close manually.
      showGoodbyePage()
    } catch (err) {
      console.error('confirmExit unexpected error:', err)
      showGoodbyePage()
      setIsExiting(false)
    }
  }

  // Handle quick exit button click - show modal instead of immediate exit
  const handleQuickExit = () => {
    setShowQuickExitModal(true)
  }

  const { data: student } = useQuery({
    queryKey: ['student', studentId],
    queryFn: () => getStudent(studentId),
  })

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 980)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (!isMobile) setMenuOpen(false)
  }, [isMobile])

  useEffect(() => {
    let active = true
    const markOffline = () => active && setIsOffline(true)
    const checkConnection = async () => {
      if (!navigator.onLine) {
        markOffline()
        return
      }
      try {
        await getHealth()
        if (active) setIsOffline(false)
      } catch (_) {
        markOffline()
      }
    }
    window.addEventListener('offline', markOffline)
    window.addEventListener('online', checkConnection)
    checkConnection()
    const id = setInterval(checkConnection, 15000)
    return () => {
      active = false
      clearInterval(id)
      window.removeEventListener('offline', markOffline)
      window.removeEventListener('online', checkConnection)
    }
  }, [])

  return (
    <div
      className="app-shell grid h-auto overflow-visible md:h-screen md:overflow-hidden"
      style={{
        gridTemplateColumns: isMobile ? '1fr' : '272px 1fr',
        paddingTop: isOffline ? 32 : 0,
        boxSizing: 'border-box',
      }}
    >
      {isOffline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 top-0 z-[2500] grid h-8 place-items-center border-b text-[0.84rem] font-bold"
          style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)', borderColor: 'var(--border)' }}
        >
          You are offline - everything you did is safely saved
        </div>
      )}
      <Button
        className="quick-exit rounded-full"
        onClick={handleQuickExit}
        type="button"
        title="Leave quickly to a plain page"
      >
        <DoorOpen className="h-4 w-4" />
        <span>Leave Quickly</span>
      </Button>

      {!isMobile && (
        <aside
          className="student-sidebar-scroll border-r"
          style={{
            borderColor: 'var(--border)',
            height: isOffline ? 'calc(100vh - 32px)' : '100vh',
            minHeight: 0,
            overflowY: 'auto',
          }}
        >
          <Sidebar student={student} studentId={studentId} onNavigate={() => {}} />
        </aside>
      )}

      {isMobile && (
        <>
          <header
            className="sticky top-0 z-20 flex items-center gap-2 border-b px-3.5 py-3"
            style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
          >
            <Button variant="outline" size="icon" className="rounded-xl" onClick={() => setMenuOpen(true)} aria-label="Open the menu">
              <Menu className="h-5 w-5" />
            </Button>
            <div className="font-display flex-1 text-[1.05rem] font-bold">My Learning Space</div>
            <span
              className="grid h-[42px] w-[42px] place-items-center rounded-xl border"
              style={{ borderColor: 'var(--border)', background: 'var(--surface)', color: 'var(--text-muted)' }}
              aria-hidden
            >
              <Sparkles className="h-[18px] w-[18px]" />
            </span>
          </header>

          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetContent
              side="left"
              className="student-sidebar-scroll w-[274px] p-0 sm:max-w-[274px]"
              style={{
                background: 'var(--bg)',
                height: isOffline ? 'calc(100vh - 32px)' : '100vh',
                overflowY: 'auto',
              }}
            >
              <Sidebar student={student} studentId={studentId} onNavigate={() => setMenuOpen(false)} />
            </SheetContent>
          </Sheet>
        </>
      )}

      <main
        className="overflow-x-hidden"
        style={{
          height: isMobile ? 'auto' : isOffline ? 'calc(100vh - 32px)' : '100vh',
          minHeight: isMobile ? '100vh' : 0,
          padding: isMobile ? '18px 16px 30px' : '28px 32px 40px',
          boxSizing: 'border-box',
          overflowY: isMobile ? 'visible' : 'auto',
        }}
      >
        <Suspense fallback={<div className="p-6 text-muted-foreground">Loading...</div>}>
          <Outlet context={{ student, studentId }} />
        </Suspense>
      </main>

      <Dialog open={showQuickExitModal} onOpenChange={setShowQuickExitModal}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <div className="mb-2 flex items-center gap-3">
              <div
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <DoorOpen className="h-[22px] w-[22px]" />
              </div>
              <DialogTitle className="!text-[1.1rem]">Leave LearnLocal?</DialogTitle>
            </div>
            <DialogDescription className="!text-[0.95rem] !leading-relaxed">
              Checking in: are you alright? If something feels off, reach out to your teacher before you head out.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-3 gap-3 sm:gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowQuickExitModal(false)}
              disabled={isExiting}
              className="flex-1"
            >
              Stay here
            </Button>
            <Button
              type="button"
              onClick={confirmExit}
              disabled={isExiting}
              className="flex-1"
            >
              {isExiting ? 'Leaving...' : 'Yes, leave'}
            </Button>
          </DialogFooter>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <GraduationCap className="h-3.5 w-3.5" />
            Your progress is saved either way.
          </p>
        </DialogContent>
      </Dialog>
    </div>
  )
}
