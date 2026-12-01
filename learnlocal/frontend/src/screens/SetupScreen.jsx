import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ChalkboardTeacher, Eye, EyeSlash, ShieldCheck, Student, Users, WifiHigh } from '@phosphor-icons/react'
import { getSetupRequired, setupAdmin } from '../api/client'
import { useAuth } from '../context/AuthContext'

const secretInputProps = {
  type: 'text',
  autoComplete: 'off',
  spellCheck: false,
  'data-lpignore': 'true',
  'data-1p-ignore': 'true',
  'data-form-type': 'other',
}

export default function SetupScreen() {
  const navigate = useNavigate()
  const { loginTeacher } = useAuth()
  const [checking, setChecking] = useState(true)
  const [required, setRequired] = useState(false)
  const [showHotspotStep, setShowHotspotStep] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [form, setForm] = useState({ display_name: '', username: '', email: '', password: '', confirm: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    getSetupRequired()
      .then((data) => setRequired(!!data.setup_required))
      .catch(() => setRequired(true))
      .finally(() => setChecking(false))
  }, [])

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!form.display_name.trim() || !form.username.trim() || !form.password) {
      setError('Please add your name, username and a password to continue.')
      return
    }
    if (form.password.length < 6) {
      setError('Please choose a password with 6 or more characters.')
      return
    }
    if (form.password !== form.confirm) {
      setError('Your passwords are different. Please type the same one twice.')
      return
    }
    setSaving(true)
    try {
      const payload = await setupAdmin({
        display_name: form.display_name.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
      })
      loginTeacher(payload)
      if (localStorage.getItem('learnlocal_hotspot_onboarding_done') === '1') {
        navigate('/teacher', { replace: true })
      } else {
        setShowHotspotStep(true)
      }
    } catch (err) {
      setError(err.message || 'We could not finish setup. Please try again.')
      setSaving(false)
    }
  }

  function finishHotspotStep() {
    localStorage.setItem('learnlocal_hotspot_onboarding_done', '1')
    navigate('/teacher', { replace: true })
  }

  if (checking) return <div className="app-shell t5-setup-shell" />
  if (!required) return <Navigate to="/login" replace />

  if (showHotspotStep) {
    const steps = [
      {
        Icon: WifiHigh,
        title: 'Switch on your classroom Wi-Fi hotspot',
        description: "In Windows, go to Settings, then Network, then Mobile Hotspot, and switch it on. Keep the name 'LearnLocal' so your students can spot the right network easily.",
        action: (
          <a href="ms-settings:network-mobilehotspot" className="t5-setup-input t5-hotspot-link">
            Open hotspot settings
          </a>
        ),
      },
      {
        Icon: ShieldCheck,
        title: 'Start it as administrator, if you can',
        description: "Right-click the LearnLocal shortcut and choose 'Run as administrator'. This helps students connect on their own when they join your Wi-Fi.",
      },
      {
        Icon: Users,
        title: 'Your students can now join in',
        description: 'When your hotspot is on, students on your Wi-Fi can open LearnLocal from the sign-in prompt, a QR code, or your classroom address.',
      },
    ]

    return (
      <main className="t5-setup-page">
        <section className="t5-setup-col t5-setup-col-wide">
          <header className="t5-setup-head">
            <div>
              <h1 className="t5-setup-h1">One last step before lessons begin</h1>
              <p className="t5-setup-sub">Turn on the classroom connection so everyone can join without fuss.</p>            </div>
          </header>

          <div className="t5-hotspot-steps">
            {steps.map(({ Icon, title, description, action }, i) => (
              <section
                key={title}
                className={`t5-hotspot-step${i < steps.length - 1 ? ' t5-hotspot-step-divided' : ''}`}
              >
                <span className="t5-hotspot-num">
                  {i + 1}
                </span>
                <div className="t5-hotspot-body">
                  <h2 className="t5-hotspot-h2">
                    <Icon size={20} weight="duotone" />
                    {title}
                  </h2>
                  <p className="t5-hotspot-desc">{description}</p>
                  {action}
                </div>
              </section>
            ))}
          </div>

          <button type="button" onClick={finishHotspotStep} className="t5-hotspot-done">
            Done, take me to my dashboard
          </button>
        </section>
      </main>
    )
  }

  return (
    <main className="t5-setup-page">
      <section className="t5-setup-col">
        <header className="t5-setup-head">
          <span className="t5-setup-badge">
            <Student size={30} weight="duotone" />
          </span>
          <div>
            <h1 className="t5-setup-h1">Welcome to LearnLocal</h1>
            <p className="t5-setup-sub">First, create your teacher account. It takes about a minute.</p>          </div>
        </header>

        <form onSubmit={submit} className="t5-setup-form">
          <label className="t5-setup-field">
            <span className="t5-setup-label">Your name</span>
            <input className="t5-setup-input" value={form.display_name} onChange={(e) => setForm((f) => ({ ...f, display_name: e.target.value }))} placeholder="For example, Ms. Fatima" />
          </label>
          <label className="t5-setup-field">
            <span className="t5-setup-label">Username</span>
            <input className="t5-setup-input" value={form.username} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} placeholder="Pick a username" autoComplete="username" />
          </label>
          <label className="t5-setup-field">
            <span className="t5-setup-label">Email <span className="t5-setup-optional">(optional)</span></span>
            <input className="t5-setup-input" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="you@school.org" autoComplete="email" />
          </label>
          <label className="t5-setup-field">
            <span className="t5-setup-label">Choose a password</span>
            <div className="t5-setup-secret">
              <input
                {...secretInputProps}
                name="learnlocal_setup_password"
                className="t5-setup-input t5-setup-secret-input"
                style={{ WebkitTextSecurity: showPassword ? 'none' : 'disc' }}
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              />
              <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label="Show or hide password" className="t5-setup-secret-toggle">
                {showPassword ? <EyeSlash size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>
          <label className="t5-setup-field">
            <span className="t5-setup-label">Type it again</span>
            <input {...secretInputProps} name="learnlocal_setup_password_confirm" className="t5-setup-input" style={{ WebkitTextSecurity: 'disc' }} value={form.confirm} onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))} />
          </label>
          {error && <div className="t5-setup-err">{error}</div>}
          <button type="submit" disabled={saving} className={`t5-setup-submit ${saving ? 't5-setup-submit-busy' : 't5-setup-submit-idle'}`}>
            <ChalkboardTeacher size={18} weight="duotone" />
            {saving ? 'Creating your account...' : 'Create my teacher account'}
          </button>
        </form>
      </section>
    </main>
  )
}