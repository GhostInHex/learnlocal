import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { createTeacherQuiz, listTeacherQuizzes, listStudents, createLiveGame, generateTeacherQuiz, uploadMaterial } from '../api/client'
import { CheckCircle, ClipboardText, HourglassHigh, RocketLaunch, Sparkle, Lightning } from '@phosphor-icons/react'
import SubjectComboInput from '../components/SubjectComboInput'

const BLANK_QUESTION = { question: '', options: ['', '', '', ''], correct_answer: '', explanation: '' }

const AI_TABS = [
  { key: 'paste', label: 'Paste text' },
  { key: 'upload', label: 'Upload file' },
  { key: 'topic', label: 'Topic only' },
]
const NUM_OPTIONS = [3, 5, 8, 10]
const DIFFICULTIES = ['Easy', 'Medium', 'Hard']
const ACCEPT = '.pdf,.txt,application/pdf,text/plain'

function QuestionForm({ q, idx, onChange, onRemove }) {
  function updateOption(oi, val) {
    const opts = [...q.options]
    opts[oi] = val
    onChange({ ...q, options: opts })
  }

  return (
    <div style={{
      background: 'var(--color-surface-2)', border: '1px solid var(--color-border)',
      borderRadius: 'var(--radius-soft)', padding: '16px', marginBottom: 16,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
        <span style={{ fontWeight: 500, fontSize: '0.9rem' }}>Question {idx + 1}</span>
        {idx > 0 && (
          <button onClick={onRemove} style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: '0.85rem' }}>
            Remove question
          </button>
        )}
      </div>

      <textarea
        value={q.question}
        onChange={e => onChange({ ...q, question: e.target.value })}
        placeholder="Write your question here"
        rows={2}
        style={{
          width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-soft)',
          border: '1px solid var(--color-border)', background: 'var(--color-surface)',
          color: 'var(--color-text)', fontSize: '0.9rem', resize: 'vertical', boxSizing: 'border-box', marginBottom: 10,
        }}
      />

      <div style={{ marginBottom: 10 }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: 6 }}>Answer choices - select the one that is correct</div>
        {q.options.map((opt, oi) => (
          <div key={oi} style={{ display: 'flex', gap: 8, marginBottom: 6, alignItems: 'center' }}>
            <input
              type="radio"
              name={`correct-${idx}`}
              checked={q.correct_answer === opt && opt !== ''}
              onChange={() => onChange({ ...q, correct_answer: opt })}
              style={{ flexShrink: 0, width: 18, height: 18, cursor: 'pointer' }}
              title="Mark this as the correct answer"
            />
            <input
              value={opt}
              onChange={e => updateOption(oi, e.target.value)}
              placeholder={`Option ${oi + 1}`}
              style={{
                flex: 1, padding: '7px 11px', borderRadius: 'var(--radius-soft)',
                border: `1px solid ${q.correct_answer === opt && opt !== '' ? 'var(--color-success)' : 'var(--color-border)'}`,
                background: 'var(--color-surface)', color: 'var(--color-text)', fontSize: '0.9rem',
              }}
            />
          </div>
        ))}
        {q.correct_answer && (
          <div style={{ fontSize: '0.78rem', color: 'var(--color-success)', marginTop: 4 }}>
            Correct answer: "{q.correct_answer}"
          </div>
        )}
      </div>

      <div>
        <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: 4 }}>Feedback to show after students answer</div>
        <input
          value={q.explanation}
          onChange={e => onChange({ ...q, explanation: e.target.value })}
          placeholder="e.g. A fraction is part of a whole. Think about how the whole is shared out."
          style={{
            width: '100%', padding: '7px 11px', borderRadius: 'var(--radius-soft)',
            border: '1px solid var(--color-border)', background: 'var(--color-surface)',
            color: 'var(--color-text)', fontSize: '0.9rem', boxSizing: 'border-box',
          }}
        />
      </div>
    </div>
  )
}

function QuizPreview({ title, subject, questions }) {
  const valid = questions.filter(q => q.question && q.correct_answer && q.options.some(o => o))
  return (
    <div style={{
      background: 'var(--color-surface-2)', border: '1px solid var(--color-border)',
      borderRadius: 'var(--radius-frame)', padding: '24px 16px',
    }}>
      <div style={{ fontWeight: 500, marginBottom: 4 }}>{title || '(No title yet)'}</div>
      {subject && <div style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem', marginBottom: 12 }}>{subject}</div>}
      {valid.length === 0 ? (
        <p style={{ color: 'var(--color-text-hint)', fontSize: '0.85rem' }}>Finish at least one question and it will appear here.</p>
      ) : valid.map((q, i) => (
        <div key={i} style={{ marginBottom: 14 }}>
          <div style={{ fontSize: '0.9rem', fontWeight: 500, marginBottom: 6 }}>{i + 1}. {q.question}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {q.options.filter(o => o).map((opt, oi) => (
              <div key={oi} style={{
                padding: '8px 12px', borderRadius: 'var(--radius-inner)', fontSize: '0.85rem',
                background: opt === q.correct_answer ? 'var(--hue-5-wash)' : 'var(--color-surface)',
                color: opt === q.correct_answer ? 'var(--hue-5-label)' : 'var(--color-text)',
                border: '1px solid var(--color-border)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}>
                <span>{opt}</span>
                {opt === q.correct_answer ? <CheckCircle size={14} weight="fill" /> : null}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export default function TeacherQuizBuilder({ embedded = false }) {
  const navigate = useNavigate()
  const qc = useQueryClient()

  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState('')
  const [assignedTo, setAssignedTo] = useState('all')
  const [questions, setQuestions] = useState([{ ...BLANK_QUESTION }])
  const [error, setError] = useState('')
  const [showPreview, setShowPreview] = useState(false)
  const [quizSearch, setQuizSearch] = useState('')
  const [launchingId, setLaunchingId] = useState(null)
  const [ai, setAi] = useState({ tab: 'paste', text: '', file: null, fileTitle: '', topic: '', numQuestions: 5, difficulty: 'Medium', pending: false, error: '', notice: '' })

  const { data: students } = useQuery({ queryKey: ['students'], queryFn: listStudents })
  const { data: quizzes, isLoading } = useQuery({
    queryKey: ['teacher-quizzes'],
    queryFn: listTeacherQuizzes,
    refetchInterval: 15000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  })

  const filteredQuizzes = useMemo(() => {
    const q = quizSearch.trim().toLowerCase()
    const rows = quizzes || []
    if (!q) return rows
    return rows.filter((quiz) => [
      quiz.title,
      quiz.subject,
      quiz.created_by_username,
      quiz.created_by_display_name,
      quiz.created_by,
    ].some((value) => String(value || '').toLowerCase().includes(q)))
  }, [quizzes, quizSearch])

  const mutation = useMutation({
    mutationFn: createTeacherQuiz,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['teacher-quizzes'] })
      setTitle('')
      setSubject('')
      setAssignedTo('all')
      setQuestions([{ ...BLANK_QUESTION }])
      setError('')
    },
    onError: err => setError(err.message),
  })

  function updateQuestion(idx, updated) {
    setQuestions(qs => qs.map((q, i) => i === idx ? updated : q))
  }

  function addQuestion() {
    setQuestions(qs => [...qs, { ...BLANK_QUESTION }])
  }

  function removeQuestion(idx) {
    setQuestions(qs => qs.filter((_, i) => i !== idx))
  }

  async function handleGenerateQuiz() {
    if (ai.tab === 'paste' && !ai.text.trim()) { setAi(a => ({ ...a, error: 'Paste some text first, even one line works.' })); return }
    if (ai.tab === 'upload' && !ai.file) { setAi(a => ({ ...a, error: 'Choose a file first.' })); return }
    if (ai.tab === 'topic' && !ai.topic.trim()) { setAi(a => ({ ...a, error: 'Type a topic first.' })); return }

    setAi(a => ({ ...a, pending: true, error: '', notice: '' }))
    try {
      const base = { num_questions: ai.numQuestions, difficulty: ai.difficulty.toLowerCase(), options_count: 4, ...(title.trim() ? { title: title.trim() } : {}), ...(subject.trim() ? { subject: subject.trim() } : {}) }
      let body
      if (ai.tab === 'paste') {
        body = { ...base, text: ai.text.trim() }
      } else if (ai.tab === 'topic') {
        body = { ...base, topic: ai.topic.trim() }
      } else {
        const uploaded = await uploadMaterial({ file: ai.file, title: ai.fileTitle.trim() || title.trim() || ai.file.name, subject: subject.trim() || undefined })
        const materialId = uploaded.id || uploaded.material_id || uploaded._id
        if (!materialId) throw new Error('Upload did not return a material id.')
        body = { ...base, material_id: materialId }
      }

      const res = await generateTeacherQuiz(body)
      const returned = Array.isArray(res.questions) ? res.questions : []
      if (!returned.length) throw new Error('The AI returned no questions. Try again or paste more text.')

      const mapped = returned.map(q => {
        const opts = Array.isArray(q.options) ? q.options.map(o => String(o)) : []
        // Pad to 4 slots without dropping a correct answer that sits beyond slot 4.
        const correct = q.correct_answer || ''
        const ci = opts.findIndex(o => o.toLowerCase() === correct.toLowerCase())
        let options
        if (ci >= 4) {
          // Move correct into slot 4 range so it's always visible/selectable.
          const safe = [opts[0] || '', opts[1] || '', opts[2] || '', opts[3] || '', ...opts.slice(4)]
          options = safe
        } else {
          options = [opts[0] || '', opts[1] || '', opts[2] || '', opts[3] || ''].concat(opts.slice(4))
        }
        return { question: q.question || '', options, correct_answer: correct, explanation: q.explanation || '' }
      })

      setQuestions(mapped)
      if (res.title) setTitle(res.title)
      if (res.subject) setSubject(res.subject)
      setShowPreview(true)
      setAi(a => ({ ...a, pending: false, notice: 'AI quiz ready — review then Save and Assign Quiz.' }))
      if (typeof document !== 'undefined') {
        const el = document.querySelector('form')
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    } catch (err) {
      setAi(a => ({ ...a, pending: false, error: err.message || 'AI generation failed. Try again.' }))
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (!title.trim()) { setError('Your quiz needs a title.'); return }
    if (!subject.trim()) { setError('Please add a subject. Pick one from the list, or press Add to confirm a new subject.'); return }

    const valid = questions.filter(q => q.question.trim() && q.correct_answer && q.options.filter(o => o.trim()).length >= 2 && q.options.some(o => o === q.correct_answer))
    if (valid.length === 0) {
      setError('Add at least one finished question. Each one needs the question itself, two or more choices, and a correct answer selected.')
      return
    }

    setError('')
    const cleanQuestions = valid.map(q => ({
      question: q.question.trim(),
      options: q.options.filter(o => o.trim()),
      correct_answer: q.correct_answer,
      explanation: q.explanation.trim(),
    }))

    mutation.mutate({ title: title.trim(), subject: subject.trim() || undefined, questions: cleanQuestions, assigned_to: assignedTo })
  }

  async function launchGame(quizId) {
    setLaunchingId(quizId)
    try {
      const result = await createLiveGame(quizId)
      navigate(`/teacher/live-quiz/${result.game_id}`)
    } catch (err) {
      alert(err.message || 'We could not start the live quiz.')
    } finally {
      setLaunchingId(null)
    }
  }

  const inputStyle = {
    width: '100%', padding: '12px 16px', borderRadius: 'var(--radius-soft)',
    border: '1px solid var(--color-border)', background: 'var(--color-surface-2)',
    color: 'var(--color-text)', fontSize: '1rem', boxSizing: 'border-box',
  }
  const card = { background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-frame)', padding: '24px 16px', marginBottom: 24 }
  const sectionHead = { fontSize: '1rem', fontWeight: 500, marginBottom: 16, marginTop: 0 }

  const content = (
    <>
      {!embedded && (
        <header style={{ padding: '16px 24px', borderBottom: '1px solid var(--color-border)', background: 'var(--color-surface)', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontWeight: 500, fontSize: '1.05rem' }}>Build a Quiz</span>
        </header>
      )}

      <main style={{ maxWidth: embedded ? 1040 : 900, margin: '0 auto', padding: embedded ? 0 : '24px 16px', display: 'grid', gridTemplateColumns: showPreview ? '1fr 1fr' : '1fr', gap: 24, width: '100%', boxSizing: 'border-box' }}>
        {embedded && (
          <section style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 10 }}>
            <ClipboardText size={24} weight="duotone" color="var(--color-text)" />
            <h1 style={{ margin: 0, fontSize: '1.3rem', color: 'var(--color-text)' }}>Build a Quiz</h1>
          </section>
        )}

        <div>
          {/* Builder form */}
          <section style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ ...sectionHead, marginBottom: 0 }}>Create a New Quiz</h2>
              <button
                onClick={() => setShowPreview(p => !p)}
                style={{ padding: '8px 16px', background: 'transparent', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-soft)', color: 'var(--color-text-muted)', cursor: 'pointer', fontSize: '0.85rem' }}
              >
                {showPreview ? 'Hide preview' : 'Show preview'}
              </button>
            </div>

            <div style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', padding: 16, backgroundColor: 'var(--color-surface-2)', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <Sparkle size={18} color="var(--color-primary)" />
                <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>Generate quiz with AI</span>
                <Lightning size={16} color="var(--color-primary)" />
              </div>

              <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                {AI_TABS.map(t => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setAi(a => ({ ...a, tab: t.key, error: '' }))}
                    style={{
                      padding: '6px 14px', borderRadius: 'var(--radius-md)', fontSize: '0.85rem', cursor: 'pointer',
                      border: '1px solid var(--color-border)',
                      background: ai.tab === t.key ? 'var(--color-primary)' : 'var(--color-surface)',
                      color: ai.tab === t.key ? 'var(--text-inverse)' : 'var(--color-text-muted)',
                      fontWeight: ai.tab === t.key ? 600 : 400,
                    }}
                  >{t.label}</button>
                ))}
              </div>

              {ai.tab === 'paste' && (
                <div>
                  <textarea
                    value={ai.text}
                    onChange={e => setAi(a => ({ ...a, text: e.target.value }))}
                    placeholder="Paste any text — even one line works."
                    rows={5}
                    disabled={ai.pending}
                    style={{ ...inputStyle, resize: 'vertical', fontSize: '0.9rem' }}
                  />
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-hint)', marginTop: 4 }}>{ai.text.length} characters</div>
                </div>
              )}

              {ai.tab === 'upload' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <label htmlFor="ai-file-input" style={{ display: 'block', border: '2px dashed var(--color-border)', borderRadius: 'var(--radius-md)', padding: '20px 16px', textAlign: 'center', cursor: 'pointer', background: 'var(--color-surface)' }}>
                    {ai.file ? (
                      <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--color-primary)' }}>{ai.file.name}</span>
                    ) : (
                      <span style={{ color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>Choose a file (PDF or TXT)</span>
                    )}
                  </label>
                  <input
                    id="ai-file-input"
                    type="file"
                    accept={ACCEPT}
                    disabled={ai.pending}
                    style={{ display: 'none' }}
                    onChange={e => { const f = e.target.files?.[0] || null; setAi(a => ({ ...a, file: f, fileTitle: f && !a.fileTitle ? f.name.replace(/\.[^.]+$/, '') : a.fileTitle })); e.target.value = '' }}
                  />
                  <input
                    value={ai.fileTitle}
                    onChange={e => setAi(a => ({ ...a, fileTitle: e.target.value }))}
                    placeholder="File title (optional)"
                    disabled={ai.pending}
                    style={{ ...inputStyle, fontSize: '0.9rem' }}
                  />
                </div>
              )}

              {ai.tab === 'topic' && (
                <input
                  value={ai.topic}
                  onChange={e => setAi(a => ({ ...a, topic: e.target.value }))}
                  placeholder="e.g. Water cycle"
                  disabled={ai.pending}
                  style={{ ...inputStyle, fontSize: '0.9rem' }}
                />
              )}

              <div style={{ display: 'flex', gap: 16, marginTop: 14, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: 6 }}>Num questions</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {NUM_OPTIONS.map(n => (
                      <button
                        key={n}
                        type="button"
                        disabled={ai.pending}
                        onClick={() => setAi(a => ({ ...a, numQuestions: n }))}
                        style={{
                          padding: '5px 12px', borderRadius: 'var(--radius-sm)', fontSize: '0.85rem', cursor: 'pointer',
                          border: '1px solid var(--color-border)',
                          background: ai.numQuestions === n ? 'var(--color-primary)' : 'var(--color-surface)',
                          color: ai.numQuestions === n ? 'var(--text-inverse)' : 'var(--color-text-muted)',
                          fontWeight: ai.numQuestions === n ? 600 : 400,
                        }}
                      >{n}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: 6 }}>Difficulty</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {DIFFICULTIES.map(d => (
                      <button
                        key={d}
                        type="button"
                        disabled={ai.pending}
                        onClick={() => setAi(a => ({ ...a, difficulty: d }))}
                        style={{
                          padding: '5px 12px', borderRadius: 'var(--radius-sm)', fontSize: '0.85rem', cursor: 'pointer',
                          border: '1px solid var(--color-border)',
                          background: ai.difficulty === d ? 'var(--color-primary)' : 'var(--color-surface)',
                          color: ai.difficulty === d ? 'var(--text-inverse)' : 'var(--color-text-muted)',
                          fontWeight: ai.difficulty === d ? 600 : 400,
                        }}
                      >{d}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: 6 }}>Options</div>
                  <div style={{ fontSize: '0.9rem', color: 'var(--color-text)' }}>4</div>
                </div>
              </div>

              {ai.error && <p style={{ color: 'var(--color-danger)', margin: '12px 0 0', fontSize: '0.9rem' }}>{ai.error}</p>}
              {ai.notice && <p style={{ color: 'var(--color-success)', margin: '12px 0 0', fontSize: '0.9rem' }}>{ai.notice}</p>}

              <button
                type="button"
                onClick={handleGenerateQuiz}
                disabled={ai.pending}
                style={{
                  width: '100%', marginTop: 14, padding: '12px', minHeight: 48,
                  background: ai.pending ? 'var(--color-primary-dim)' : 'var(--color-primary)',
                  color: 'var(--text-inverse)', border: 'none', borderRadius: 'var(--radius-md)',
                  fontSize: '1rem', fontWeight: 600, cursor: ai.pending ? 'default' : 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                }}
              >
                {ai.pending ? 'Generating… AI is creating your quiz, may take a few seconds.' : <> <Sparkle size={18} /> Generate quiz</>}
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: 6 }}>Give your quiz a title *</label>
                <input style={inputStyle} value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Quick Check on Fractions" required />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: 6 }}>Subject *</label>
                <SubjectComboInput value={subject} onChange={setSubject} required error={error.startsWith('Subject') ? error : ''} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: 6 }}>Who should take this quiz?</label>
                <select
                  value={assignedTo}
                  onChange={e => setAssignedTo(e.target.value)}
                  style={{ ...inputStyle, cursor: 'pointer' }}
                >
                  <option value="all">All students</option>
                  {(students || []).map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: 12 }}>Questions in this quiz</div>
                {questions.map((q, idx) => (
                  <QuestionForm
                    key={idx}
                    q={q}
                    idx={idx}
                    onChange={updated => updateQuestion(idx, updated)}
                    onRemove={() => removeQuestion(idx)}
                  />
                ))}
                <button
                  type="button"
                  onClick={addQuestion}
                  style={{
                    padding: '8px 16px', background: 'transparent',
                    border: '1px dashed var(--color-border)', borderRadius: 'var(--radius-soft)',
                    color: 'var(--color-primary)', cursor: 'pointer', fontSize: '0.9rem', width: '100%',
                  }}
                >
                  + Add another question
                </button>
              </div>

              {error && <p style={{ color: 'var(--danger)', margin: 0, fontSize: '0.9rem' }}>{error}</p>}
              {mutation.isSuccess && <p style={{ color: 'var(--hue-5-label)', margin: 0, fontSize: '0.9rem' }}>Saved. Your students can take this quiz now.</p>}

              <button
                type="submit"
                disabled={mutation.isPending}
                style={{
                  padding: '12px', minHeight: 44,
                  background: mutation.isPending ? 'var(--color-primary-dim)' : 'var(--color-primary)',
                  color: 'var(--text-inverse)', border: 'none', borderRadius: 'var(--radius-soft)',
                  fontSize: '1rem', fontWeight: 500, cursor: mutation.isPending ? 'default' : 'pointer',
                }}
              >
                {mutation.isPending ? 'Saving…' : 'Save and Assign Quiz'}
              </button>
            </form>
          </section>

          {/* Existing quizzes list */}
          <section style={card}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
              <h2 style={{ ...sectionHead, marginBottom: 0 }}>Quizzes You Have Made</h2>
              <input
                value={quizSearch}
                onChange={(e) => setQuizSearch(e.target.value)}
                placeholder="Search by title or teacher name..."
                style={{ ...inputStyle, maxWidth: 320, minHeight: 44, fontSize: '0.9rem' }}
              />
            </div>
            {isLoading ? (
              <p style={{ color: 'var(--color-text-muted)' }}>Loading…</p>
            ) : !quizzes?.length ? (
              <p style={{ color: 'var(--color-text-hint)' }}>You have not made any quizzes yet.</p>
            ) : filteredQuizzes.length === 0 ? (
              <p style={{ color: 'var(--color-text-hint)' }}>Nothing matches that search.</p>
            ) : filteredQuizzes.map((q, i) => (
              <div key={q.id} style={{
                display: 'flex', gap: 12, alignItems: 'center',
                padding: '12px 0', borderBottom: i < filteredQuizzes.length - 1 ? '1px solid var(--color-border)' : 'none',
                flexWrap: 'wrap',
              }}>
                <div style={{ flex: 1, minWidth: 120 }}>
                  <div style={{ fontWeight: 500 }}>{q.title}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                    {q.subject || '—'} · {q.question_count} question{q.question_count !== 1 ? 's' : ''} · Made by {q.created_by_username || q.created_by_display_name || '-'}
                  </div>
                </div>
              <span style={{
                  padding: '2px 8px', borderRadius: 'var(--radius-inner)', fontSize: '0.78rem',
                  background: 'var(--color-surface-2)', color: 'var(--color-text-muted)',
                }}>
                  {q.assigned_to === 'all' ? 'All students' : `One student: ${q.assigned_to.slice(0, 8)}…`}
                </span>
                <button
                  id={`launch-live-quiz-${q.id}`}
                  onClick={() => launchGame(q.id)}
                  disabled={launchingId === q.id}
                  style={{
                    padding: '8px 16px',
                    borderRadius: 'var(--radius-soft)',
                    border: 'none',
                    background: launchingId === q.id
                      ? 'var(--color-surface-2)'
                      : 'var(--accent)',
                    color: 'var(--text-inverse)',
                    fontWeight: 500,
                    fontSize: '0.82rem',
                    cursor: launchingId === q.id ? 'default' : 'pointer',
                    minHeight: 32,
                    whiteSpace: 'nowrap',
                    boxShadow: launchingId === q.id ? 'none' : 'var(--elev-overlay)',
                    transition: 'all 0.2s',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  {launchingId === q.id ? <><HourglassHigh size={16} weight="bold" /><span>Starting…</span></> : <><RocketLaunch size={16} weight="bold" /><span>Start as Live Quiz</span></>}
                </button>
              </div>
            ))}
          </section>
        </div>

        {/* Preview pane */}
        {showPreview && (
          <div>
            <div style={{ ...card, position: 'sticky', top: 20 }}>
              <h2 style={sectionHead}>Student View</h2>
              <p style={{ color: 'var(--color-text-muted)', fontSize: '0.8rem', marginBottom: 12 }}>
                This is what your students will see. The correct answer for each question is shown in green.
              </p>
              <QuizPreview title={title} subject={subject} questions={questions} />
            </div>
          </div>
        )}

      </main>
    </>
  )

  if (embedded) return content
  return <div className="page-shell">{content}</div>
}
