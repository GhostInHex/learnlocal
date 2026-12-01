import { useState, useEffect } from 'react'
import { RocketLaunch, X, TextAa } from '@phosphor-icons/react'
import { getPrompt, clearPrompt, subscribe, unsubscribe } from '../pwaInstall'

const KEY_INSTALLED = 'learnlocal_pwa_installed'
const KEY_DISMISSED = 'learnlocal_pwa_install_dismissed'

function migrateOldKeys() {
  if (localStorage.getItem('pwa_installed') && !localStorage.getItem(KEY_INSTALLED)) {
    localStorage.setItem(KEY_INSTALLED, '1')
  }
  if (localStorage.getItem('pwa_install_dismissed') && !localStorage.getItem(KEY_DISMISSED)) {
    localStorage.setItem(KEY_DISMISSED, '1')
  }
  localStorage.removeItem('pwa_installed')
  localStorage.removeItem('pwa_install_dismissed')
}

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  )
}

function isDesktopApp() {
  return sessionStorage.getItem('learnlocal_desktop_mode') === '1' || (typeof window !== 'undefined' && !!window.pywebview)
}

function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

function getPlatformInstructions() {
  if (isIOS()) {
    return 'In Safari, tap Share (□↑) down at the bottom, choose "Add to Home Screen", then tap "Add" to finish.'
  }
  if (/android/i.test(navigator.userAgent)) {
    return 'In Chrome, open the ⋮ menu up top, then choose "Add to Home screen" or "Install app".'
  }
  return 'Look for the ⊕ install icon in Chrome\'s address bar, or open the Chrome menu and choose "Install LearnLocal".'
}

export default function GetAppBanner({ compact = false }) {
  const [deferredPrompt, setDeferredPrompt] = useState(() => getPrompt())
  const [showModal, setShowModal] = useState(false)
  const [showFontModal, setShowFontModal] = useState(false)
  const [fontChoice, setFontChoice] = useState(() => localStorage.getItem('learnlocal_font') || 'default')
  const standalone = isStandalone()
  const desktopApp = isDesktopApp()

  useEffect(() => {
    migrateOldKeys()
    const onPrompt = (evt) => setDeferredPrompt(evt)
    subscribe(onPrompt)
    const onInstalled = () => {
      localStorage.setItem(KEY_INSTALLED, '1')
      clearPrompt()
    }
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      unsubscribe(onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  useEffect(() => {
    // Apply saved font choice on mount
    const saved = localStorage.getItem('learnlocal_font') || 'default'
    applyFontChoice(saved, false)
  }, [])

  function applyFontChoice(choice, persist = true) {
    if (choice === 'opendyslexia' || choice === 'geist') {
      document.documentElement.setAttribute('data-font', choice)
    } else {
      document.documentElement.removeAttribute('data-font')
    }
    setFontChoice(choice)
    if (persist) localStorage.setItem('learnlocal_font', choice)
  }

  const fontButton = (
    <button type="button" className="pill-button" onClick={() => setShowFontModal(true)}>
      <TextAa size={18} weight="duotone" />
      <span>Adjust Font</span>
    </button>
  )

  async function handleInstall() {
    const prompt = deferredPrompt || getPrompt()
    if (prompt) {
      prompt.prompt()
      const { outcome } = await prompt.userChoice
      if (outcome === 'accepted') {
        localStorage.setItem(KEY_INSTALLED, '1')
        clearPrompt()
      }
      setDeferredPrompt(null)
    } else {
      setShowModal(true)
    }
  }

  const modal = showModal && (
    <div
      className="modal-backdrop"
      style={{ position: 'fixed', inset: 0, background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', zIndex: 9000, padding: 16 }}
      onClick={() => setShowModal(false)}
    >
      <div
        className="modal-panel"
        style={{ background: 'var(--color-surface, var(--surface))', borderRadius: 16, padding: 24, maxWidth: 340, width: '100%', display: 'grid', gap: 14, boxShadow: '0 8px 32px var(--elev-overlay)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ background: 'var(--accent-wash)', color: 'var(--accent)', borderRadius: 10, padding: 8, display: 'flex' }}>
            <RocketLaunch size={20} weight="duotone" />
          </span>
          <strong style={{ fontSize: '1rem' }}>Save LearnLocal to Home Screen</strong>
        </div>
        <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--color-text-muted, var(--text-muted))', lineHeight: 1.6 }}>
          {getPlatformInstructions()}
        </p>
        <button
          type="button"
          onClick={() => setShowModal(false)}
          style={{ background: 'var(--accent)', color: 'var(--text-inverse)', border: 'none', borderRadius: 10, padding: '10px 0', fontWeight: 700, cursor: 'pointer' }}
        >
          Sounds good
        </button>
      </div>
    </div>
  )

  const fontModal = showFontModal && (
    <div
      className="modal-backdrop"
      style={{ position: 'fixed', inset: 0, background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', zIndex: 9000, padding: 16 }}
      onClick={() => setShowFontModal(false)}
    >
      <div
        className="modal-panel"
        style={{ background: 'var(--color-surface, var(--surface))', borderRadius: 16, padding: 18, maxWidth: 420, width: '100%', display: 'grid', gap: 12, boxShadow: '0 8px 32px var(--elev-overlay)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ background: 'var(--accent-wash)', color: 'var(--color-primary, var(--accent))', borderRadius: 10, padding: 8, display: 'flex' }}>
            <RocketLaunch size={18} weight="duotone" />
          </span>
          <strong style={{ fontSize: '1rem' }}>Pick a reading font</strong>
        </div>
        <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--color-text-muted, var(--text-muted))', lineHeight: 1.5 }}>
          Pick the lettering that feels easiest to read. Your choice takes effect right away and stays saved here.
        </p>
        <div style={{ display: 'grid', gap: 8 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input type="radio" name="learnlocal-font" checked={fontChoice === 'default'} onChange={() => applyFontChoice('default')} />
            <span>Standard lettering</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input type="radio" name="learnlocal-font" checked={fontChoice === 'geist'} onChange={() => applyFontChoice('geist')} />
            <span>Geist, clean modern lettering</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input type="radio" name="learnlocal-font" checked={fontChoice === 'opendyslexia'} onChange={() => applyFontChoice('opendyslexia')} />
            <span>OpenDyslexia, made for easier reading</span>
          </label>
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
          <button
            type="button"
            onClick={() => setShowFontModal(false)}
            style={{ background: 'transparent', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 10, padding: '8px 12px', cursor: 'pointer' }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => { applyFontChoice(fontChoice); setShowFontModal(false) }}
            style={{ background: 'var(--accent)', color: 'var(--text-inverse)', border: 'none', borderRadius: 10, padding: '8px 12px', fontWeight: 700, cursor: 'pointer' }}
          >
            Save choice
          </button>
        </div>
      </div>
    </div>
  )

  // Never show in standalone (already installed) unless this is the desktop app.
  if (standalone && !desktopApp) return null


  if (desktopApp) {
    return (
      <>
        <div style={{ display: 'grid', gap: 8 }}>
          {fontButton}
        </div>
        {fontModal}
      </>
    )
  }

  if (compact) {
    return (
      <>
        <button
          type="button"
          className="pill-button"
          onClick={handleInstall}
          style={{ color: 'var(--color-primary, var(--accent))', fontWeight: 700 }}
        >
          <RocketLaunch size={18} weight="duotone" />
          <span>Save to Home Screen</span>
        </button>
        {modal}
        {fontModal}
      </>
    )
  }

  return (
    <>
      <div style={{ background: 'var(--accent)', borderRadius: 14, padding: '18px 20px', margin: '14px 0', color: 'var(--text-inverse)', position: 'relative', boxShadow: 'var(--elev-overlay)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
          <div style={{ background: 'color-mix(in srgb, var(--text-inverse) 18%, transparent)', borderRadius: 10, padding: 9, display: 'flex' }}>
            <RocketLaunch size={22} weight="duotone" />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.97rem' }}>Save LearnLocal to Home Screen</div>
            <div style={{ fontSize: '0.8rem', opacity: 0.85 }}>Open your lessons anytime, even offline</div>
          </div>
        </div>
        <button
          onClick={handleInstall}
          style={{ width: '100%', padding: '11px 0', background: 'var(--surface-raised)', color: 'var(--accent)', border: 'none', borderRadius: 10, fontWeight: 700, fontSize: '0.95rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
        >
          <RocketLaunch size={17} weight="duotone" />
          Save to Home Screen
        </button>
      <div style={{ marginTop: 8 }}>
        {fontButton}
      </div>
      </div>
      {modal}
      {fontModal}
    </>
  )
}
