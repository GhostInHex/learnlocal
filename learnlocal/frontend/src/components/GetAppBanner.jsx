import { useState, useEffect } from 'react'
import { Rocket, Type, X } from 'lucide-react'
import { getPrompt, clearPrompt, subscribe, unsubscribe } from '../pwaInstall'
import { cn } from '../lib/utils'
import { Button } from './ui/button'
import { Card, CardContent } from './ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog'
import { Label } from './ui/label'
import { RadioGroup, RadioGroupItem } from './ui/radio-group'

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
    <Button type="button" variant="outline" className="w-full justify-start rounded-full" onClick={() => setShowFontModal(true)}>
      <Type className="h-[18px] w-[18px]" />
      <span>Adjust Font</span>
    </Button>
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

  const modal = (
    <Dialog open={showModal} onOpenChange={setShowModal}>
      <DialogContent className="sm:max-w-[340px]">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <span className="flex rounded-[10px] bg-accent p-2 text-accent-foreground">
              <Rocket className="h-5 w-5" />
            </span>
            <DialogTitle>Save LearnLocal to Home Screen</DialogTitle>
          </div>
          <DialogDescription className="text-[0.92rem] leading-relaxed">
            {getPlatformInstructions()}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" onClick={() => setShowModal(false)} className="w-full">
            Sounds good
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  const fontModal = (
    <Dialog open={showFontModal} onOpenChange={setShowFontModal}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <span className="flex rounded-[10px] bg-accent p-2 text-accent-foreground">
              <Type className="h-[18px] w-[18px]" />
            </span>
            <DialogTitle>Pick a reading font</DialogTitle>
          </div>
          <DialogDescription className="text-[0.92rem] leading-relaxed">
            Pick the lettering that feels easiest to read. Your choice takes effect right away and stays saved here.
          </DialogDescription>
        </DialogHeader>
        <RadioGroup value={fontChoice} onValueChange={applyFontChoice} className="grid gap-2">
          {[
            ['default', 'Standard lettering'],
            ['geist', 'Geist, clean modern lettering'],
            ['opendyslexia', 'OpenDyslexia, made for easier reading'],
          ].map(([value, label]) => (
            <Label key={value} htmlFor={`pwa-font-${value}`} className="flex cursor-pointer items-center gap-2.5 rounded-xl border bg-muted p-2.5">
              <RadioGroupItem value={value} id={`pwa-font-${value}`} />
              <span>{label}</span>
            </Label>
          ))}
        </RadioGroup>
        <DialogFooter className="gap-2.5 sm:gap-2.5">
          <Button type="button" variant="outline" onClick={() => setShowFontModal(false)} className="flex-1">
            Cancel
          </Button>
          <Button type="button" onClick={() => { applyFontChoice(fontChoice); setShowFontModal(false) }} className="flex-1">
            Save choice
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  // Never show in standalone (already installed) unless this is the desktop app.
  if (standalone && !desktopApp) return null


  if (desktopApp) {
    return (
      <>
        <div className="grid gap-2">
          {fontButton}
        </div>
        {fontModal}
      </>
    )
  }

  if (compact) {
    return (
      <>
        <Button
          type="button"
          variant="outline"
          className="w-full justify-start rounded-full font-bold text-primary hover:text-primary"
          onClick={handleInstall}
        >
          <Rocket className="h-[18px] w-[18px]" />
          <span>Save to Home Screen</span>
        </Button>
        {modal}
        {fontModal}
      </>
    )
  }

  return (
    <>
      <Card className="my-3.5 border-0 bg-primary text-primary-foreground shadow-[0_4px_18px_rgba(181,84,44,0.28)]">
        <CardContent className="p-[18px_20px]">
          <div className="mb-3 flex items-center gap-3">
            <div className="flex rounded-[10px] bg-white/20 p-2">
              <Rocket className="h-[22px] w-[22px]" />
            </div>
            <div>
              <div className="text-[0.97rem] font-bold">Save LearnLocal to Home Screen</div>
              <div className="text-xs opacity-85">Open your lessons anytime, even offline</div>
            </div>
          </div>
          <Button
            onClick={handleInstall}
            variant="secondary"
            className="w-full gap-2 bg-white font-bold text-primary hover:bg-white/90"
          >
            <Rocket className="h-[17px] w-[17px]" />
            Save to Home Screen
          </Button>
          <div className="mt-2">
            {fontButton}
          </div>
        </CardContent>
      </Card>
      {modal}
      {fontModal}
    </>
  )
}
