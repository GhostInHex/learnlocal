/*
 * api/client.js — HTTP and SSE client for the LearnLocal backend.
 *
 * All requests go to window.location.origin (same-origin, no CORS needed).
 * Teacher requests automatically include the Bearer token from localStorage.
 * streamSSE() handles a token-batching optimisation: the first token is flushed
 * immediately; subsequent tokens are batched per animation frame for smooth UI.
 *
 * The endpoints below are declared as data tables (method + path + body
 * builders) and turned into functions by the small factories in the
 * "Table-driven endpoint factory" section. The exported names, call
 * signatures and wire behaviour are unchanged — only the declaration
 * style is tabular so the contract stays greppable in one place.
 */
const BASE = window.location.origin

const enc = encodeURIComponent

function authHeaders(headers = {}) {
  const token = localStorage.getItem('teacher_token')
  return token ? { ...headers, Authorization: `Bearer ${token}` } : headers
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: authHeaders(options.headers || {}),
  })
  if (!res.ok) {
    let message = `HTTP ${res.status}`
    try {
      const body = await res.json()
      message = body.detail || body.message || message
    } catch (_) {}
    const err = new Error(message)
    err.status = res.status
    throw err
  }
  return res.json()
}

async function requestBlob(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: authHeaders(options.headers || {}),
  })
  if (!res.ok) {
    let message = `HTTP ${res.status}`
    try {
      const body = await res.json()
      message = body.detail || body.message || message
    } catch (_) {}
    const err = new Error(message)
    err.status = res.status
    throw err
  }
  return res.blob()
}

// ── Table-driven endpoint factory ─────────────────────────────
// Each table maps an export name to a row:
//   JSON rows:  [method, path, buildBody]
//     path:      string or (...args) => string
//     buildBody: (...args) => JSON-serialisable data, or undefined for no body
//   Form rows:  [path, buildForm]  (always POST, raw body, no JSON headers)
//     path:      string or (...args) => string
//     buildForm: (...args) => BodyInit (usually FormData)
//   Blob rows:  [path, saveAs]
//     path:      string or (...args) => string
//     saveAs:    null (return the Blob) or string / (...args) => filename
//   URL rows:   (...args) => string (synchronous URL builders)

function jsonOptions(method, data) {
  const options = method === 'GET' ? {} : { method }
  if (data !== undefined) {
    options.headers = { 'Content-Type': 'application/json' }
    options.body = JSON.stringify(data)
  }
  return options
}

function defineApi(table) {
  const api = {}
  for (const [name, [method, path, buildBody]] of Object.entries(table)) {
    api[name] = (...args) => {
      const url = typeof path === 'function' ? path(...args) : path
      const data = buildBody ? buildBody(...args) : undefined
      return request(url, jsonOptions(method, data))
    }
  }
  return api
}

function defineFormApi(table) {
  const api = {}
  for (const [name, [path, buildForm]] of Object.entries(table)) {
    api[name] = (...args) => {
      const url = typeof path === 'function' ? path(...args) : path
      return request(url, { method: 'POST', body: buildForm(...args) })
    }
  }
  return api
}

function defineBlobApi(table) {
  const api = {}
  for (const [name, [path, saveAs]] of Object.entries(table)) {
    api[name] = async (...args) => {
      const url = typeof path === 'function' ? path(...args) : path
      const blob = await requestBlob(url)
      if (!saveAs) return blob
      const filename = typeof saveAs === 'function' ? saveAs(...args) : saveAs
      await saveBlobAsPdf(blob, filename)
    }
  }
  return api
}

function defineSseApi(table) {
  const api = {}
  for (const [name, path] of Object.entries(table)) {
    api[name] = (body, onEvent, onDone) => streamSSE(`${BASE}${path}`, body, onEvent, onDone)
  }
  return api
}

// ── JSON endpoints ────────────────────────────────────────────
const JSON_TABLE = {
  createStudent: ['POST', '/api/students',
    ({ name, age, language, grade_level }) => ({ name, age, language, grade_level })],
  getSetupRequired: ['GET', '/api/auth/setup-required'],
  setupAdmin: ['POST', '/api/auth/setup', (body) => body],
  loginTeacher: ['POST', '/api/auth/teacher/login', (body) => body],
  logoutTeacher: ['POST', '/api/auth/teacher/logout'],
  getTeacherMe: ['GET', '/api/auth/teacher/me'],
  changeTeacherPassword: ['POST', '/api/auth/teacher/change-password', (body) => body],
  signupStudent: ['POST', '/api/auth/student/signup', (body) => body],
  loginStudent: ['POST', '/api/auth/student/login', (body) => body],
  checkStudentUsername: ['GET', (username) =>
    `/api/auth/student/username-available?username=${enc(username)}`],
  listAdminTeachers: ['GET', '/api/auth/admin/teachers'],
  createAdminTeacher: ['POST', '/api/auth/admin/teachers', (body) => body],
  updateAdminTeacher: ['PUT', (teacherId) => `/api/auth/admin/teachers/${enc(teacherId)}`,
    (teacherId, body) => body],
  resetAdminTeacherPassword: ['POST', (teacherId) => `/api/auth/admin/teachers/${enc(teacherId)}/reset-password`,
    (teacherId, newPassword) => ({ new_password: newPassword })],
  deactivateAdminTeacher: ['DELETE', (teacherId) => `/api/auth/admin/teachers/${enc(teacherId)}`],
  listAdminStudents: ['GET', '/api/auth/admin/students'],
  resetAdminStudentPin: ['POST', (studentId) => `/api/auth/admin/students/${enc(studentId)}/reset-pin`,
    (studentId, newPin) => ({ new_pin: newPin })],
  createAdminStudent: ['POST', '/api/auth/admin/students', (body) => body],
  changeStudentPin: ['POST', '/api/auth/student/change-pin', (body) => body],
  deleteStudent: ['DELETE', (studentId) => `/api/students/${enc(studentId)}`],
  listStudents: ['GET', '/api/students'],
  getStudent: ['GET', (studentId) => `/api/students/${studentId}`],
  startSession: ['POST', '/api/sessions', (studentId) => ({ student_id: studentId })],
  getChatSessions: ['GET', (studentId) => `/api/sessions/student/${enc(studentId)}/chats`],
  getSessionMessages: ['GET', (sessionId, studentId) =>
    `/api/sessions/${enc(sessionId)}/messages?student_id=${enc(studentId)}`],
  submitQuiz: ['POST', '/api/quiz/submit',
    ({ student_id, session_id, topic, answers }) => ({ student_id, session_id, topic, answers })],
  getDashboard: ['GET', '/api/dashboard'],
  getTeacherStudents: ['GET', '/api/teacher/students'],
  getTeacherHeatmap: ['GET', '/api/teacher/heatmap'],
  getTeacherAlerts: ['GET', '/api/teacher/alerts'],
  getReteachPlan: ['GET', '/api/teacher/reteach-plan'],
  setPracticeFocus: ['POST', '/api/teacher/practice-focus', (topic) => ({ topic: topic || '' })],
  getStudentProgress: ['GET', (studentId) => `/api/students/${studentId}/progress`],
  getReportCardSms: ['GET', (studentId, language) => {
    const params = language ? `?format=sms&language=${enc(language)}` : '?format=sms'
    return `/api/students/${studentId}/report-card${params}`
  }],
  getHealth: ['GET', '/api/health'],
  warmupTutor: ['POST', '/api/tutor/warmup'],
  getPerformanceDiagnostics: ['GET', (limit = 100) => `/api/diagnostics/performance?limit=${enc(limit)}`],
  getObservabilitySummary: ['GET', '/api/metrics/summary'],
  getJob: ['GET', (jobId) => `/api/jobs/${enc(jobId)}`],
  getNetworkStatus: ['GET', '/api/network/status'],
  refreshNetworkStatus: ['GET', '/api/network/refresh'],
  getNetworkQrData: ['GET', (cacheKey = '') => {
    const suffix = cacheKey ? `?t=${enc(cacheKey)}` : ''
    return `/api/network/qr-data${suffix}`
  }],
  getNetworkMode: ['GET', '/api/settings/network-mode'],
  setNetworkMode: ['POST', '/api/settings/network-mode', (mode) => ({ mode })],
  listMaterials: ['GET', '/api/materials?teacher_only=true'],
  createTeacherQuiz: ['POST', '/api/teacher/quiz', (body) => body],
  listTeacherQuizzes: ['GET', '/api/teacher/quiz'],
  generateTeacherQuiz: ['POST', '/api/teacher/quiz/generate', (body) => body],
  listStudentQuizzes: ['GET', (studentId) => `/api/student/quiz?student_id=${enc(studentId)}`],
  getSubjects: ['GET', '/api/materials/subjects'],
  getMaterialsBySubject: ['GET', (subject) => `/api/materials?subject=${enc(subject)}&teacher_only=true`],
  getQuizzesBySubject: ['GET', (subject, studentId) =>
    `/api/student/quiz?subject=${enc(subject)}&student_id=${enc(studentId)}`],
  // ── Schedule ──
  getTeacherSchedule: ['GET', '/api/teacher/schedule'],
  createScheduledClass: ['POST', '/api/teacher/schedule', (body) => body],
  updateScheduledClass: ['PUT', (id) => `/api/teacher/schedule/${id}`, (id, body) => body],
  deleteScheduledClass: ['DELETE', (id) => `/api/teacher/schedule/${id}`],
  getStudentSchedule: ['GET', '/api/student/schedule'],
  // ── Teacher settings ──
  getTeacherSettings: ['GET', '/api/teacher/settings'],
  updateTeacherSettings: ['POST', '/api/teacher/settings', (body) => body],
  // ── Live Quiz (Kahoot-style) ──
  createLiveGame: ['POST', '/api/live-quiz/games', (quizId) => ({ quiz_id: quizId })],
  getLiveGameState: ['GET', (gameId) => `/api/live-quiz/games/${enc(gameId)}`],
  joinLiveGame: ['POST', (gameId) => `/api/live-quiz/games/${enc(gameId)}/join`,
    (gameId, nickname, studentId = null) => ({ nickname, student_id: studentId })],
  linkLiveParticipantStudent: ['POST', (gameId, participantId) =>
    `/api/live-quiz/games/${enc(gameId)}/participants/${enc(participantId)}/link`,
    (gameId, participantId, studentId) => ({ student_id: studentId })],
  completeLiveParticipantGame: ['POST', (gameId, participantId) =>
    `/api/live-quiz/games/${enc(gameId)}/participants/${enc(participantId)}/complete`],
  submitLiveAnswer: ['POST', (gameId) => `/api/live-quiz/games/${enc(gameId)}/answer`,
    (gameId, participantId, choiceIndex) => ({ participant_id: participantId, choice_index: choiceIndex })],
  nextLiveQuestion: ['POST', (gameId) => `/api/live-quiz/games/${enc(gameId)}/next`],
  revealLiveAnswer: ['POST', (gameId) => `/api/live-quiz/games/${enc(gameId)}/reveal`],
  endLiveGame: ['POST', (gameId) => `/api/live-quiz/games/${enc(gameId)}/end`],
  kickLiveParticipant: ['POST', (gameId, participantId) =>
    `/api/live-quiz/games/${enc(gameId)}/kick/${enc(participantId)}`],
  getLiveGameResults: ['GET', (gameId) => `/api/live-quiz/games/${enc(gameId)}/results`],
  findGameByCode: ['GET', (joinCode) => `/api/live-quiz/find/${enc(joinCode.replace(/\s/g, ''))}`],
  // Persona voice chat (Beyond Presence, online only)
  getPersonas: ['GET', '/api/persona/list'],
  startPersonaCall: ['POST', '/api/persona/call',
    (personaId, studentName) => ({ persona_id: personaId, student_name: studentName })],
  startPersonaSession: ['GET', (personaId, mode = 'bey', language = 'en') => {
    const params = new URLSearchParams({ persona_id: personaId, mode, language })
    return `/api/persona/start?${params.toString()}`
  }],
  getPersonaVoiceMode: ['GET', '/api/persona/voice-mode'],
  setPersonaVoiceMode: ['POST', '/api/persona/voice-mode', (mode) => ({ mode })],
  // Shared Live Class
  startLiveClass: ['POST', '/api/live-class/start', (body) => body],
  getActiveLiveClasses: ['GET', '/api/live-class/active'],
  joinLiveClass: ['POST', (sessionId) => `/api/live-class/${sessionId}/join`, (sessionId, body) => body],
  setLiveClassLanguage: ['POST', (sessionId) => `/api/live-class/${sessionId}/language`, (sessionId, body) => body],
  leaveLiveClass: ['POST', (sessionId) => `/api/live-class/${sessionId}/leave`,
    (sessionId, studentId) => ({ student_id: studentId })],
  pauseLiveClass: ['POST', (sessionId) => `/api/live-class/${sessionId}/pause`],
  resumeLiveClass: ['POST', (sessionId) => `/api/live-class/${sessionId}/resume`],
  endLiveClass: ['POST', (sessionId) => `/api/live-class/${sessionId}/end`],
  getLiveClassStreamToken: ['POST', (sessionId) => `/api/live-class/${sessionId}/stream-token`],
  getLiveClassNotes: ['GET', (sessionId, targetLanguage) =>
    `/api/live-class/${sessionId}/notes?target_language=${enc(targetLanguage)}`],
  getLiveTranslationStatus: ['GET', '/api/translate/status'],
  warmupLiveTranslation: ['POST', '/api/translate/warmup'],
  // Daily Practice, Fluency Coach & Hint Ladder (P1, W2, W5)
  getDailyPractice: ['GET', (studentId) => `/api/practice/daily/${enc(studentId)}`],
  submitDailyPractice: ['POST', '/api/practice/daily/submit', (body) => body],
  getHintLadder: ['POST', '/api/practice/hint-ladder', (body) => body],
  // Teacher Multi-Grade Planner & Photo Grading (M1, W1)
  generateMultigradePlan: ['POST', (subject) => {
    const qs = subject ? `?subject=${enc(subject)}` : ''
    return `/api/teacher/multigrade-plan${qs}`
  }],
  // Sync Hub, AWS S3, Content Packs & Multi-Classroom Roster Sync (S2, S3)
  getSyncStatus: ['GET', '/api/sync/status'],
  pushSyncHub: ['POST', (subject) => {
    const qs = subject ? `?subject=${enc(subject)}` : ''
    return `/api/sync/push${qs}`
  }],
  pullSyncHub: ['POST', '/api/sync/pull'],
  exportRosterSync: ['GET', '/api/sync/roster/export'],
  importRosterSync: ['POST', '/api/sync/roster/import', (payload) => payload],
  // Live Confusion Meter (W3)
  reportLiveConfusion: ['POST', (sessionId) => `/api/live-class/${sessionId}/confused`,
    (sessionId, studentId) => ({ student_id: studentId })],
  getLiveConfusionStats: ['GET', (sessionId) => `/api/live-class/${sessionId}/confusion-stats`],
  reExplainLiveClass: ['POST', (sessionId) => `/api/live-class/${sessionId}/re-explain`],
  // TTS & ElevenLabs Cache Status (W4)
  getTtsStatus: ['GET', '/api/tts/status'],
  warmTtsCache: ['POST', '/api/tts/warm-cache', (text, language = 'en') => ({ text, language })],
  // Settings / Sponsor Keys
  getApiKeysStatus: ['GET', '/api/settings/api-keys'],
  saveApiKeys: ['POST', '/api/settings/api-keys', (body) => body],
}

const jsonApi = defineApi(JSON_TABLE)

export const {
  createStudent,
  getSetupRequired,
  setupAdmin,
  loginTeacher,
  logoutTeacher,
  getTeacherMe,
  changeTeacherPassword,
  signupStudent,
  loginStudent,
  checkStudentUsername,
  listAdminTeachers,
  createAdminTeacher,
  updateAdminTeacher,
  resetAdminTeacherPassword,
  deactivateAdminTeacher,
  listAdminStudents,
  resetAdminStudentPin,
  createAdminStudent,
  changeStudentPin,
  deleteStudent,
  listStudents,
  getStudent,
  startSession,
  getChatSessions,
  getSessionMessages,
  submitQuiz,
  getDashboard,
  getTeacherStudents,
  getTeacherHeatmap,
  getTeacherAlerts,
  getReteachPlan,
  setPracticeFocus,
  getStudentProgress,
  getReportCardSms,
  getHealth,
  warmupTutor,
  getPerformanceDiagnostics,
  getObservabilitySummary,
  getJob,
  getNetworkStatus,
  refreshNetworkStatus,
  getNetworkQrData,
  getNetworkMode,
  setNetworkMode,
  listMaterials,
  createTeacherQuiz,
  listTeacherQuizzes,
  generateTeacherQuiz,
  listStudentQuizzes,
  getSubjects,
  getMaterialsBySubject,
  getQuizzesBySubject,
  getTeacherSchedule,
  createScheduledClass,
  updateScheduledClass,
  deleteScheduledClass,
  getStudentSchedule,
  getTeacherSettings,
  updateTeacherSettings,
  createLiveGame,
  getLiveGameState,
  joinLiveGame,
  linkLiveParticipantStudent,
  completeLiveParticipantGame,
  submitLiveAnswer,
  nextLiveQuestion,
  revealLiveAnswer,
  endLiveGame,
  kickLiveParticipant,
  getLiveGameResults,
  findGameByCode,
  getPersonas,
  startPersonaCall,
  startPersonaSession,
  getPersonaVoiceMode,
  setPersonaVoiceMode,
  startLiveClass,
  getActiveLiveClasses,
  joinLiveClass,
  setLiveClassLanguage,
  leaveLiveClass,
  pauseLiveClass,
  resumeLiveClass,
  endLiveClass,
  getLiveClassStreamToken,
  getLiveClassNotes,
  getLiveTranslationStatus,
  warmupLiveTranslation,
  getDailyPractice,
  submitDailyPractice,
  getHintLadder,
  generateMultigradePlan,
  getSyncStatus,
  pushSyncHub,
  pullSyncHub,
  exportRosterSync,
  importRosterSync,
  reportLiveConfusion,
  getLiveConfusionStats,
  reExplainLiveClass,
  getTtsStatus,
  warmTtsCache,
  getApiKeysStatus,
  saveApiKeys,
} = jsonApi

// ── FormData endpoints (raw body, no JSON headers) ────────────
const FORM_TABLE = {
  uploadImage: ['/api/upload-image', (file) => {
    const form = new FormData()
    form.append('file', file)
    return form
  }],
  uploadMaterial: ['/api/materials/upload', ({ file, title, subject }) => {
    const form = new FormData()
    form.append('file', file)
    form.append('title', title)
    if (subject) form.append('subject', subject)
    return form
  }],
  submitFluencyCheck: ['/api/practice/fluency', (formData) => formData],
  gradeWorksheetPhoto: ['/api/teacher/grade-photo', (formData) => formData],
  importContentPackFile: ['/api/sync/packs/import', (file) => {
    const fd = new FormData()
    fd.append('file', file)
    return fd
  }],
  importStudentArchive: ['/api/students/import', ({ file, pin, targetStudentId = null }) => {
    const form = new FormData()
    form.append('file', file)
    form.append('pin', pin)
    if (targetStudentId) form.append('target_student_id', targetStudentId)
    return form
  }],
}

const formApi = defineFormApi(FORM_TABLE)

export const {
  uploadImage,
  uploadMaterial,
  submitFluencyCheck,
  gradeWorksheetPhoto,
  importContentPackFile,
  importStudentArchive,
} = formApi

// ── Blob download endpoints ───────────────────────────────────
const BLOB_TABLE = {
  downloadReportCard: [(studentId, language) => {
    const params = language ? `?language=${enc(language)}` : ''
    return `/api/students/${studentId}/report-card${params}`
  }, (studentId) => `LearnLocal_ReportCard_${studentId}.pdf`],
  downloadWeeklyReport: [(week) => `/api/teacher/report${week ? `?week=${week}` : ''}`,
    (week) => `LearnLocal_Report_${week || 'current'}.pdf`],
  exportStudentArchive: [(studentId) => `/api/students/${enc(studentId)}/export`,
    (studentId) => `learnlocal_student_${studentId}.zip`],
  exportStudentWithPin: [(studentId, pin) => `/api/students/${enc(studentId)}/export?pin=${enc(pin)}`,
    (studentId) => `learnlocal_student_${studentId}.zip`],
  downloadMultigradePlanPdf: [(subject) => {
    const qs = subject ? `?subject=${enc(subject)}` : ''
    return `/api/teacher/multigrade-plan/pdf${qs}`
  }, null],
  exportContentPackBlob: [(subject) => {
    const qs = subject ? `?subject=${enc(subject)}` : ''
    return `/api/sync/packs/export${qs}`
  }, null],
}

const blobApi = defineBlobApi(BLOB_TABLE)

export const {
  downloadReportCard,
  downloadWeeklyReport,
  exportStudentArchive,
  exportStudentWithPin,
  downloadMultigradePlanPdf,
  exportContentPackBlob,
} = blobApi

// ── Synchronous URL builders (no fetch) ───────────────────────
const URL_TABLE = {
  getNetworkQrUrl: (cacheKey = '') => {
    const suffix = cacheKey ? `?t=${enc(cacheKey)}` : ''
    return `${BASE}/api/network/qr.png${suffix}`
  },
  getMaterialFileUrl: (materialId) => `${BASE}/api/materials/${materialId}/file`,
}

export const {
  getNetworkQrUrl,
  getMaterialFileUrl,
} = URL_TABLE

export async function saveBlobAsPdf(blob, filename) {
  if (window.pywebview?.api?.save_file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        const base64 = reader.result.split(',')[1]
        window.pywebview.api.save_file(filename, base64)
          .then(result => resolve(result || { ok: true }))
          .catch(reject)
      }
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
  return { ok: true }
}

export async function requestFormData(path, form, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method: options.method || 'POST',
    headers: authHeaders(options.headers || {}),
    body: form,
  })
  if (!res.ok) {
    let message = `HTTP ${res.status}`
    try {
      const body = await res.json()
      message = body.detail || body.message || message
    } catch (_) {}
    const err = new Error(message)
    err.status = res.status
    throw err
  }
  return res.json()
}

// ── SSE streaming helper ────────────────────────────────────────
export async function streamSSE(url, body, onEvent, onDone) {
  const response = await fetch(url, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    let message = `HTTP ${response.status}`
    try { const b = await response.json(); message = b.detail || b.message || message } catch (_) {}
    throw new Error(message)
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let completed = false
  let firstTokenDelivered = false
  let tokenBatch = null
  let flushScheduled = false
  const scheduleFlush = () => {
    if (flushScheduled) return
    flushScheduled = true
    const run = () => {
      flushScheduled = false
      if (tokenBatch) {
        onEvent(tokenBatch)
        tokenBatch = null
      }
    }
    if (typeof window !== 'undefined' && window.requestAnimationFrame) {
      window.requestAnimationFrame(run)
    } else {
      setTimeout(run, 32)
    }
  }
  const flushTokens = () => {
    if (!tokenBatch) return
    const batch = tokenBatch
    tokenBatch = null
    flushScheduled = false
    onEvent(batch)
  }
  const handleEvent = (event) => {
    if (event.type === 'token' && typeof event.content === 'string') {
      if (!firstTokenDelivered) {
        firstTokenDelivered = true
        onEvent(event)
        return
      }
      const samePage = (tokenBatch?.page ?? null) === (event.page ?? null)
      if (tokenBatch && samePage) {
        tokenBatch = { ...tokenBatch, content: `${tokenBatch.content || ''}${event.content || ''}` }
      } else {
        flushTokens()
        tokenBatch = { ...event }
      }
      scheduleFlush()
      return
    }
    flushTokens()
    onEvent(event)
  }
  while (true) {
    const { done, value } = await reader.read()
    if (done) { flushTokens(); if (!completed) onDone?.(); break }
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        try {
          const event = JSON.parse(line.slice(6))
          if (event.type === 'model_switch') {
            window.dispatchEvent(new CustomEvent('learnlocal:model-switch', { detail: event }))
          }
          handleEvent(event)
          if (event.type === 'done') {
            flushTokens()
            completed = true
            onDone?.()
            await reader.cancel()
            return
          }
        } catch (_) {}
      }
    }
  }
}

const sseApi = defineSseApi({ teacherChat: '/api/teacher/chat' })

export const { teacherChat } = sseApi

// ── Feature 1 — Language-Adaptive AI Tutor ─────────────────────
const feature1Json = defineApi({
  getLanguages: ['GET', '/api/feature1/languages'],
  getSessions: ['GET', (studentId) => `/api/feature1/sessions/${enc(studentId)}`],
  getSession: ['GET', (studentId, materialId) =>
    `/api/feature1/sessions/${enc(studentId)}/${enc(materialId)}`],
  ask: ['POST', '/api/feature1/ask', (body) => ({ ...body, format: 'json' })],
})

const feature1Streams = defineSseApi({
  translateStream: '/api/feature1/translate',
  explainStream: '/api/feature1/explain',
  askStream: '/api/feature1/ask',
})

export const feature1 = {
  ...feature1Json,
  upload(formData) {
    return fetch(`${BASE}/api/feature1/upload`, { method: 'POST', headers: authHeaders(), body: formData })
      .then(async res => {
        if (!res.ok) {
          let msg = `HTTP ${res.status}`
          try { const b = await res.json(); msg = b.detail || b.message || msg } catch (_) {}
          throw new Error(msg)
        }
        return res.json()
      })
  },
  ...feature1Streams,
}

// Persona voice chat (Beyond Presence, online only)
export function endPersonaCall() {
  // No server-side cleanup needed for hosted BEY calls (free tier)
  return Promise.resolve()
}
