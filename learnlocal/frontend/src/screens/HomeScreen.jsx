import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, CircleAlert, CircleCheck, CircleUserRound, Eye, EyeOff, FileArchive, GraduationCap, KeyRound, LockKeyhole, Sparkles, UserPlus } from 'lucide-react'
import { checkStudentUsername, feature1, getHealth, getSetupRequired, loginStudent, loginTeacher, signupStudent, importStudentArchive } from '../api/client'
import { useAuth } from '../context/AuthContext'
import GetAppBanner from '../components/GetAppBanner'
import LanguageSelect from '../components/LanguageSelect'
import { cn } from '../lib/utils'
import { Alert, AlertDescription } from '../components/ui/alert'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog'
import { Input } from '../components/ui/input'
import { Label } from '../components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select'
import { Separator } from '../components/ui/separator'
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs'

const GRADES = ['Pre-K', 'K', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th']

const FALLBACK_LANGUAGES = [{ code: 'en', name: 'English', flag: 'GB' }]

const secretInputProps = {
  type: 'text',
  autoComplete: 'off',
  spellCheck: false,
  'data-lpignore': 'true',
  'data-1p-ignore': 'true',
  'data-form-type': 'other',
}

function Field({ label, hint, children, status }) {
  return (
    <div className="grid gap-1.5">
      <Label className="text-[0.84rem] font-semibold text-muted-foreground">{label}</Label>
      {children}
      {(hint || status) && (
        <span
          className="min-h-[18px] text-xs"
          style={{ color: status?.tone || 'var(--text-muted)' }}
        >
          {status?.text || hint}
        </span>
      )}
    </div>
  )
}

export default function HomeScreen() {
  const navigate = useNavigate()
  const location = useLocation()
  const { loginTeacher: storeTeacher, loginStudent: storeStudent, teacherToken, studentId } = useAuth()
  const [tab, setTab] = useState('signin')
  const [showSecret, setShowSecret] = useState(false)
  const [checkingSetup, setCheckingSetup] = useState(true)

  const [signin, setSignin] = useState({ username: '', password: '' })
  const [signup, setSignup] = useState({ name: '', username: '', grade_level: '7th', language: 'en', pin: '', confirmPin: '' })
  const [languages, setLanguages] = useState([])
  const [usernameState, setUsernameState] = useState({ status: 'idle', message: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [importFile, setImportFile] = useState(null)
  const [importPin, setImportPin] = useState('')
  const [importModal, setImportModal] = useState(false)
  const [importSuccess, setImportSuccess] = useState(false)
  const [demo, setDemo] = useState(null)

  const sessionMessage = useMemo(() => {
    const params = new URLSearchParams(location.search)
    return params.get('reason') === 'session_expired'
      ? 'Your session has ended. Please sign in again to continue.'
      : ''
  }, [location.search])

  useEffect(() => {
    getSetupRequired()
      .then((data) => {
        if (data.setup_required) navigate('/setup', { replace: true })
        else if (teacherToken) navigate('/teacher', { replace: true })
        else if (studentId) navigate(`/student/${studentId}`, { replace: true })
      })
      .finally(() => setCheckingSetup(false))
  }, [navigate, teacherToken, studentId])

  useEffect(() => {
    feature1.getLanguages()
      .then((items) => setLanguages(Array.isArray(items) ? items : []))
      .catch(() => setLanguages(FALLBACK_LANGUAGES))
  }, [])

  useEffect(() => {
    getHealth()
      .then((data) => {
        if (data && data.demo_mode) setDemo(data)
      })
      .catch(() => {})
  }, [])

  async function exploreAsTeacher() {
    if (!demo?.demo_teacher) return
    setError('')
    setBusy(true)
    try {
      const teacher = await loginTeacher({ username: demo.demo_teacher.username, password: demo.demo_teacher.password })
      storeTeacher(teacher)
      navigate('/teacher', { replace: true })
    } catch (_) {
      setError('The demo teacher sign-in did not work just now. Please try again.')
      setBusy(false)
    }
  }

  async function exploreAsStudent() {
    if (!demo?.demo_student) return
    setError('')
    setBusy(true)
    try {
      const student = await loginStudent({ username: demo.demo_student.username, pin: demo.demo_student.pin })
      storeStudent(student.student_id)
      navigate(`/student/${student.student_id}`, { replace: true })
    } catch (_) {
      setError('The demo student sign-in did not work just now. Please try again.')
      setBusy(false)
    }
  }

  useEffect(() => {
    const username = signup.username.trim()
    if (tab !== 'signup' || username.length < 3) {
      setUsernameState({ status: 'idle', message: '' })
      return
    }
    setUsernameState({ status: 'checking', message: 'Checking if that name is free...' })
    const id = setTimeout(() => {
      checkStudentUsername(username)
        .then((res) => {
          setUsernameState(res.available
            ? { status: 'ok', message: 'Great, that name is free to use.' }
            : { status: 'taken', message: 'That name is taken. Please try another one.' })
        })
        .catch((err) => setUsernameState({ status: 'taken', message: err.message || 'Please try a shorter, simpler name.' }))
    }, 500)
    return () => clearTimeout(id)
  }, [signup.username, tab])

  async function submitSignin(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    const username = signin.username.trim()
    const password = signin.password
    try {
      const teacher = await loginTeacher({ username, password })
      storeTeacher(teacher)
      navigate('/teacher', { replace: true })
      return
    } catch (teacherErr) {
      if (teacherErr.status && teacherErr.status !== 401) {
        setError(teacherErr.message)
        setBusy(false)
        return
      }
    }

    try {
      const student = await loginStudent({ username, pin: password })
      storeStudent(student.student_id)
      const params = new URLSearchParams(location.search)
      const redirect = params.get('redirect')
      navigate(redirect || `/student/${student.student_id}`, { replace: true })
    } catch (_) {
      setError('We could not match those details. Please check them and try again.')
      setBusy(false)
    }
  }

  async function submitSignup(e) {
    e.preventDefault()
    setError('')
    if (!signup.name.trim()) {
      setError('Please tell us your name to continue.')
      return
    }
    if (usernameState.status !== 'ok') {
      setError('Please pick a username that is still free.')
      return
    }
    if (!/^\d{4}$/.test(signup.pin)) {
      setError('Your PIN needs to be exactly 4 numbers.')
      return
    }
    if (signup.pin !== signup.confirmPin) {
      setError('Your PINs are different. Please enter the same PIN twice.')
      return
    }
    setBusy(true)
    try {
      const student = await signupStudent({
        name: signup.name.trim(),
        username: signup.username.trim(),
        pin: signup.pin,
        grade_level: signup.grade_level,
        language: signup.language,
      })
      storeStudent(student.student_id)
      const params = new URLSearchParams(location.search)
      const redirect = params.get('redirect')
      navigate(redirect || `/student/${student.student_id}`, { replace: true })
    } catch (err) {
      setError(err.message || 'We could not create your account. Please try again.')
      setBusy(false)
    }
  }

  function handleImportFileSelect(file) {
    if (file) {
      setImportFile(file)
      setImportPin('')
      setImportModal(true)
    }
  }

  async function submitImport() {
    if (!importFile || !importPin) return
    setError('')
    setBusy(true)
    try {
      await importStudentArchive({ file: importFile, pin: importPin })
      setBusy(false)
      setImportModal(false)
      setImportSuccess(true)
      setImportFile(null)
      setImportPin('')
    } catch (err) {
      setBusy(false)
      setError(err.message || 'Please check your PIN and file, then try again.')
    }
  }

  if (checkingSetup) return <div className="min-h-screen bg-background" />

  if (importSuccess) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-background p-[18px] text-foreground">
        <section className="grid w-full max-w-[480px] gap-5 text-center">
          <Card className="grid gap-4 p-8">
            <div className="mx-auto">
              <CircleCheck className="h-14 w-14 text-[hsl(var(--success))]" />
            </div>
            <div>
              <h2 className="mb-2 text-2xl font-extrabold">All done, welcome back</h2>
              <p className="text-[0.95rem] text-muted-foreground">Your learning profile is back. Sign in with the details you used before.</p>
            </div>
            <Button
              onClick={() => {
                setImportSuccess(false)
                setImportModal(false)
                setImportFile(null)
                setImportPin('')
                setError('')
                setTab('signin')
              }}
              type="button"
              className="mt-2 min-h-12 gap-2 text-base"
            >
              <KeyRound className="h-[18px] w-[18px]" />
              Continue to sign in
            </Button>
          </Card>
        </section>
      </main>
    )
  }

  const usernameStatus = usernameState.status === 'ok'
    ? { text: usernameState.message, tone: 'hsl(var(--success))' }
    : usernameState.status === 'taken'
      ? { text: usernameState.message, tone: 'hsl(var(--warning))' }
      : usernameState.message
        ? { text: usernameState.message, tone: 'var(--text-muted)' }
        : null
  const languageOptions = languages.length ? languages : FALLBACK_LANGUAGES

  return (
    <main className="auth-layout">
      <aside className="auth-brand">
        <div className="flex items-center gap-3">
          <img src="/icons/icon.svg" alt="LearnLocal" className="block h-[46px] w-[46px] object-contain" />
          <span className="text-[1.15rem] font-extrabold tracking-[0.01em]">LearnLocal</span>
        </div>
        <div className="auth-brand-extras">
          <h1 className="mb-3.5 text-[2.1rem] font-bold leading-[1.15]">
            Learning that works, even without the internet.
          </h1>
          <p className="m-0 max-w-[420px] text-[0.98rem] leading-relaxed text-muted-foreground">
            One teacher device runs the classroom. Every student joins from their own screen, in their own language, at their own pace.
          </p>
        </div>
        <ul className="auth-brand-extras grid list-none gap-2.5 text-[0.9rem] text-muted-foreground" style={{ margin: 0, padding: 0 }}>
          <li>Runs on the classroom network, nothing to install</li>
          <li>Lessons, translation and quizzes in many languages</li>
          <li>Made for shared devices and low-cost hardware</li>
        </ul>
      </aside>
      <div className="auth-main">
      <section className="grid w-full max-w-[440px] gap-[18px]">
        <Card className="overflow-hidden">
          <Tabs value={tab} onValueChange={(v) => { setTab(v); setError('') }}>
            <TabsList className="grid h-[46px] w-full grid-cols-2 rounded-none border-b bg-transparent p-0">
              <TabsTrigger value="signin" className="gap-2 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:shadow-none">
                <CircleUserRound className="h-[18px] w-[18px]" />
                Sign In
              </TabsTrigger>
              <TabsTrigger value="signup" className="gap-2 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:shadow-none">
                <UserPlus className="h-[18px] w-[18px]" />
                New Account
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <form onSubmit={tab === 'signin' ? submitSignin : submitSignup} className="grid gap-3 p-[18px]">
            {sessionMessage && (
              <Alert className="flex items-center gap-2">
                <CircleAlert className="h-[17px] w-[17px] shrink-0" />
                <AlertDescription className="text-[0.84rem]">{sessionMessage}</AlertDescription>
              </Alert>
            )}

            {tab === 'signin' ? (
              <>
                <Field label="Username">
                  <Input placeholder="Type your username" value={signin.username} onChange={(e) => setSignin((f) => ({ ...f, username: e.target.value }))} autoComplete="username" className="min-h-[46px]" />
                </Field>
                <Field label="Teacher password or student PIN">
                  <div className="flex overflow-hidden rounded-xl border">
                    <Input
                      {...secretInputProps}
                      name="learnlocal_signin_secret"
                      className="min-h-[46px] rounded-none border-0"
                      style={{ WebkitTextSecurity: showSecret ? 'none' : 'disc' }}
                      placeholder="Your password or 4 number PIN"
                      value={signin.password}
                      onChange={(e) => setSignin((f) => ({ ...f, password: e.target.value }))}
                    />
                    <Button type="button" variant="ghost" onClick={() => setShowSecret((v) => !v)} aria-label="Show or hide password" className="w-12 shrink-0 rounded-none bg-muted">
                      {showSecret ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                    </Button>
                  </div>
                </Field>
              </>
            ) : (
              <>
                <Field label="Your full name">
                  <Input value={signup.name} onChange={(e) => setSignup((f) => ({ ...f, name: e.target.value }))} placeholder="Write your full name" autoComplete="name" className="min-h-[46px]" />
                </Field>
                <Field label="Username" hint="Pick something easy to remember, like your first name" status={usernameStatus}>
                  <div className="relative">
                    <Input value={signup.username} onChange={(e) => setSignup((f) => ({ ...f, username: e.target.value }))} placeholder="Choose your username" autoComplete="username" className="min-h-[46px] pr-10" />
                    {usernameState.status === 'ok' && <CircleCheck className="absolute right-3 top-[13px] h-5 w-5 text-[hsl(var(--success))]" />}
                  </div>
                </Field>
                <div className="grid grid-cols-2 gap-2.5">
                  <Field label="Your class grade">
                    <Select value={signup.grade_level} onValueChange={(v) => setSignup((f) => ({ ...f, grade_level: v }))}>
                      <SelectTrigger className="min-h-[46px]"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {GRADES.map((grade) => <SelectItem key={grade} value={grade}>{grade}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Your language">
                    <LanguageSelect
                      languages={languageOptions}
                      value={signup.language}
                      onChange={(e) => setSignup((f) => ({ ...f, language: e.target.value }))}
                      className="flex h-[46px] w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                    />
                  </Field>
                </div>
                <Field label="PIN" hint="Pick 4 numbers that are easy for you to remember">
                  <Input {...secretInputProps} name="learnlocal_signup_pin" style={{ WebkitTextSecurity: 'disc' }} value={signup.pin} onChange={(e) => setSignup((f) => ({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 4) }))} inputMode="numeric" maxLength={4} className="min-h-[46px]" />
                </Field>
                <Field label="Type your PIN again">
                  <Input {...secretInputProps} name="learnlocal_signup_pin_confirm" style={{ WebkitTextSecurity: 'disc' }} value={signup.confirmPin} onChange={(e) => setSignup((f) => ({ ...f, confirmPin: e.target.value.replace(/\D/g, '').slice(0, 4) }))} inputMode="numeric" maxLength={4} className="min-h-[46px]" />
                </Field>
              </>
            )}

            {error && <div className="text-[0.84rem] text-[hsl(var(--warning))]">{error}</div>}

            <Button
              type="submit"
              disabled={busy}
              className="min-h-12 gap-2"
            >
              {tab === 'signin' ? <KeyRound className="h-[18px] w-[18px]" /> : <UserPlus className="h-[18px] w-[18px]" />}
              {busy ? 'Just a moment...' : tab === 'signin' ? 'Sign In' : 'Create my account'}
            </Button>

            {tab === 'signup' && (
              <>
                <div className="my-1 flex items-center gap-3 text-xs text-muted-foreground">
                  <Separator className="flex-1" />
                  or
                  <Separator className="flex-1" />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-12 gap-2 border-primary text-primary hover:text-primary"
                  onClick={() => {
                    const input = document.createElement('input')
                    input.type = 'file'
                    input.accept = '.zip'
                    input.onchange = (e) => handleImportFileSelect(e.target.files?.[0] || null)
                    input.click()
                  }}
                >
                  <FileArchive className="h-[18px] w-[18px]" />
                  Bring in a saved profile
                </Button>
              </>
            )}
          </form>
        </Card>

        {demo?.demo_mode && demo.demo_teacher && demo.demo_student && (
          <Card className="grid gap-3 border-primary bg-accent p-[18px]">
            <div className="flex items-center gap-2">
              <Sparkles className="h-[18px] w-[18px] text-primary" />
              <strong className="text-base">Try the demo</strong>
            </div>
            <p className="m-0 text-[0.88rem] leading-relaxed">
              Look around a ready-made classroom with students, materials and quizzes already in place. No sign-up needed.
            </p>
            <div className="grid gap-1 text-[0.86rem]">
              <span>Teacher: <strong>{demo.demo_teacher.username}</strong>, password <strong>{demo.demo_teacher.password}</strong></span>
              <span>Student: <strong>{demo.demo_student.username}</strong>, PIN <strong>{demo.demo_student.pin}</strong></span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Button
                type="button"
                onClick={exploreAsTeacher}
                disabled={busy}
                className="min-h-[46px] gap-2"
              >
                <CircleUserRound className="h-[17px] w-[17px]" />
                Explore as Teacher
              </Button>
              <Button
                type="button"
                onClick={exploreAsStudent}
                disabled={busy}
                variant="outline"
                className="min-h-[46px] gap-2 border-primary text-primary hover:text-primary"
              >
                <GraduationCap className="h-[17px] w-[17px]" />
                Explore as Student
              </Button>
            </div>
            <span className="text-xs text-muted-foreground">Demo data resets from time to time.</span>
          </Card>
        )}

        <GetAppBanner />

        <Dialog open={importModal} onOpenChange={(open) => { if (!open && !busy) { setImportModal(false); setImportFile(null); setImportPin(''); setError('') } }}>
          <DialogContent className="sm:max-w-[420px]">
            <DialogHeader>
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-accent text-accent-foreground">
                  <FileArchive className="h-5 w-5" />
                </span>
                <DialogTitle>Enter your student PIN</DialogTitle>
              </div>
              <DialogDescription className="text-[0.9rem] leading-relaxed">
                Type the 4 number PIN you used at your last school:
              </DialogDescription>
            </DialogHeader>
            <Input
              type="text"
              inputMode="numeric"
              maxLength={4}
              placeholder="0000"
              value={importPin}
              onChange={(e) => setImportPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="min-h-11 text-center text-base font-semibold tracking-[4px]"
            />
            {error && (
              <Alert className="flex items-start gap-2 bg-accent">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--warning))]" />
                <AlertDescription className="text-[0.85rem]">{error}</AlertDescription>
              </Alert>
            )}
            <DialogFooter className="gap-2.5 sm:gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => { setImportModal(false); setImportFile(null); setImportPin(''); setError('') }}
                disabled={busy}
                className="min-h-[42px] flex-1"
              >
                Go back
              </Button>
              <Button
                type="button"
                onClick={submitImport}
                disabled={busy || !importPin}
                className="min-h-[42px] flex-1 gap-1.5"
              >
                {busy ? 'Bringing it in...' : <>Restore profile<ArrowRight className="h-4 w-4" /></>}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </section>
      </div>
    </main>
  )
}
