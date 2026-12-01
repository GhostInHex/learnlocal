/*
 * LandingScreen.jsx — full-screen embed of the static landing page.
 *
 * The design ships pixel-identical as public/landing.html (served at
 * /landing.html by Vite and the FastAPI SPA fallback). Its buttons redirect
 * to real app routes: /join for quizzes, /login for auth-gated features,
 * and GitHub in a new tab. This wrapper only sizes the iframe correctly
 * and forwards the app theme so light/dark match the rest of the app.
 */
import { useTheme } from '../context/ThemeContext'

export default function LandingScreen() {
  const { theme } = useTheme()
  const themeParam = theme === 'dark' ? 'dark' : 'light'
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'var(--surface-canvas, #fafafa)' }}>
      <iframe
        title="LearnLocal — Accessible Offline Education"
        src={`/landing.html?theme=${themeParam}`}
        style={{ width: '100%', height: '100dvh', border: 'none', display: 'block' }}
      />
    </div>
  )
}
