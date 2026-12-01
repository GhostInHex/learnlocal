import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  RefreshCw,
  Camera,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  CloudUpload,
  Download,
  KeyRound,
  Sparkles,
  Users,
} from 'lucide-react'
import {
  downloadMultigradePlanPdf,
  exportContentPackBlob,
  exportRosterSync,
  generateMultigradePlan,
  getApiKeysStatus,
  getSyncStatus,
  getTtsStatus,
  gradeWorksheetPhoto,
  importContentPackFile,
  importRosterSync,
  pullSyncHub,
  pushSyncHub,
  saveApiKeys,
} from '../api/client'
import { Alert, AlertDescription } from './ui/alert'
import { Button } from './ui/button'
import { Card, CardContent } from './ui/card'
import { Input } from './ui/input'
import { Label } from './ui/label'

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

  const isCloudSync = syncStatus?.mode === 'aws_s3'
  const syncModeLabel = isCloudSync ? 'Cloud Sync (AWS S3)' : 'Offline Ready (USB & Local Hub)'
  const lastSyncText = syncStatus?.last_sync
    ? `Last synced ${formatSyncTime(syncStatus.last_sync.created_at)}`
    : 'Share lessons & student rosters across devices without internet'

  return (
    <div className="mb-7 grid gap-[18px]">
      {/* Multi-Grade Planner & Photo Grader */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))] items-stretch gap-[18px]">
        <Card className="flex flex-col justify-between gap-3.5">
          <CardContent className="grid gap-2.5 p-[18px_20px]">
            <div className="flex items-center gap-2 text-base font-bold text-foreground">
              <Users className="h-5 w-5 shrink-0 text-primary" />
              <span>Multi-Grade Classroom Planner</span>
            </div>
            {plan ? (
              <div className="grid gap-2 text-[0.85rem]">
                <div className="text-muted-foreground">
                  Focus: <strong className="text-foreground">{plan.focus_topic}</strong>
                </div>
                {plan.groups?.map((g) => (
                  <div key={g.key} className="rounded-[var(--radius-md)] border bg-muted px-3 py-2.5">
                    <div className="font-bold text-foreground">{g.label} ({g.students?.length || 0} students)</div>
                    <div className="mt-0.5 text-muted-foreground">{g.activity}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="m-0 text-[0.86rem] leading-relaxed text-muted-foreground">
                Groups students by mastery level (Foundational / Developing / Ready) and builds a 3-rotation 40-minute plan with printable worksheets.
              </p>
            )}
            {planError && <div className="text-[0.83rem] text-destructive">{planError}</div>}
          </CardContent>

          <div className="flex flex-wrap gap-2 px-[20px] pb-[18px] pt-1">
            <Button type="button" onClick={handleGeneratePlan} disabled={planLoading} className="flex-[1_1_auto] justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold">
              <Sparkles className="h-4 w-4" />
              <span>{planLoading ? 'Planning...' : 'Generate 40-Min Plan'}</span>
            </Button>
            <Button type="button" variant="outline" onClick={handleDownloadPlanPdf} className="justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold">
              <Download className="h-4 w-4" />
              <span>Export PDF</span>
            </Button>
          </div>
        </Card>

        <Card>
          <form onSubmit={handleGradePhoto}>
            <CardContent className="grid gap-2.5 p-[18px_20px]">
              <div className="flex items-center gap-2 text-base font-bold text-foreground">
                <Camera className="h-5 w-5 shrink-0 text-primary" />
                <span>Photo Worksheet Grader</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <Label className="mb-1 block text-xs text-muted-foreground" htmlFor="grade-student-select">Student</Label>
                  <select id="grade-student-select" value={gradeStudentId || students[0]?.id || ''} onChange={(e) => setGradeStudentId(e.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-[0.88rem] text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring">
                    {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <Label className="mb-1 block text-xs text-muted-foreground" htmlFor="grade-topic-input">Topic</Label>
                  <Input id="grade-topic-input" value={gradeTopic} onChange={(e) => setGradeTopic(e.target.value)} placeholder="Mathematics" className="bg-background text-[0.88rem]" />
                </div>
              </div>

              <div>
                <Label className="mb-1 block text-xs text-muted-foreground" htmlFor="grade-rubric-input">Answer Key / Rubric (optional)</Label>
                <Input id="grade-rubric-input" value={answerKey} onChange={(e) => setAnswerKey(e.target.value)} placeholder="e.g. Q1: 1/2, Q2: 3/4" className="bg-background text-[0.88rem]" />
              </div>

              <div>
                <Label className="mb-1 block text-xs text-muted-foreground">Worksheet Photo</Label>
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button type="button" variant="outline" className="cursor-pointer gap-1.5 whitespace-nowrap rounded-full font-semibold" asChild>
                    <label>
                      <Camera className="h-4 w-4" />
                      <span>{photoFile ? 'Change Photo' : 'Choose Photo'}</span>
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => setPhotoFile(e.target.files?.[0] || null)} />
                    </label>
                  </Button>
                  <span className="max-w-[220px] truncate whitespace-nowrap text-[0.82rem] text-muted-foreground">
                    {photoFile ? photoFile.name : 'No photo selected'}
                  </span>
                </div>
              </div>

              {gradeError && <div className="text-[0.83rem] text-destructive">{gradeError}</div>}
              {gradeResult && (
                <Alert className="bg-accent">
                  <AlertDescription className="text-[0.85rem] text-foreground">
                    <strong>Score: {Math.round((gradeResult.score || 0) * 100)}%</strong> · {gradeResult.feedback}
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>

            <div className="px-[20px] pb-[18px]">
              <Button type="submit" className="w-full justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold" disabled={grading || !photoFile}>
                <Sparkles className="h-4 w-4" />
                <span>{grading ? 'Grading via OCR...' : 'Grade Photo & Update Mastery'}</span>
              </Button>
            </div>
          </form>
        </Card>
      </div>

      {/* Compact, expandable Share & Sync Class Data bar */}
      <Card>
        <CardContent className="grid gap-3 p-[14px_18px]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <RefreshCw className="h-5 w-5 shrink-0 text-primary" />
              <div>
                <div className="text-[0.94rem] font-bold text-foreground">
                  Share &amp; Sync Class Data
                </div>
                <div className="text-[0.8rem] text-muted-foreground">
                  {syncModeLabel} · {lastSyncText}
                </div>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => setSyncExpanded((v) => !v)}
              aria-expanded={syncExpanded}
              className="gap-1.5 whitespace-nowrap rounded-full font-semibold"
            >
              <span>{syncExpanded ? 'Hide Sync Options' : 'Sync & Share'}</span>
              {syncExpanded ? <ChevronUp className="h-[15px] w-[15px]" /> : <ChevronDown className="h-[15px] w-[15px]" />}
            </Button>
          </div>

          {syncMsg && <div className="text-[0.84rem] text-primary">{syncMsg}</div>}

          {syncExpanded && (
            <div className="grid gap-3.5 border-t pt-3">
              <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3.5">
                <div className="grid content-start gap-2">
                  <div className="text-xs font-bold uppercase tracking-[0.03em] text-muted-foreground">
                    Hub Sync ({isCloudSync ? 'AWS S3' : 'Local Folder / USB'})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={syncBusy} onClick={handlePull} className="gap-1.5 rounded-full">
                      <CloudDownload className="h-4 w-4" />
                      <span>Pull Lessons</span>
                    </Button>
                    <Button type="button" variant="outline" size="sm" disabled={syncBusy} onClick={handlePush} className="gap-1.5 rounded-full">
                      <CloudUpload className="h-4 w-4" />
                      <span>Push Progress</span>
                    </Button>
                  </div>
                </div>

                <div className="grid content-start gap-2">
                  <div className="text-xs font-bold uppercase tracking-[0.03em] text-muted-foreground">
                    Share via File (USB / Offline)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={handleDownloadPack} className="gap-1.5 rounded-full">
                      <Download className="h-4 w-4" />
                      <span>Export Lesson Pack</span>
                    </Button>
                    <Button type="button" variant="outline" size="sm" className="gap-1.5 rounded-full" asChild>
                      <label className="cursor-pointer">
                        <span>Import Lesson Pack</span>
                        <input
                          type="file"
                          accept=".zip,.learnpack.zip"
                          className="hidden"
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
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={handleExportRoster} className="rounded-full">
                      <span>Export Roster</span>
                    </Button>
                    <Button type="button" variant="outline" size="sm" className="rounded-full" asChild>
                      <label className="cursor-pointer">
                        <span>Import Roster</span>
                        <input
                          type="file"
                          accept=".json,application/json"
                          className="hidden"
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
                    </Button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
                <span className="text-[0.8rem] text-muted-foreground">
                  Voice cache: {ttsStatus?.elevenlabs_cached_clips || 0} clips · {keysStatus?.elevenlabs_api_key_set ? 'ElevenLabs active' : 'Offline Piper/MMS voice active'}
                </span>
                <Button type="button" variant="outline" size="sm" onClick={() => setShowKeys((v) => !v)} className="gap-1.5 rounded-full">
                  <KeyRound className="h-[15px] w-[15px]" />
                  <span>{showKeys ? 'Hide Cloud Keys' : 'Optional Cloud Keys (AWS / ElevenLabs)'}</span>
                </Button>
              </div>

              {showKeys && (
                <form onSubmit={handleSaveSponsorKeys} className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-2.5">
                  <Input placeholder="ElevenLabs API Key" value={elKey} onChange={(e) => setElKey(e.target.value)} className="bg-background text-[0.88rem]" />
                  <Input placeholder="AWS Access Key ID" value={awsKey} onChange={(e) => setAwsKey(e.target.value)} className="bg-background text-[0.88rem]" />
                  <Input placeholder="AWS Secret Access Key" type="password" value={awsSecret} onChange={(e) => setAwsSecret(e.target.value)} className="bg-background text-[0.88rem]" />
                  <Input placeholder="AWS S3 Bucket" value={awsBucket} onChange={(e) => setAwsBucket(e.target.value)} className="bg-background text-[0.88rem]" />
                  <Button type="submit" className="justify-center rounded-full">Save Keys</Button>
                </form>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
