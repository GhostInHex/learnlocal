import { Suspense, useEffect, useState } from 'react'
import { Outlet, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  DoorOpen,
  List,
  Sparkle,
  X,
} from '@phosphor-icons/react'
import { getStudent, getHealth } from '../api/client'
import { useAuth } from '../context/AuthContext'
import Sidebar from '../features/studentLayout/Sidebar'
import QuickExitModal from '../features/studentLayout/QuickExitModal'

export { avatarColor, getInitials } from '../features/studentLayout/Sidebar'

export default function StudentLayout() {
  const { studentId } = useParams()
  const navigate = useNavigate()
  const { clearStudent } = useAuth()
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
        font-family: var(--font-sans);
        color: var(--text-1);
        text-align: center;
        padding: 20px;
      ">
        <div style="max-width: 520px;">
          <h1 style="font-size: 1.5rem; margin-bottom: 16px;">It is safe to close this window now</h1>
          <p style="color: var(--text-2); margin: 0; line-height: 1.6;">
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

  const { data: student, error: studentError } = useQuery({
    queryKey: ['student', studentId],
    queryFn: () => getStudent(studentId),
    // A 404 means this profile is not on this classroom server (stale
    // bookmark, different hotspot, wiped DB) — retrying cannot help.
    retry: (count, err) => err?.status !== 404 && count < 2,
  })

  useEffect(() => {
    if (studentError?.status === 404) {
      clearStudent()
      navigate('/login?reason=stale_profile', { replace: true })
    }
  }, [studentError, clearStudent, navigate])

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
    <div className="app-shell" style={{
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr' : '272px 1fr',
      height: isMobile ? 'auto' : '100vh',
      overflow: isMobile ? 'visible' : 'hidden',
      paddingTop: isOffline ? 32 : 0,
      boxSizing: 'border-box',
    }}>
      {isOffline && (
        <div
          role="status"
          aria-live="polite"
          className="sl-offline-bar"
        >
          You are offline - everything you did is safely saved
        </div>
      )}
      <button
        className="quick-exit"
        onClick={handleQuickExit}
        type="button"
        title="Leave quickly to a plain page"
        style={{ border: 'none', cursor: 'pointer' }}
      >
        <DoorOpen size={16} weight="bold" />
        <span>Leave Quickly</span>
      </button>

      {!isMobile && (
        <aside className="student-sidebar-scroll" style={{
          borderRight: '1px solid var(--border)',
          height: isOffline ? 'calc(100vh - 32px)' : '100vh',
          minHeight: 0,
          overflowY: 'auto',
        }}>
          <Sidebar student={student} studentId={studentId} onNavigate={() => {}} />
        </aside>
      )}

      {isMobile && (
        <>
          <header className="sl-mobile-header">
            <button className="icon-only" onClick={() => setMenuOpen(true)} aria-label="Open the menu">
              <List size={20} weight="bold" />
            </button>
            <div style={{ fontWeight: 500, flex: 1, fontFamily: 'var(--font-display)', fontSize: '1.05rem' }}>My Learning Space</div>
            <span className="icon-only" aria-hidden>
              <Sparkle size={18} weight="duotone" />
            </span>
          </header>

          {menuOpen && (
            <div
              style={{ position: 'fixed', inset: 0, background: 'var(--surface-overlay)', zIndex: 30 }}
              onClick={() => setMenuOpen(false)}
              aria-hidden
            />
          )}

          {menuOpen && (
            <aside
              className="student-sidebar-scroll"
              style={{
                position: 'fixed',
                zIndex: 40,
                inset: '0 auto 0 0',
                width: 274,
                height: isOffline ? 'calc(100vh - 32px)' : '100vh',
                background: 'var(--bg)',
                borderRight: '1px solid var(--border)',
                overflowY: 'auto',
              }}
            >
              <button className="icon-only" style={{ margin: 14 }} onClick={() => setMenuOpen(false)} aria-label="Close the menu">
                <X size={20} weight="bold" />
              </button>
              <Sidebar student={student} studentId={studentId} onNavigate={() => setMenuOpen(false)} />
            </aside>
          )}
        </>
      )}

      <main style={{
        height: isMobile ? 'auto' : isOffline ? 'calc(100vh - 32px)' : '100vh',
        minHeight: isMobile ? '100vh' : 0,
        padding: isMobile ? '18px 16px 30px' : '28px 32px 40px',
        boxSizing: 'border-box',
        overflowX: 'hidden',
        overflowY: isMobile ? 'visible' : 'auto',
      }}>
        <Suspense fallback={<div style={{ padding: 24, color: 'var(--text-2)' }}>Loading...</div>}>
          <Outlet context={{ student, studentId }} />
        </Suspense>
      </main>

      {showQuickExitModal && (
        <QuickExitModal
          isExiting={isExiting}
          onStay={() => setShowQuickExitModal(false)}
          onLeave={confirmExit}
        />
      )}
    </div>
  )
}