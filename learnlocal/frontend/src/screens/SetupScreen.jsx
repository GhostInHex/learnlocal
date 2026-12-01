import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, GraduationCap, Presentation, ShieldCheck, Users, Wifi } from 'lucide-react'
import { getSetupRequired, setupAdmin } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { Alert, AlertDescription } from '../components/ui/alert'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Label } from '../components/ui/label'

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

  if (checking) return <div className="app-shell min-h-screen" />
  if (!required) return <Navigate to="/" replace />

  if (showHotspotStep) {
    const steps = [
      {
        Icon: Wifi,
        title: 'Switch on your classroom Wi-Fi hotspot',
        description: "In Windows, go to Settings, then Network, then Mobile Hotspot, and switch it on. Keep the name 'LearnLocal' so your students can spot the right network easily.",
        action: (
          <Button asChild variant="secondary" className="font-bold text-primary">
            <a href="ms-settings:network-mobilehotspot">
              Open hotspot settings
            </a>
          </Button>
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
      <main className="grid min-h-screen place-items-center bg-background p-5 text-foreground">
        <section className="grid w-full max-w-[640px] gap-[18px]">
          <header className="grid gap-2">
            <div>
              <h1 className="m-0 text-[1.55rem]">One last step before lessons begin</h1>
              <p className="mb-0 mt-1.5 text-muted-foreground">Turn on the classroom connection so everyone can join without fuss.</p>
            </div>
          </header>

          <div className="grid">
            {steps.map(({ Icon, title, description, action }, i) => (
              <section
                key={title}
                className="flex items-start gap-4 px-0.5 py-[18px]"
                style={{ borderBottom: i < steps.length - 1 ? '1px solid var(--border)' : 'none' }}
              >
                <span className="mt-1 grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-primary text-sm font-extrabold text-primary-foreground">
                  {i + 1}
                </span>
                <div className="grid content-start gap-1.5">
                  <h2 className="m-0 flex items-center gap-2 text-[1.02rem]">
                    <Icon className="h-5 w-5 text-primary" />
                    {title}
                  </h2>
                  <p className="m-0 max-w-[560px] text-[0.92rem] leading-relaxed text-muted-foreground">{description}</p>
                  {action}
                </div>
              </section>
            ))}
          </div>

          <Button type="button" onClick={finishHotspotStep} className="min-h-12 font-extrabold">
            Done, take me to my dashboard
          </Button>
        </section>
      </main>
    )
  }

  return (
    <main className="grid min-h-screen place-items-center bg-background p-5 text-foreground">
      <section className="grid w-full max-w-[430px] gap-[18px]">
        <header className="grid gap-2.5">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-accent text-accent-foreground">
            <GraduationCap className="h-[30px] w-[30px]" />
          </span>
          <div>
            <h1 className="m-0 text-[1.6rem]">Welcome to LearnLocal</h1>
            <p className="mb-0 mt-1.5 text-muted-foreground">First, create your teacher account. It takes about a minute.</p>
          </div>
        </header>

        <Card>
          <CardContent className="grid gap-3 p-5 pt-5">
            <form onSubmit={submit} className="grid gap-3">
              <div className="grid gap-1.5">
                <Label className="text-[0.84rem] text-muted-foreground">Your name</Label>
                <Input value={form.display_name} onChange={(e) => setForm((f) => ({ ...f, display_name: e.target.value }))} placeholder="For example, Ms. Fatima" className="min-h-[46px] rounded-xl" />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-[0.84rem] text-muted-foreground">Username</Label>
                <Input value={form.username} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} placeholder="Pick a username" autoComplete="username" className="min-h-[46px] rounded-xl" />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-[0.84rem] text-muted-foreground">Email <span className="opacity-50">(optional)</span></Label>
                <Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="you@school.org" autoComplete="email" className="min-h-[46px] rounded-xl" />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-[0.84rem] text-muted-foreground">Choose a password</Label>
                <div className="flex overflow-hidden rounded-xl border">
                  <Input
                    {...secretInputProps}
                    name="learnlocal_setup_password"
                    className="min-h-[46px] flex-1 rounded-none border-0"
                    style={{ WebkitTextSecurity: showPassword ? 'none' : 'disc' }}
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  />
                  <Button type="button" variant="ghost" onClick={() => setShowPassword((v) => !v)} aria-label="Show or hide password" className="w-12 shrink-0 rounded-none bg-muted">
                    {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                  </Button>
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label className="text-[0.84rem] text-muted-foreground">Type it again</Label>
                <Input {...secretInputProps} name="learnlocal_setup_password_confirm" className="min-h-[46px] rounded-xl" style={{ WebkitTextSecurity: 'disc' }} value={form.confirm} onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))} />
              </div>
              {error && <div className="text-[0.84rem] text-[hsl(var(--warning))]">{error}</div>}
              <Button type="submit" disabled={saving} className="min-h-[46px] gap-2 font-bold">
                <Presentation className="h-[18px] w-[18px]" />
                {saving ? 'Creating your account...' : 'Create my teacher account'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </section>
    </main>
  )
}
