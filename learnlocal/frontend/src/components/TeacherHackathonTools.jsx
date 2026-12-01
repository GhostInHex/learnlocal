import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowsClockwise,
  Camera,
  CaretDown,
  CaretUp,
  CloudArrowDown,
  CloudArrowUp,
  DownloadSimple,
  Key,
  Sparkle,
  UsersThree,
} from '@phosphor-icons/react'
import {
  downloadMultigradePlanPdf,
  exportContentPackBlob,
  exportRosterSync,
  generateMultigradePlan,
  getApiKeysStatus,
  getPersonaVoiceMode,
  getSyncStatus,
  getTtsStatus,
  setPersonaVoiceMode,
  gradeWorksheetPhoto,
  importContentPackFile,
  importRosterSync,
  pullSyncHub,
  pushSyncHub,
  saveApiKeys,
} from '../api/client'

export default function TeacherHackathonTools({ students = [] }) {
  const { data: syncStatus, refetch: refetchSync } = useQuery({
    queryKey: ['sync-status'],
    queryFn: getSyncStatus,
  })
  const { data: ttsStatus, refetch: refetchTts } = useQuery({
    queryKey: ['tts-status'],
    queryFn: getTtsStatus,
  })
  const { data: keysStatus, refetch: refetchKeys } = useQuery({
    queryKey: ['api-keys-status'],
    queryFn: getApiKeysStatus,
  })

  // Multi-grade planner
  const [plan, setPlan] = useState(null)
  const [planLoading, setPlanLoading] = useState(false)
  const [planError, setPlanError] = useState('')

  // Photo grading
  const [gradeStudentId, setGradeStudentId] = useState('')
  const [gradeTopic, setGradeTopic] = useState('Mathematics')
  const [answerKey, setAnswerKey] = useState('')
  const [photoFile, setPhotoFile] = useState(null)
  const [gradeResult, setGradeResult] = useState(null)
  const [gradeError, setGradeError] = useState('')
  const [grading, setGrading] = useState(false)

  // Sync & packs
  const [syncExpanded, setSyncExpanded] = useState(false)
  const [syncMsg, setSyncMsg] = useState('')
  const [syncBusy, setSyncBusy] = useState(false)

  // Sponsor keys modal/inline
  const [showKeys, setShowKeys] = useState(false)
  const [elKey, setElKey] = useState('')
  const [awsKey, setAwsKey] = useState('')
  const [awsSecret, setAwsSecret] = useState('')
  const [awsBucket, setAwsBucket] = useState('')
  const [useScribe, setUseScribe] = useState(false)
  const [personaVoiceMode, setPersonaVoiceMode] = useState('bey')
  const [personaVoiceLoading, setPersonaVoiceLoading] = useState(false)
  const [personaVoiceError, setPersonaVoiceError] = useState('')

  useEffect(() => {
    let cancelled = false
    getPersonaVoiceMode()
      .then((d) => { if (!cancelled) setPersonaVoiceMode(d?.mode || 'bey') })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false
    getApiKeysStatus()
      .then((d) => { if (!cancelled) setUseScribe(Boolean(d?.stt_use_scribe)) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  const formatSyncTime = (iso) => {
    if (!iso) return ''
    const d = new Date(iso)
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  }

  const handleGeneratePlan = async () => {
    setPlanLoading(true)
    setPlanError('')
    try {
      const res = await generateMultigradePlan()
      setPlan(res)
    } catch (err) {
      setPlanError(err?.message || 'Could not generate classroom plan.')
    } finally {
      setPlanLoading(false)
    }
  }

  const handleDownloadPlanPdf = async () => {
    setPlanError('')
    try {
      const blob = await downloadMultigradePlanPdf()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'multigrade_plan.pdf'
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
    } catch (err) {
      setPlanError(err?.message || 'Could not download PDF.')
    }
  }

  const handleGradePhoto = async (e) => {
    e.preventDefault()
    const targetId = gradeStudentId || students[0]?.id
    if (!targetId || !photoFile) return
    setGrading(true)
    setGradeError('')
    try {
      const fd = new FormData()
      fd.append('student_id', targetId)
      fd.append('topic', gradeTopic)
      fd.append('answer_key', answerKey)
      fd.append('file', photoFile)
      const res = await gradeWorksheetPhoto(fd)
      setGradeResult(res)
    } catch (err) {
      setGradeError(err?.message || 'Could not grade worksheet photo.')
    } finally {
      setGrading(false)
    }
  }

  const handlePush = async () => {
    setSyncBusy(true)
    try {
      const res = await pushSyncHub()
      setSyncMsg(`Pushed via ${res.provider}: ${res.summary?.material_count || 0} materials, ${res.summary?.quiz_count || 0} quizzes`)
      refetchSync()
    } catch (err) {
      setSyncMsg(`Push failed: ${err?.message || 'Unknown error'}`)
    } finally {
      setSyncBusy(false)
    }
  }

  const handlePull = async () => {
    setSyncBusy(true)
    try {
      const res = await pullSyncHub()
      setSyncMsg(`Pulled via ${res.provider}: +${res.summary?.imported_materials || 0} materials, +${res.summary?.imported_quizzes || 0} quizzes`)
      refetchSync()
    } catch (err) {
      setSyncMsg(`Pull failed: ${err?.message || 'Unknown error'}`)
    } finally {
      setSyncBusy(false)
    }
  }

  const handleDownloadPack = async () => {
    try {
      const blob = await exportContentPackBlob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'learnlocal_pack.learnpack.zip'
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
    } catch (err) {
      setSyncMsg(`Pack download failed: ${err?.message || 'Unknown error'}`)
    }
  }

  const handleExportRoster = async () => {
    try {
      const data = await exportRosterSync()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'classroom_roster_sync.json'
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
    } catch (err) {
      setSyncMsg(`Roster export failed: ${err?.message || 'Unknown error'}`)
    }
  }

  const handleSaveSponsorKeys = async (e) => {
    e.preventDefault()
    const payload = {}
    if (elKey.trim()) payload.elevenlabs_api_key = elKey.trim()
    if (awsKey.trim()) payload.aws_access_key_id = awsKey.trim()
    if (awsSecret.trim()) payload.aws_secret_access_key = awsSecret.trim()
    if (awsBucket.trim()) payload.aws_s3_bucket = awsBucket.trim()
    await saveApiKeys(payload)
    setShowKeys(false)
    refetchKeys()
    refetchSync()
    refetchTts()
  }

  const handleToggleScribe = async (e) => {
    const next = e.target.checked
    setUseScribe(next)
    try {
      await saveApiKeys({ stt_use_scribe: next })
      refetchKeys()
    } catch {
      setUseScribe(!next)
    }
  }

  const handlePersonaVoiceModeChange = async (e) => {
    const next = e.target.value
    const previous = personaVoiceMode
    setPersonaVoiceMode(next)
    setPersonaVoiceError('')
    setPersonaVoiceLoading(true)
    try {
      await setPersonaVoiceMode(next)
    } catch (err) {
      setPersonaVoiceMode(previous)
      setPersonaVoiceError(err?.message || 'Could not save the voice mode.')
    } finally {
      setPersonaVoiceLoading(false)
    }
  }

  const fieldStyle = {
    width: '100%',
    boxSizing: 'border-box',
    padding: '9px 12px',
    borderRadius: 'var(--radius-md, 10px)',
    border: '1px solid var(--color-border, var(--border))',
    background: 'var(--color-bg, var(--bg))',
    color: 'var(--color-text, var(--text))',
    fontSize: '0.88rem',
  }

  const labelStyle = {
    display: 'block',
    fontSize: '0.76rem',
    fontWeight: 600,
    color: 'var(--color-text-muted, var(--text-muted))',
    marginBottom: 4,
  }

  const isCloudSync = syncStatus?.mode === 'aws_s3'
  const syncModeLabel = isCloudSync ? 'Cloud Sync (AWS S3)' : 'Offline Ready (USB & Local Hub)'
  const lastSyncText = syncStatus?.last_sync
    ? `Last synced ${formatSyncTime(syncStatus.last_sync.created_at)}`
    : 'Share lessons & student rosters across devices without internet'

  return (
    <div style={{ display: 'grid', gap: 18, marginBottom: 28 }}>
      {/* Multi-Grade Planner & Photo Grader */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18, alignItems: 'stretch' }}>
        <div className="surface-card" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '1rem', color: 'var(--color-text, var(--text))' }}>
              <UsersThree size={20} weight="duotone" style={{ color: 'var(--color-primary, var(--accent))', flexShrink: 0 }} />
              <span>Multi-Grade Classroom Planner</span>
            </div>
            {plan ? (
              <div style={{ display: 'grid', gap: 8, fontSize: '0.85rem' }}>
                <div style={{ color: 'var(--color-text-muted, var(--text-muted))' }}>
                  Focus: <strong style={{ color: 'var(--color-text, var(--text))' }}>{plan.focus_topic}</strong>
                </div>
                {plan.groups?.map((g) => (
                  <div key={g.key} style={{ padding: '10px 12px', borderRadius: 'var(--radius-md, 10px)', background: 'var(--color-bg, var(--bg))', border: '1px solid var(--color-border, var(--border))' }}>
                    <div style={{ fontWeight: 700, color: 'var(--color-text, var(--text))' }}>{g.label} ({g.students?.length || 0} students)</div>
                    <div style={{ color: 'var(--color-text-muted, var(--text-muted))', marginTop: 2 }}>{g.activity}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '0.86rem', lineHeight: 1.5, color: 'var(--color-text-muted, var(--text-muted))' }}>
                Groups students by mastery level (Foundational / Developing / Ready) and builds a 3-rotation 40-minute plan with printable worksheets.
              </p>
            )}
            {planError && <div style={{ fontSize: '0.83rem', color: 'var(--color-danger)' }}>{planError}</div>}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 4 }}>
            <button type="button" className="pill-button primary" style={{ whiteSpace: 'nowrap', flex: '1 1 auto', justifyContent: 'center', fontWeight: 600 }} disabled={planLoading} onClick={handleGeneratePlan}>
              <Sparkle size={16} weight="duotone" />
              <span>{planLoading ? 'Planning...' : 'Generate 40-Min Plan'}</span>
            </button>
            <button type="button" className="pill-button" style={{ whiteSpace: 'nowrap', justifyContent: 'center', fontWeight: 600 }} onClick={handleDownloadPlanPdf}>
              <DownloadSimple size={16} />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleGradePhoto} className="surface-card" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '1rem', color: 'var(--color-text, var(--text))' }}>
              <Camera size={20} weight="duotone" style={{ color: 'var(--color-primary, var(--accent))', flexShrink: 0 }} />
              <span>Photo Worksheet Grader</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label style={labelStyle} htmlFor="grade-student-select">Student</label>
                <select id="grade-student-select" value={gradeStudentId || students[0]?.id || ''} onChange={(e) => setGradeStudentId(e.target.value)} style={fieldStyle}>
                  {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <label style={labelStyle} htmlFor="grade-topic-input">Topic</label>
                <input id="grade-topic-input" value={gradeTopic} onChange={(e) => setGradeTopic(e.target.value)} placeholder="Mathematics" style={fieldStyle} />
              </div>
            </div>

            <div>
              <label style={labelStyle} htmlFor="grade-rubric-input">Answer Key / Rubric (optional)</label>
              <input id="grade-rubric-input" value={answerKey} onChange={(e) => setAnswerKey(e.target.value)} placeholder="e.g. Q1: 1/2, Q2: 3/4" style={fieldStyle} />
            </div>

            <div>
              <span style={labelStyle}>Worksheet Photo</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <label className="pill-button" style={{ cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: 600 }}>
                  <Camera size={16} />
                  <span>{photoFile ? 'Change Photo' : 'Choose Photo'}</span>
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => setPhotoFile(e.target.files?.[0] || null)} />
                </label>
                <span style={{ fontSize: '0.82rem', color: 'var(--color-text-muted, var(--text-muted))', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 220 }}>
                  {photoFile ? photoFile.name : 'No photo selected'}
                </span>
              </div>
            </div>

            {gradeError && <div style={{ fontSize: '0.83rem', color: 'var(--color-danger)' }}>{gradeError}</div>}
            {gradeResult && (
              <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-md, 10px)', background: 'var(--accent-soft)', fontSize: '0.85rem', color: 'var(--color-text, var(--text))' }}>
                <strong>Score: {Math.round((gradeResult.score || 0) * 100)}%</strong> · {gradeResult.feedback}
              </div>
            )}
          </div>

          <button type="submit" className="pill-button primary" style={{ width: '100%', justifyContent: 'center', whiteSpace: 'nowrap', fontWeight: 600, opacity: (grading || !photoFile) ? 0.65 : 1 }} disabled={grading || !photoFile}>
            <Sparkle size={16} weight="duotone" />
            <span>{grading ? 'Grading via OCR...' : 'Grade Photo & Update Mastery'}</span>
          </button>
        </form>
      </div>

      {/* Compact, expandable Share & Sync Class Data bar */}
      <div className="surface-card" style={{ padding: '14px 18px', display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ArrowsClockwise size={20} weight="duotone" style={{ color: 'var(--color-primary, var(--accent))', flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--color-text, var(--text))' }}>
                Share &amp; Sync Class Data
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted, var(--text-muted))' }}>
                {syncModeLabel} · {lastSyncText}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="pill-button"
            onClick={() => setSyncExpanded((v) => !v)}
            aria-expanded={syncExpanded}
            style={{ fontWeight: 600, whiteSpace: 'nowrap' }}
          >
            <span>{syncExpanded ? 'Hide Sync Options' : 'Sync & Share'}</span>
            {syncExpanded ? <CaretUp size={15} /> : <CaretDown size={15} />}
          </button>
        </div>

        {syncMsg && <div style={{ fontSize: '0.84rem', color: 'var(--color-primary, var(--accent))' }}>{syncMsg}</div>}

        {syncExpanded && (
          <div style={{ display: 'grid', gap: 14, paddingTop: 12, borderTop: '1px solid var(--color-border, var(--border))' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
              <div style={{ display: 'grid', gap: 8 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.03em', color: 'var(--color-text-muted, var(--text-muted))' }}>
                  Hub Sync ({isCloudSync ? 'AWS S3' : 'Local Folder / USB'})
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="pill-button" disabled={syncBusy} onClick={handlePull}>
                    <CloudArrowDown size={16} />
                    <span>Pull Lessons</span>
                  </button>
                  <button type="button" className="pill-button" disabled={syncBusy} onClick={handlePush}>
                    <CloudArrowUp size={16} />
                    <span>Push Progress</span>
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gap: 8 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.03em', color: 'var(--color-text-muted, var(--text-muted))' }}>
                  Share via File (USB / Offline)
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="pill-button" onClick={handleDownloadPack}>
                    <DownloadSimple size={16} />
                    <span>Export Lesson Pack</span>
                  </button>
                  <label className="pill-button" style={{ cursor: 'pointer' }}>
                    <span>Import Lesson Pack</span>
                    <input
                      type="file"
                      accept=".zip,.learnpack.zip"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const f = e.target.files?.[0]
                        e.target.value = ''
                        if (!f) return
                        try {
                          const res = await importContentPackFile(f)
                          setSyncMsg(`Imported ${res.imported_materials} materials, ${res.imported_quizzes} quizzes`)
                        } catch (err) {
                          setSyncMsg(`Import failed: ${err?.message || 'Invalid pack'}`)
                        }
                      }}
                    />
                  </label>
                  <button type="button" className="pill-button" onClick={handleExportRoster}>
                    <span>Export Roster</span>
                  </button>
                  <label className="pill-button" style={{ cursor: 'pointer' }}>
                    <span>Import Roster</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const f = e.target.files?.[0]
                        e.target.value = ''
                        if (!f) return
                        try {
                          const parsed = JSON.parse(await f.text())
                          const res = await importRosterSync(parsed)
                          setSyncMsg(`Roster synced: +${res.students_added} students, ${res.mastery_records_merged} mastery records`)
                        } catch (err) {
                          setSyncMsg(`Roster import failed: ${err?.message || 'Invalid JSON'}`)
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 10, borderTop: '1px solid var(--color-border, var(--border))' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted, var(--text-muted))' }}>
                Voice cache: {ttsStatus?.elevenlabs_cached_clips || 0} clips · {keysStatus?.elevenlabs_api_key_set ? 'ElevenLabs active' : 'Offline Piper/MMS voice active'}
              </span>
              <button type="button" className="pill-button" onClick={() => setShowKeys((v) => !v)}>
                <Key size={15} />
                <span>{showKeys ? 'Hide Cloud Keys' : 'Optional Cloud Keys (AWS / ElevenLabs)'}</span>
              </button>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.86rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={useScribe} onChange={handleToggleScribe} />
              <span>Use ElevenLabs Scribe for transcription (off by default, local Whisper stays default)</span>
            </label>

            <div style={{ display: 'grid', gap: 6, paddingTop: 10, borderTop: '1px solid var(--color-border, var(--border))' }}>
              <label style={labelStyle} htmlFor="persona-voice-mode-select">Persona voice mode</label>
              <select
                id="persona-voice-mode-select"
                value={personaVoiceMode}
                onChange={handlePersonaVoiceModeChange}
                disabled={personaVoiceLoading}
                style={fieldStyle}
              >
                <option value="bey">Beyond Presence in a new tab</option>
                <option value="elevenlabs">ElevenLabs voices in this page</option>
                <option value="both">Both</option>
              </select>
              <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted, var(--text-muted))' }}>
                {personaVoiceLoading ? 'Saving...' : personaVoiceError || 'Both keeps the new tab link and adds the in-page read-aloud panel.'}
              </span>
            </div>

            {showKeys && (
              <form onSubmit={handleSaveSponsorKeys} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                <input placeholder="ElevenLabs API Key" value={elKey} onChange={(e) => setElKey(e.target.value)} style={fieldStyle} />
                <input placeholder="AWS Access Key ID" value={awsKey} onChange={(e) => setAwsKey(e.target.value)} style={fieldStyle} />
                <input placeholder="AWS Secret Access Key" type="password" value={awsSecret} onChange={(e) => setAwsSecret(e.target.value)} style={fieldStyle} />
                <input placeholder="AWS S3 Bucket" value={awsBucket} onChange={(e) => setAwsBucket(e.target.value)} style={fieldStyle} />
                <button type="submit" className="pill-button primary" style={{ justifyContent: 'center' }}>Save Keys</button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
