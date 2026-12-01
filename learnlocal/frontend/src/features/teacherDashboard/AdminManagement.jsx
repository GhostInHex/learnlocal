import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DownloadSimple,
  FileZip,
  ShieldCheck,
  UserPlus,
  WarningCircle,
} from '@phosphor-icons/react'
import LanguageSelect from '../../components/LanguageSelect'
import Spinner from '../../components/Spinner'
import {
  listAdminTeachers, createAdminTeacher, updateAdminTeacher,
  resetAdminTeacherPassword, deactivateAdminTeacher,
  listAdminStudents, resetAdminStudentPin, createAdminStudent,
  exportStudentWithPin, importStudentArchive, deleteStudent,
} from '../../api/client'
import {
  CopyButton, SearchBox, SecretCell, ResetSecretModal,
  randomPassword, randomPin, relativeTime,
} from './DashboardWidgets'

const GRADE_LEVELS = ['Pre-K', 'K', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th']

export default function AdminManagement({ currentTeacher, allLanguages = [], isMobile = false }) {
  const [teachers, setTeachers] = useState([])
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({ display_name: '', username: '', password: randomPassword(), is_admin: false })
  const [teacherSearch, setTeacherSearch] = useState('')
  const [studentSearch, setStudentSearch] = useState('')
  const [studentForm, setStudentForm] = useState({ name: '', username: '', pin: randomPin(), grade_level: '7th', language: 'en' })
  const [studentError, setStudentError] = useState('')
  const [studentNotice, setStudentNotice] = useState('')
  const [exportOpen, setExportOpen] = useState(false)
  const [exportTarget, setExportTarget] = useState(null)
  const [exportPin, setExportPin] = useState('')
  const [exportError, setExportError] = useState('')
  const [exportBusy, setExportBusy] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importFile, setImportFile] = useState(null)
  const [importPin, setImportPin] = useState('')
  const [importError, setImportError] = useState('')
  const [importBusy, setImportBusy] = useState(false)
  const importFileInputRef = useRef(null)
  const [deletePromptOpen, setDeletePromptOpen] = useState(false)
  const [deletePromptTarget, setDeletePromptTarget] = useState(null)
  const [deletePromptBusy, setDeletePromptBusy] = useState(false)
  const [deletePromptError, setDeletePromptError] = useState('')
  const [resetModal, setResetModal] = useState(null)
  const [resetSaving, setResetSaving] = useState(false)
  const [resetError, setResetError] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [teacherRows, studentRows] = await Promise.all([listAdminTeachers(), listAdminStudents()])
      setTeachers(teacherRows)
      setStudents(studentRows)
    } catch (err) {
      setError(err.message || 'We could not load the user lists.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  async function addTeacher(e) {
    e.preventDefault()
    setError('')
    setNotice('')
    try {
      const created = await createAdminTeacher(form)
      setNotice(`Teacher account ready for ${created.display_name || created.username}. Password: ${form.password}`)
      setForm({ display_name: '', username: '', password: randomPassword(), is_admin: false })
      await load()
    } catch (err) {
      setError(err.message || 'We could not add that teacher.')
    }
  }

  function resetTeacher(teacher) {
    setNotice('')
    setError('')
    setResetError('')
    setResetModal({ kind: 'password', target: teacher })
  }

  async function toggleAdmin(teacher) {
    try {
      await updateAdminTeacher(teacher.id, { is_admin: !teacher.is_admin })
      await load()
    } catch (err) {
      setError(err.message || 'We could not change that role.')
    }
  }

  async function deactivateTeacherAccount(teacher) {
    try {
      await deactivateAdminTeacher(teacher.id)
      await load()
    } catch (err) {
      setError(err.message || 'We could not deactivate that account.')
    }
  }

  function resetPin(student) {
    setNotice('')
    setError('')
    setResetError('')
    setResetModal({ kind: 'pin', target: student })
  }

  async function submitResetSecret(value) {
    if (!resetModal) return
    setResetSaving(true)
    setResetError('')
    try {
      if (resetModal.kind === 'password') {
        await resetAdminTeacherPassword(resetModal.target.id, value)
        setNotice(`New password set for ${resetModal.target.display_name || resetModal.target.username}.`)
      } else {
        await resetAdminStudentPin(resetModal.target.id, value)
        setNotice(`New PIN set for ${resetModal.target.name || resetModal.target.username}.`)
      }
      setResetModal(null)
      await load()
    } catch (err) {
      setResetError(err.message || (resetModal.kind === 'password' ? 'We could not set a new password.' : 'We could not set a new PIN.'))
    } finally {
      setResetSaving(false)
    }
  }

  function openExport(student) {
    setExportTarget(student)
    setExportPin('')
    setExportError('')
    setExportOpen(true)
  }

  async function submitExport() {
    if (!exportTarget || !exportPin) return
    setExportBusy(true)
    setExportError('')
    try {
      await exportStudentWithPin(exportTarget.id, exportPin)
      setExportOpen(false)
      setExportTarget(null)
      setExportPin('')
      setDeletePromptTarget(exportTarget)
      setDeletePromptError('')
      setDeletePromptOpen(true)
    } catch (err) {
      setExportError(err.message || 'We could not prepare that download.')
    } finally {
      setExportBusy(false)
    }
  }

  async function confirmDeleteAfterExport() {
    if (!deletePromptTarget) return
    setDeletePromptBusy(true)
    setDeletePromptError('')
    try {
      await deleteStudent(deletePromptTarget.id)
      setDeletePromptOpen(false)
      setDeletePromptTarget(null)
      setNotice(`Removed ${deletePromptTarget.name || deletePromptTarget.username} after the download finished.`)
      await load()
    } catch (err) {
      setDeletePromptError(err.message || 'We could not remove that record.')
    } finally {
      setDeletePromptBusy(false)
    }
  }

  function openImportPicker() {
    importFileInputRef.current?.click()
  }

  function handleImportFileSelect(file) {
    if (!file) return
    setImportFile(file)
    setImportPin('')
    setImportError('')
    setImportOpen(true)
  }

  async function submitImport() {
    if (!importFile || !importPin) return
    setImportBusy(true)
    setImportError('')
    try {
      await importStudentArchive({ file: importFile, pin: importPin })
      setStudentNotice(`Student profile restored from ${importFile.name}.`)
      setImportOpen(false)
      setImportFile(null)
      setImportPin('')
      await load()
    } catch (err) {
      setImportError(err.message || 'We could not restore that profile.')
    } finally {
      setImportBusy(false)
    }
  }

  async function addStudent(e) {
    e.preventDefault()
    setStudentError('')
    setStudentNotice('')
    try {
      const created = await createAdminStudent(studentForm)
      setStudentNotice(`Student account ready for ${created.name} (${created.username}). PIN: ${studentForm.pin}`)
      setStudentForm({ name: '', username: '', pin: randomPin(), grade_level: '7th', language: 'en' })
      await load()
    } catch (err) {
      setStudentError(err.message || 'We could not add that student.')
    }
  }

  const teacherRows = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase()
    if (!q) return teachers
    return teachers.filter((teacher) => [
      teacher.display_name,
      teacher.username,
      teacher.is_admin ? 'admin' : 'teacher',
      teacher.is_active ? 'active' : 'inactive',
    ].some((value) => String(value || '').toLowerCase().includes(q)))
  }, [teachers, teacherSearch])

  const studentRows = useMemo(() => {
    const q = studentSearch.trim().toLowerCase()
    if (!q) return students
    return students.filter((student) => [
      student.name,
      student.username,
      student.pin_visible,
      student.grade_level,
      student.language,
    ].some((value) => String(value || '').toLowerCase().includes(q)))
  }, [students, studentSearch])

  return (
    <main style={{ maxWidth: 1180, margin: '0 auto', padding: '24px 16px', display: 'grid', gap: 22 }}>
      <input
        ref={importFileInputRef}
        type="file"
        accept=".zip"
        onChange={(e) => handleImportFileSelect(e.target.files?.[0] || null)}
        style={{ display: 'none' }}
      />
      {resetModal && (
        <ResetSecretModal
          kind={resetModal.kind}
          targetName={resetModal.kind === 'password'
            ? (resetModal.target.display_name || resetModal.target.username || 'Teacher')
            : (resetModal.target.name || resetModal.target.username || 'Student')}
          saving={resetSaving}
          error={resetError}
          onClose={() => {
            if (resetSaving) return
            setResetModal(null)
            setResetError('')
          }}
          onSubmit={submitResetSecret}
        />
      )}
      <section style={{ display: 'grid', gap: 10 }}>
        <h1 style={{ margin: 0, fontSize: '1.3rem', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={24} weight="duotone" />
          Manage Teachers and Students
        </h1>
        {notice && (
          <div style={{ border: '1px solid var(--color-success)', borderRadius: 'var(--radius-frame)', padding: 10, color: 'var(--color-success)', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>{notice}</span>
            <CopyButton value={notice.split(': ').pop()} label="Copy these details" />
          </div>
        )}
        {error && <div style={{ color: 'var(--danger)' }}>{error}</div>}
      </section>

      <h2 style={{ margin: 0, fontSize: '1.1rem', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        <UserPlus size={20} weight="duotone" />
        Add a Teacher Account
      </h2>

      <form
        onSubmit={addTeacher}
        style={{
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-frame)',
          background: 'var(--color-surface)',
          padding: 16,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'end',
        }}
      >
        <label className="td-field" style={{ flex: '1 1 220px', minWidth: 0 }}>
          Name shown in the app
          <input value={form.display_name} onChange={(e) => setForm((f) => ({ ...f, display_name: e.target.value }))} className="td-input" />
        </label>
        <label className="td-field" style={{ flex: '1 1 220px', minWidth: 0 }}>
          Username
          <input value={form.username} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} className="td-input" />
        </label>
        <label className="td-field" style={{ flex: '1.2 1 320px', minWidth: 0 }}>
          Password
          <span style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 8, minWidth: 0 }}>
            <input value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} className="td-input" />
            <button type="button" onClick={() => setForm((f) => ({ ...f, password: randomPassword() }))} className="td-compact-btn">Auto-generate</button>
          </span>
        </label>
        <div className="td-field" style={{ flex: '0 1 260px', minWidth: 220 }}>
          Role
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-soft)', overflow: 'hidden', minHeight: 44 }}>
            {[
              [false, 'Teacher'],
              [true, 'Admin'],
            ].map(([value, label]) => (
              <button
                key={label}
                type="button"
                onClick={() => setForm((f) => ({ ...f, is_admin: value }))}
                style={{
                  border: 'none',
                  borderRight: value ? 'none' : '1px solid var(--color-border)',
                  background: form.is_admin === value ? 'var(--color-primary)' : 'var(--color-surface-2)',
                  color: form.is_admin === value ? 'var(--text-inverse)' : 'var(--color-text-muted)',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <button type="submit" className="td-cta-btn" style={{ minHeight: 44, justifyContent: 'center', fontWeight: 500, flex: '0 0 190px' }}>
          <UserPlus size={15} />
          Create Account
        </button>
      </form>

      {/* ── Add Student ─────────────────────────────────────────── */}
      <section style={{ display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <UserPlus size={20} weight="duotone" />
            Add a Student Account
          </h2>
          <button type="button" onClick={openImportPicker} className="td-cta-btn" style={{ minHeight: 32, display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 500 }}>
            <FileZip size={16} weight="duotone" />
            Restore Student Data
          </button>
        </div>
        {studentNotice && (
          <div style={{ border: '1px solid var(--color-success)', borderRadius: 'var(--radius-frame)', padding: 10, color: 'var(--color-success)', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>{studentNotice}</span>
            <CopyButton value={studentNotice.split(': ').pop()} label="Copy these details" />
          </div>
        )}
        {studentError && <div style={{ color: 'var(--danger)', fontSize: '0.86rem' }}>{studentError}</div>}
      </section>

      <form
        onSubmit={addStudent}
        style={{
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-frame)',
          background: 'var(--color-surface)',
          padding: 16,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          alignItems: 'end',
        }}
      >
        <label className="td-field" style={{ flex: '1 1 220px', minWidth: 0 }}>
          Student's full name
          <input
            value={studentForm.name}
            onChange={(e) => setStudentForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="Type the student's name"
            className="td-input"
          />
        </label>
        <label className="td-field" style={{ flex: '1 1 200px', minWidth: 0 }}>
          Username
          <input
            value={studentForm.username}
            onChange={(e) => setStudentForm((f) => ({ ...f, username: e.target.value }))}
            placeholder="student123"
            className="td-input"
          />
        </label>
        <label className="td-field" style={{ flex: '1 1 220px', minWidth: 0 }}>
          Sign-in PIN (4 numbers)
          <span style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 8 }}>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={studentForm.pin}
              onChange={(e) => setStudentForm((f) => ({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
              className="td-input"
            />
            <button type="button" onClick={() => setStudentForm((f) => ({ ...f, pin: randomPin() }))} className="td-compact-btn">Auto-generate</button>
          </span>
        </label>
        <label className="td-field" style={{ flex: '0 1 160px', minWidth: 0 }}>
          Grade
          <select
            value={studentForm.grade_level}
            onChange={(e) => setStudentForm((f) => ({ ...f, grade_level: e.target.value }))}
            className="td-input"
          >
            {GRADE_LEVELS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
        <label className="td-field" style={{ flex: '0 1 200px', minWidth: 0 }}>
          Language
          <LanguageSelect
            languages={allLanguages.length > 0 ? allLanguages : [{ code: 'en', name: 'English', flag: 'GB', group: 'top' }]}
            value={studentForm.language}
            onChange={(e) => setStudentForm((f) => ({ ...f, language: e.target.value }))}
            format="code"
            style={{
              minHeight: 44,
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-soft)',
              padding: '9px 11px',
              background: 'var(--color-surface-2)',
              color: 'var(--color-text)',
              width: '100%',
              minWidth: 0,
              boxSizing: 'border-box',
            }}
          />
        </label>
        <button type="submit" className="td-cta-btn" style={{ minHeight: 44, justifyContent: 'center', fontWeight: 500, flex: '0 0 190px' }}>
          <UserPlus size={15} />
          Create Account
        </button>
      </form>

      {loading ? <Spinner /> : (
        <>
          <section style={{ display: 'grid', gap: 10 }}>
            <div className="td-section-head">
              <div>
                <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Teachers</h2>
                <div style={{ color: 'var(--color-text-muted)', fontSize: '0.82rem', marginTop: 3 }}>
                  {teacherRows.length} of {teachers.length} shown
                </div>
              </div>
              <SearchBox value={teacherSearch} onChange={setTeacherSearch} placeholder="Find a teacher by name..." />
            </div>
            <div className="td-table-wrap">
              {isMobile ? (
                <div style={{ display: 'grid', gap: 10, padding: 10 }}>
                  {teacherRows.length === 0 ? (
                    <div style={{ padding: 18, color: 'var(--color-text-muted)', textAlign: 'center' }}>No teacher matches that search.</div>
                  ) : teacherRows.map((teacher) => (
                    <article key={teacher.id} style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', background: 'var(--color-surface-2)', padding: 12, display: 'grid', gap: 10, opacity: teacher.is_active ? 1 : 0.55 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 500, wordBreak: 'break-word' }}>{teacher.display_name || teacher.username}</div>
                          <div style={{ color: 'var(--color-text-muted)', fontSize: '0.82rem', marginTop: 2 }}>{teacher.username}</div>
                        </div>
                        <span style={{ fontSize: 'var(--type-label-sm)', fontWeight: 500, color: 'var(--color-primary)', background: 'var(--accent-soft)', borderRadius: 'var(--radius-full)', padding: '4px 8px', flexShrink: 0 }}>{teacher.is_admin ? 'Admin' : 'Teacher'}</span>
                      </div>
                      <div style={{ display: 'grid', gap: 8, fontSize: '0.86rem' }}>
                        <div><span style={{ color: 'var(--color-text-muted)' }}>Starting password: </span><SecretCell value={teacher.initial_password} /></div>
                        <div><span style={{ color: 'var(--color-text-muted)' }}>Last signed in: </span>{relativeTime(teacher.last_login)}</div>
                      </div>
                      <div style={{ display: 'grid', gap: 8 }}>
                        <button type="button" onClick={() => resetTeacher(teacher)} className="td-compact-btn" style={{ justifyContent: 'center' }}>Set New Password</button>
                        <button type="button" onClick={() => toggleAdmin(teacher)} className="td-compact-btn" style={{ justifyContent: 'center' }}>{teacher.is_admin ? 'Remove Admin Access' : 'Give Admin Access'}</button>
                        <button
                          type="button"
                          disabled={teacher.id === currentTeacher?.teacher_id || !teacher.is_active}
                          onClick={() => deactivateTeacherAccount(teacher)}
                          className="td-compact-btn"
                          style={{ justifyContent: 'center', opacity: teacher.id === currentTeacher?.teacher_id || !teacher.is_active ? 0.45 : 1 }}
                        >
                          Deactivate
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 820 }}>
              <thead>
                <tr>{['Name', 'Username', 'Starting Password', 'Role', 'Last Signed In', 'Actions'].map((h) => <th key={h} className="td-th">{h}</th>)}</tr>
              </thead>
              <tbody>
                {teacherRows.length === 0 ? (
                  <tr><td colSpan={6} className="td-td" style={{ color: 'var(--color-text-muted)', textAlign: 'center' }}>No teacher matches that search.</td></tr>
                ) : teacherRows.map((teacher) => (
                  <tr key={teacher.id} style={{ opacity: teacher.is_active ? 1 : 0.55 }}>
                    <td className="td-td">{teacher.display_name || '—'}</td>
                    <td className="td-td">{teacher.username}</td>
                    <td className="td-td"><SecretCell value={teacher.initial_password} /></td>
                    <td className="td-td">{teacher.is_admin ? 'Admin' : 'Teacher'}</td>
                    <td className="td-td">{relativeTime(teacher.last_login)}</td>
                    <td className="td-td td-action-cell">
                      <button type="button" onClick={() => resetTeacher(teacher)} className="td-compact-btn">Set New Password</button>
                      <button type="button" onClick={() => toggleAdmin(teacher)} className="td-compact-btn" style={{ minWidth: 128, justifyContent: 'center' }}>{teacher.is_admin ? 'Remove Admin Access' : 'Give Admin Access'}</button>
                      <button
                        type="button"
                        disabled={teacher.id === currentTeacher?.teacher_id || !teacher.is_active}
                        onClick={() => deactivateTeacherAccount(teacher)}
                        className="td-compact-btn"
                        style={{ opacity: teacher.id === currentTeacher?.teacher_id || !teacher.is_active ? 0.45 : 1 }}
                      >
                        Deactivate
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
              )}
            </div>
          </section>

          <section style={{ display: 'grid', gap: 10 }}>
            <div className="td-section-head">
              <div>
                <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Students (Admin View)</h2>
                <div style={{ color: 'var(--color-text-muted)', fontSize: '0.82rem', marginTop: 3 }}>
                  {studentRows.length} of {students.length} shown
                </div>
              </div>
              <SearchBox value={studentSearch} onChange={setStudentSearch} placeholder="Find a student by name..." />
            </div>
            <div className="td-table-wrap">
              {isMobile ? (
                <div style={{ display: 'grid', gap: 10, padding: 10 }}>
                  {studentRows.length === 0 ? (
                    <div style={{ padding: 18, color: 'var(--color-text-muted)', textAlign: 'center' }}>No student matches that search.</div>
                  ) : studentRows.map((student) => (
                    <article key={student.id} style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', background: 'var(--color-surface-2)', padding: 12, display: 'grid', gap: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 500, wordBreak: 'break-word' }}>{student.name}</div>
                          <div style={{ color: 'var(--color-text-muted)', fontSize: '0.82rem', marginTop: 2 }}>{student.username || 'No username set'}</div>
                        </div>
                        <span style={{ fontSize: 'var(--type-label-sm)', fontWeight: 500, color: 'var(--color-primary)', background: 'var(--accent-soft)', borderRadius: 'var(--radius-full)', padding: '4px 8px', flexShrink: 0 }}>{student.grade_level}</span>
                      </div>
                      <div style={{ display: 'grid', gap: 8, fontSize: '0.86rem' }}>
                        <div><span style={{ color: 'var(--color-text-muted)' }}>PIN: </span><SecretCell value={student.pin_visible} /></div>
                        <div><span style={{ color: 'var(--color-text-muted)' }}>Language: </span>{student.language}</div>
                        <div><span style={{ color: 'var(--color-text-muted)' }}>Last in class: </span>{relativeTime(student.last_active)}</div>
                      </div>
                      <div style={{ display: 'grid', gap: 8 }}>
                        <button type="button" onClick={() => resetPin(student)} className="td-compact-btn" style={{ justifyContent: 'center' }}>Set New PIN</button>
                        <button type="button" onClick={() => openExport(student)} className="td-compact-btn" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                          <DownloadSimple size={14} weight="bold" />
                          Download Student Data
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 820 }}>
                <thead>
                  <tr>{['Name', 'Username', 'PIN', 'Grade', 'Language', 'Last in Class', 'Actions'].map((h) => <th key={h} className="td-th">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {studentRows.length === 0 ? (
                    <tr><td colSpan={7} className="td-td" style={{ color: 'var(--color-text-muted)', textAlign: 'center' }}>No student matches that search.</td></tr>
                  ) : studentRows.map((student) => (
                    <tr key={student.id}>
                      <td className="td-td">{student.name}</td>
                      <td className="td-td">{student.username || '—'}</td>
                      <td className="td-td"><SecretCell value={student.pin_visible} /></td>
                      <td className="td-td">{student.grade_level}</td>
                      <td className="td-td">{student.language}</td>
                      <td className="td-td">{relativeTime(student.last_active)}</td>
                      <td className="td-td">
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button type="button" onClick={() => resetPin(student)} className="td-compact-btn">Set New PIN</button>
                          <button type="button" onClick={() => openExport(student)} className="td-compact-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <DownloadSimple size={14} weight="bold" />
                            Download Student Data
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              )}
            </div>
          </section>

          {exportOpen && (
            <div style={{ position: 'fixed', inset: 0, background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', zIndex: 9999, padding: 16 }}>
              <div style={{ background: 'var(--color-surface)', borderRadius: 'var(--radius-frame)', padding: 24, width: '100%', maxWidth: 420, maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', boxShadow: '0 18px 48px var(--elev-overlay)', display: 'grid', gap: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ background: 'var(--accent-wash)', color: 'var(--color-primary)', padding: 10, borderRadius: 'var(--radius-frame)', display: 'inline-flex' }}>
                    <DownloadSimple size={20} weight="duotone" />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Download Student Data</h3>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>{exportTarget?.name || exportTarget?.username || 'Selected student'}</div>
                  </div>
                </div>
                <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>Enter this student's PIN to download their encrypted ZIP file.</p>
                <input
                  value={exportPin}
                  onChange={(e) => setExportPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  maxLength={4}
                  inputMode="numeric"
                  placeholder="0000"
                  className="td-input"
                  style={{ textAlign: 'center', letterSpacing: 4, fontSize: '1rem', fontWeight: 500 }}
                />
                {exportError && <div style={{ background: 'var(--warn-wash)', color: 'var(--warn-text)', borderRadius: 'var(--radius-frame)', padding: 10, fontSize: '0.85rem' }}>{exportError}</div>}
                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" onClick={() => { setExportOpen(false); setExportTarget(null); setExportPin(''); setExportError('') }} className="td-refresh-btn" style={{ flex: 1, minHeight: 44 }}>Cancel</button>
                  <button type="button" onClick={submitExport} disabled={exportBusy || !exportPin} className="td-cta-btn" style={{ flex: 1, minHeight: 44, justifyContent: 'center', opacity: exportBusy || !exportPin ? 0.7 : 1 }}>
                    {exportBusy ? 'Preparing...' : 'Download ZIP'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {importOpen && (
            <div style={{ position: 'fixed', inset: 0, background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', zIndex: 9999, padding: 16 }}>
              <div style={{ background: 'var(--color-surface)', borderRadius: 'var(--radius-frame)', padding: 24, width: '100%', maxWidth: 420, maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', boxShadow: '0 18px 48px var(--elev-overlay)', display: 'grid', gap: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ background: 'var(--accent-wash)', color: 'var(--color-primary)', padding: 10, borderRadius: 'var(--radius-frame)', display: 'inline-flex' }}>
                    <FileZip size={20} weight="duotone" />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Restore Student Data</h3>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>{importFile?.name || 'ZIP file chosen'}</div>
                  </div>
                </div>
                <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>Enter the PIN this student used in the file you are restoring.</p>
                <input
                  value={importPin}
                  onChange={(e) => setImportPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  maxLength={4}
                  inputMode="numeric"
                  placeholder="0000"
                  className="td-input"
                  style={{ textAlign: 'center', letterSpacing: 4, fontSize: '1rem', fontWeight: 500 }}
                />
                {importError && <div style={{ background: 'var(--warn-wash)', color: 'var(--warn-text)', borderRadius: 'var(--radius-frame)', padding: 10, fontSize: '0.85rem' }}>{importError}</div>}
                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" onClick={() => { setImportOpen(false); setImportFile(null); setImportPin(''); setImportError('') }} className="td-refresh-btn" style={{ flex: 1, minHeight: 44 }}>Cancel</button>
                  <button type="button" onClick={submitImport} disabled={importBusy || !importPin} className="td-cta-btn" style={{ flex: 1, minHeight: 44, justifyContent: 'center', opacity: importBusy || !importPin ? 0.7 : 1 }}>
                    {importBusy ? 'Restoring...' : 'Restore ZIP'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {deletePromptOpen && (
            <div style={{ position: 'fixed', inset: 0, background: 'var(--surface-overlay)', display: 'grid', placeItems: 'center', zIndex: 10000, padding: 16 }}>
              <div style={{ background: 'var(--color-surface)', borderRadius: 'var(--radius-frame)', padding: 24, width: '100%', maxWidth: 420, maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', boxShadow: '0 18px 48px var(--elev-overlay)', display: 'grid', gap: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ background: 'var(--fail-wash)', color: 'var(--fail-text)', padding: 10, borderRadius: 'var(--radius-frame)', display: 'inline-flex' }}>
                    <WarningCircle size={20} weight="duotone" />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Remove this student record?</h3>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>{deletePromptTarget?.name || deletePromptTarget?.username || 'Selected student'}</div>
                  </div>
                </div>
                <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>The ZIP file is downloaded. Would you like to remove this student's record from LearnLocal now?</p>
                {deletePromptError && <div style={{ background: 'var(--warn-wash)', color: 'var(--warn-text)', borderRadius: 'var(--radius-frame)', padding: 10, fontSize: '0.85rem' }}>{deletePromptError}</div>}
                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" onClick={() => { setDeletePromptOpen(false); setDeletePromptTarget(null); setDeletePromptError('') }} className="td-refresh-btn" style={{ flex: 1, minHeight: 44 }} disabled={deletePromptBusy}>Keep the Record</button>
                  <button type="button" onClick={confirmDeleteAfterExport} disabled={deletePromptBusy} className="td-cta-btn" style={{ flex: 1, minHeight: 44, justifyContent: 'center', background: 'var(--color-primary)', opacity: deletePromptBusy ? 0.7 : 1 }}>
                    {deletePromptBusy ? 'Removing...' : 'Delete It'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </main>
  )
}
