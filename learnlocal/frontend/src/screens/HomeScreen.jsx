import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { CheckCircle, Eye, EyeSlash, LockKey, Student, UserCircle, UserPlus, WarningCircle, FileZip, ArrowRight, Info, Sparkle } from '@phosphor-icons/react'
import { checkStudentUsername, feature1, getHealth, getSetupRequired, loginStudent, loginTeacher, signupStudent, importStudentArchive } from '../api/client'
import { useAuth } from '../context/AuthContext'
import GetAppBanner from '../components/GetAppBanner'
import LanguageSelect from '../components/LanguageSelect'

const GRADES = ['Pre-K', 'K', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th']

const FALLBACK_LANGUAGES = [{ code: 'en', name: 'English', flag: 'GB' }]

// LanguageSelect only accepts a `style` prop (shared component, out of Tier 5
// scope to change), so this one inline style stays. All other inputs use
// the `.t5-input` class with identical values.
const selectStyle = {
  minHeight: 44,
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-frame)',
  padding: '10px 12px',
  background: 'var(--surface)',
  color: 'var(--text)',
  width: '100%',
}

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
    <label className="t5-field">
      <span className="t5-field-label">{label}</span>
      {children}
      {(hint || status) && (
        <span className="t5-field-hint" style={{ color: status?.tone || 'var(--text-muted)' }}>
          {status?.text || hint}
        </span>
      )}
    </label>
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
    if (params.get('reason') === 'session_expired') {
      return 'Your session has ended. Please sign in again to continue.'
    }
    if (params.get('reason') === 'stale_profile') {
      return 'That learner profile is not on this classroom server. Please sign in again.'
    }
    if (params.get('next')) {
      return 'Please sign in to open that feature.'
    }
    return ''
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

  if (checkingSetup) return <div className="t5-home-loading" />

  if (importSuccess) {
    return (
      <main className="t5-import-done">
        <section className="t5-import-card">
          <div className="surface-card t5-import-inner">
            <div className="t5-center">
              <CheckCircle size={56} weight="fill" className="t5-success-icon" />
            </div>
            <div>
              <h2 className="t5-import-h2">All done, welcome back</h2>
              <p className="t5-import-sub">Your learning profile is back. Sign in with the details you used before.</p>
            </div>
            <button
              onClick={() => {
                setImportSuccess(false)
                setImportModal(false)
                setImportFile(null)
                setImportPin('')
                setError('')
                setTab('signin')
              }}
              type="button"
              className="t5-btn-continue"
            >
              <LockKey size={18} weight="duotone" />
              Continue to sign in
            </button>
          </div>
        </section>
      </main>
    )
  }

  const usernameStatus = usernameState.status === 'ok'
    ? { text: usernameState.message, tone: 'var(--success)' }
    : usernameState.status === 'taken'
      ? { text: usernameState.message, tone: 'var(--warn-text)' }
      : usernameState.message
        ? { text: usernameState.message, tone: 'var(--text-muted)' }
        : null
  const languageOptions = languages.length ? languages : FALLBACK_LANGUAGES

  return (
    <main className="auth-layout">
      <aside className="auth-brand">
        <div className="t5-brand-row">
          <img src="/icons/icon.svg" alt="LearnLocal" className="t5-brand-logo" />
          <span className="t5-brand-name">LearnLocal</span>
        </div>
        <div className="auth-brand-extras">
          <h1 className="t5-brand-h1">
            Learning that works, even without the internet.
          </h1>
          <p className="t5-brand-sub">
            One teacher device runs the classroom. Every student joins from their own screen, in their own language, at their own pace.
          </p>
        </div>
        <ul className="auth-brand-extras t5-brand-list">
          <li>Runs on the classroom network, nothing to install</li>
          <li>Lessons, translation and quizzes in many languages</li>
          <li>Made for shared devices and low-cost hardware</li>
        </ul>
      </aside>
      <div className="auth-main">
      <section className="t5-auth-col">
        <div className="t5-auth-card">
          <div className="t5-auth-tabs">
            {[
              ['signin', 'Sign In', UserCircle],
              ['signup', 'New Account', UserPlus],
            ].map(([key, label, Icon]) => (
              <button
                type="button"
                key={key}
                onClick={() => { setTab(key); setError('') }}
                className={`t5-auth-tab ${tab === key ? 't5-auth-tab-on' : 't5-auth-tab-off'}`}
              >
                <Icon size={18} weight="duotone" />
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={tab === 'signin' ? submitSignin : submitSignup} className="t5-auth-form">
            {sessionMessage && (
              <div className="t5-notice">
                <WarningCircle size={17} /> {sessionMessage}
              </div>
            )}

            {tab === 'signin' ? (
              <>
                <Field label="Username">
                  <input className="t5-input" placeholder="Type your username" value={signin.username} onChange={(e) => setSignin((f) => ({ ...f, username: e.target.value }))} autoComplete="username" />
                </Field>
                <Field label="Teacher password or student PIN">
                  <div className="t5-secret-wrap">
                    <input
                      {...secretInputProps}
                      name="learnlocal_signin_secret"
                      className="t5-input t5-secret-input"
                      style={{ WebkitTextSecurity: showSecret ? 'none' : 'disc' }}
                      placeholder="Your password or 4 number PIN"
                      value={signin.password}
                      onChange={(e) => setSignin((f) => ({ ...f, password: e.target.value }))}
                    />
                    <button type="button" onClick={() => setShowSecret((v) => !v)} aria-label="Show or hide password" className="t5-secret-toggle">
                      {showSecret ? <EyeSlash size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </Field>
              </>
            ) : (
              <>
                <Field label="Your full name">
                  <input className="t5-input" value={signup.name} onChange={(e) => setSignup((f) => ({ ...f, name: e.target.value }))} placeholder="Write your full name" autoComplete="name" />
                </Field>
                <Field label="Username" hint="Pick something easy to remember, like your first name" status={usernameStatus}>
                  <div className="t5-username-wrap">
                    <input className="t5-input t5-input-padded" value={signup.username} onChange={(e) => setSignup((f) => ({ ...f, username: e.target.value }))} placeholder="Choose your username" autoComplete="username" />
                    {usernameState.status === 'ok' && <CheckCircle size={20} weight="fill" color="var(--success)" className="t5-username-ok" />}
                  </div>
                </Field>
                <div className="t5-grade-lang">
                  <Field label="Your class grade">
                    <select className="t5-input" value={signup.grade_level} onChange={(e) => setSignup((f) => ({ ...f, grade_level: e.target.value }))}>
                      {GRADES.map((grade) => <option key={grade} value={grade}>{grade}</option>)}
                    </select>
                  </Field>
                  <Field label="Your language">
                    <LanguageSelect
                      languages={languageOptions}
                      value={signup.language}
                      onChange={(e) => setSignup((f) => ({ ...f, language: e.target.value }))}
                      style={selectStyle}
                    />
                  </Field>
                </div>
                <Field label="PIN" hint="Pick 4 numbers that are easy for you to remember">
                  <input {...secretInputProps} name="learnlocal_signup_pin" className="t5-input" style={{ WebkitTextSecurity: 'disc' }} value={signup.pin} onChange={(e) => setSignup((f) => ({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 4) }))} inputMode="numeric" maxLength={4} />
                </Field>
                <Field label="Type your PIN again">
                  <input {...secretInputProps} name="learnlocal_signup_pin_confirm" className="t5-input" style={{ WebkitTextSecurity: 'disc' }} value={signup.confirmPin} onChange={(e) => setSignup((f) => ({ ...f, confirmPin: e.target.value.replace(/\D/g, '').slice(0, 4) }))} inputMode="numeric" maxLength={4} />
                </Field>
              </>
            )}

            {error && <div className="t5-form-error">{error}</div>}

            <button
              type="submit"
              disabled={busy}
              className={`t5-btn-submit ${busy ? 't5-btn-submit-busy' : 't5-btn-submit-idle'}`}
            >
              {tab === 'signin' ? <LockKey size={18} weight="duotone" /> : <UserPlus size={18} weight="duotone" />}
              {busy ? 'Just a moment...' : tab === 'signin' ? 'Sign In' : 'Create my account'}
            </button>

            {tab === 'signup' && (
              <>
                <div className="t5-divider">
                  <span className="t5-divider-line" />
                  or
                  <span className="t5-divider-line" />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const input = document.createElement('input')
                    input.type = 'file'
                    input.accept = '.zip'
                    input.onchange = (e) => handleImportFileSelect(e.target.files?.[0] || null)
                    input.click()
                  }}
                  className="t5-btn-outline"
                >
                  <FileZip size={18} weight="duotone" />
                  Bring in a saved profile
                </button>
              </>
            )}
          </form>
        </div>

        {demo?.demo_mode && demo.demo_teacher && demo.demo_student && (
          <div className="t5-demo">
            <div className="t5-demo-head">
              <Sparkle size={18} weight="fill" className="t5-accent-icon" />
              <strong className="t5-demo-title">Try the demo</strong>
            </div>
            <p className="t5-demo-sub">
              Look around a ready-made classroom with students, materials and quizzes already in place. No sign-up needed.
            </p>
            <div className="t5-demo-creds">
              <span>Teacher: <strong>{demo.demo_teacher.username}</strong>, password <strong>{demo.demo_teacher.password}</strong></span>
              <span>Student: <strong>{demo.demo_student.username}</strong>, PIN <strong>{demo.demo_student.pin}</strong></span>
            </div>
            <div className="t5-demo-btns">
              <button
                type="button"
                onClick={exploreAsTeacher}
                disabled={busy}
                className="t5-btn-submit"
                style={{ cursor: busy ? 'default' : 'pointer' }}
              >
                <UserCircle size={17} weight="duotone" />
                Explore as Teacher
              </button>
              <button
                type="button"
                onClick={exploreAsStudent}
                disabled={busy}
                className="t5-btn-outline"
                style={{ cursor: busy ? 'default' : 'pointer' }}
              >
                <Student size={17} weight="duotone" />
                Explore as Student
              </button>
            </div>
            <span className="t5-demo-note">Demo data resets from time to time.</span>
          </div>
        )}

        <GetAppBanner />

        {importModal && (
          <div className="modal-backdrop" style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', zIndex: 9999,
            padding: 16,
          }}>
            <div className="modal-panel" style={{
              background: 'var(--surface)', padding: 24, borderRadius: 'var(--radius-frame)',
              maxWidth: 420, width: '100%', display: 'grid', gap: 16,
              boxShadow: 'var(--elev-overlay)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ background: 'var(--accent-wash)', color: 'var(--accent)', padding: 8, borderRadius: 'var(--radius-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>                  <FileZip size={20} weight="duotone" />
                </div>
                <h3 className="t5-modal-box-h3">Enter your student PIN</h3>
              </div>
              <p className="t5-modal-box-sub">Type the 4 number PIN you used at your last school:</p>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                placeholder="0000"
                value={importPin}
                onChange={(e) => setImportPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="t5-pin-input"
              />
              {error && (
                <div className="t5-modal-err">
                  <WarningCircle size={16} weight="fill" className="t5-modal-err-icon" />
                  <span>{error}</span>
                </div>
              )}
              <div className="t5-modal-btns">
                <button
                  onClick={() => { setImportModal(false); setImportFile(null); setImportPin(''); setError('') }}
                  disabled={busy}
                  className="t5-btn-back"
                  style={{ opacity: busy ? 0.6 : 1, cursor: busy ? 'default' : 'pointer' }}
                >
                  Go back
                </button>
                <button
                  onClick={submitImport}
                  disabled={busy || !importPin}
                  className="t5-btn-restore"
                  style={{ opacity: (busy || !importPin) ? 0.6 : 1, cursor: (busy || !importPin) ? 'default' : 'pointer' }}
                >
                  {busy ? 'Bringing it in...' : <>Restore profile<ArrowRight size={16} weight="bold" /></>}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
      </div>
    </main>
  )
}
