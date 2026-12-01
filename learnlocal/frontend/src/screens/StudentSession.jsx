import { useEffect, useRef, useState } from 'react'
import { useNavigate, useOutletContext, useParams } from 'react-router-dom'
import {
  Camera,
  CaretRight,
  CheckCircle,
  ChatCircleText,
  ClockCounterClockwise,
  PaperPlaneTilt,
  Paperclip,
  Plus,
  Sparkle,
  Translate,
  WarningCircle,
  X,
} from '@phosphor-icons/react'
import {
  feature1,
  getChatSessions,
  getHealth,
  getSessionMessages,
  getStudent,
  getPersonaVoiceMode,
  startPersonaCall,
  startPersonaSession,
  startSession,
  submitQuiz,
  uploadImage,
  warmupTutor,
} from '../api/client'
import PersonaPickerPopup from '../components/PersonaPickerPopup'
import PersonaVoiceChat from '../components/PersonaVoiceChat'
import ChatMessage from '../components/ChatMessage'
import MasteryBadge from '../components/MasteryBadge'
import QuizCard from '../components/QuizCard'
import Spinner from '../components/Spinner'
import TtsButton from '../components/TtsButton'
import { useSSE } from '../hooks/useSSE'

const TOOL_LABELS = {
  detect_language: 'Listening for your language...',
  retrieve_curriculum: 'Finding the right lesson for you...',
  generate_quiz: 'Putting together a few questions...',
  update_progress: 'Marking how far you have come...',
}

function encouragement(score) {
  if (score === 1) return 'Every single one - that is wonderful work!'
  if (score >= 0.75) return 'Really strong work. You should feel proud of that.'
  if (score >= 0.5) return 'You are getting there. A little more practice will help it stick.'
  return 'Good try. Let us go through it once more, together.'
}

function sessionDateLabel(value) {
  if (!value) return 'Earlier chat'
  try {
    return new Date(value).toLocaleString()
  } catch (_) {
    return value
  }
}

function previewText(value) {
  return String(value || 'A chat with your tutor')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
}

const css = `
@keyframes spin { to { transform: rotate(360deg); } }
.tutor-workspace {
  height: 100%;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(248px, 312px);
  gap: 14px;
}
.tutor-panel {
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.tutor-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--border);
}
.tutor-select {
  min-height: 40px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-1);
  padding: 0 12px;
  font: inherit;
  outline: none;
}
.tutor-icon-button {
  min-width: 42px;
  min-height: 42px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.tutor-input {
  flex: 1;
  min-height: 44px;
  max-height: 116px;
  resize: none;
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 10px 12px;
  background: var(--surface-card);
  color: var(--text-1);
  font: inherit;
  line-height: 1.5;
  outline: none;
}
.tutor-send {
  min-width: 44px;
  min-height: 44px;
  border: none;
  border-radius: 14px;
  background: var(--accent);
  color: var(--text-inverse);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.tutor-send:disabled {
  cursor: default;
  opacity: 0.55;
}
.saved-chat {
  width: 100%;
  border: 1px solid var(--border);
  background: var(--surface-card);
  color: var(--text-1);
  border-radius: 12px;
  padding: 10px;
  text-align: left;
  cursor: pointer;
}
.saved-chat:hover {
  border-color: var(--accent);
}
@media (max-width: 1100px) {
  .tutor-workspace {
    height: auto;
    grid-template-columns: 1fr;
  }
  .tutor-panel {
    min-height: 560px;
  }
}
`

export default function StudentSession() {
  const { studentId } = useParams()
  const outlet = useOutletContext() || {}
  const navigate = useNavigate()
  const { connect, disconnect } = useSSE()

  const [student, setStudent] = useState(outlet.student || null)
  const [sessionId, setSessionId] = useState(null)
  const [messages, setMessages] = useState([])
  const [currentTopic, setCurrentTopic] = useState(null)
  const [quizData, setQuizData] = useState(null)
  const [quizIndex, setQuizIndex] = useState(0)
  const [quizAnswers, setQuizAnswers] = useState([])
  const [quizResult, setQuizResult] = useState(null)
  const [mode, setMode] = useState('chat')
  const [imageB64, setImageB64] = useState(null)
  const [imageAttachment, setImageAttachment] = useState(null)
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [isThinking, setIsThinking] = useState(false)
  const [activeToolNotice, setActiveToolNotice] = useState(null)
  const [inputText, setInputText] = useState('')
  const [pendingAnswer, setPendingAnswer] = useState(null)
  const [languages, setLanguages] = useState([])
  const [conversationLanguage, setConversationLanguage] = useState('en')
  const [savedChats, setSavedChats] = useState([])
  const [savedChatsLoading, setSavedChatsLoading] = useState(false)
  const [openingChatId, setOpeningChatId] = useState(null)
  const [uiMessage, setUiMessage] = useState('')
  const [tutorWarmup, setTutorWarmup] = useState({ ready: false, loading: true, error: '', model: '' })

  const [isOnline, setIsOnline] = useState(false)
  const [showPersonaPicker, setShowPersonaPicker] = useState(false)
  const [personaCallData, setPersonaCallData] = useState(null)
  const [personaLoading, setPersonaLoading] = useState(false)

  const messagesEndRef = useRef(null)
  const fileInputRef = useRef(null)
  const initialized = useRef(false)
  const quizSubmittingRef = useRef(false)

  useEffect(() => {
    if (outlet.student) {
      setStudent(outlet.student)
      if (outlet.student.language) setConversationLanguage(outlet.student.language)
    }
  }, [outlet.student])

  useEffect(() => {
    feature1.getLanguages().then(setLanguages).catch(() => {})
  }, [])

  useEffect(() => {
    function refreshOnlineStatus() {
      getHealth()
        .then(s => setIsOnline(s.network?.use_26b === true))
        .catch(() => setIsOnline(false))
    }
    refreshOnlineStatus()
    window.addEventListener('learnlocal:model-switch', refreshOnlineStatus)
    return () => window.removeEventListener('learnlocal:model-switch', refreshOnlineStatus)
  }, [])

  useEffect(() => {
    let active = true
    let timer = null
    let attempts = 0

    async function pollWarmup() {
      try {
        const status = await warmupTutor()
        if (!active) return
        setTutorWarmup(status)
        if (status.ready) return
        if (status.error) {
          setUiMessage('Your tutor is still waking up. Give it a moment, then try again.')
          return
        }
        attempts += 1
        if (attempts >= 30) {
          setTutorWarmup(prev => ({ ...prev, loading: false, error: 'Your tutor is taking a little longer to get ready.' }))
          setUiMessage('Your tutor needs a little more time. Try sending your message again soon.')
          return
        }
        timer = window.setTimeout(pollWarmup, 1500)
      } catch (err) {
        if (!active) return
        setTutorWarmup({ ready: false, loading: false, error: err.message || 'Your tutor could not get started just yet.', model: '' })
        setUiMessage('Your tutor is still waking up. Give it a moment, then try again.')
      }
    }

    pollWarmup()
    return () => {
      active = false
      if (timer) window.clearTimeout(timer)
    }
  }, [])

  async function loadSavedChats() {
    if (!studentId) return
    setSavedChatsLoading(true)
    try {
      const data = await getChatSessions(studentId)
      setSavedChats(data.sessions || [])
    } catch (_) {
      setSavedChats([])
    } finally {
      setSavedChatsLoading(false)
    }
  }

  async function startFreshChat(studentRecord = student) {
    disconnect()
    setIsThinking(false)
    setActiveToolNotice(null)
    const sess = await startSession(studentId)
    setSessionId(sess.id)
    setMode('chat')
    setQuizData(null)
    setQuizResult(null)
    setQuizAnswers([])
    setQuizIndex(0)
    setCurrentTopic(null)
    setUiMessage('')
    setMessages([])
  }

  useEffect(() => {
    if (initialized.current) return
    initialized.current = true

    async function init() {
      try {
        const s = outlet.student || await getStudent(studentId)
        setStudent(s)
        setConversationLanguage(s.language || 'en')
        await startFreshChat(s)
        await loadSavedChats()
      } catch (err) {
        if (err.message?.includes('404') || err.message?.includes('not found')) {
          navigate('/login')
        } else {
          setUiMessage(err.message || 'Your tutor is still waking up.')
        }
      }
    }
    init()
  }, [studentId])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, mode])

  function appendUserMessage(content, attachment = null) {
    setMessages(prev => [...prev, { role: 'user', content, attachment, isStreaming: false }])
  }

  function appendAssistantMessage() {
    setMessages(prev => [...prev, { role: 'assistant', content: '', isStreaming: true }])
  }

  function updateLastAssistant(token) {
    setMessages(prev => {
      const copy = [...prev]
      const last = copy[copy.length - 1]
      if (last?.role === 'assistant') copy[copy.length - 1] = { ...last, content: last.content + token }
      return copy
    })
  }

  function finalizeLastAssistant() {
    setMessages(prev => {
      const copy = [...prev]
      const last = copy[copy.length - 1]
      if (last?.role === 'assistant') copy[copy.length - 1] = { ...last, isStreaming: false }
      return copy
    })
  }

  function sendMessage(text, img = null, sessId = null) {
    const sid = sessId || sessionId
    if (!sid) return

    appendUserMessage(text, img ? { type: 'image', label: imageAttachment?.name ? `Photo added: ${imageAttachment.name}` : 'Photo added' } : null)
    appendAssistantMessage()
    setIsThinking(true)
    setActiveToolNotice(null)
    setUiMessage('')

    connect(
      {
        student_id: studentId,
        session_id: sid,
        message: text,
        image_b64: img || null,
        language: conversationLanguage,
        model_preference: 'fast',
      },
      {
        onToken(content) {
          updateLastAssistant(content)
        },
        onToolStart(tool) {
          setActiveToolNotice(TOOL_LABELS[tool] || 'Working on it for you...')
        },
        onToolDone(tool, result) {
          setActiveToolNotice(null)
          if (tool === 'retrieve_curriculum' && result?.[0]?.passage) {
            const src = result[0]?.source?.replace('.txt', '').replace(/_/g, ' ')
            if (src) setCurrentTopic(src)
          }
          if (tool === 'generate_quiz' && result?.questions) {
            setQuizData(result)
            setQuizIndex(0)
            setQuizAnswers([])
            setMode('quiz')
          }
        },
        onDone() {
          setIsThinking(false)
          setActiveToolNotice(null)
          finalizeLastAssistant()
          loadSavedChats()
        },
        onError(message) {
          setIsThinking(false)
          setActiveToolNotice(null)
          finalizeLastAssistant()
          setMessages(prev => [
            ...prev,
            { role: 'assistant', content: `Something slowed us down just now: ${message}`, isStreaming: false },
          ])
        },
      }
    )
  }

  function handleSend() {
    const text = inputText.trim()
    if ((!text && !imageB64) || isThinking || tutorPreparing) return
    const img = imageB64
    const fallbackText = 'Please help me understand this image.'
    setInputText('')
    setImageB64(null)
    setImageAttachment(null)
    sendMessage(text || fallbackText, img)
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  async function handleImageSelect(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setUiMessage('')
    setIsUploadingImage(true)
    const blobUrl = URL.createObjectURL(file)
    setImageAttachment({
      name: file.name || 'Your photo',
      size: file.size || 0,
      preview: blobUrl,
      status: 'uploading',
    })
    try {
      const { image_b64 } = await uploadImage(file)
      URL.revokeObjectURL(blobUrl)
      setImageB64(image_b64)
      setImageAttachment({
        name: file.name || 'Your photo',
        size: file.size || 0,
        preview: `data:image/jpeg;base64,${image_b64}`,
        status: 'attached',
      })
    } catch (err) {
      URL.revokeObjectURL(blobUrl)
      setImageAttachment(null)
      setUiMessage(err.message || 'That photo did not attach - shall we try again?')
    } finally {
      setIsUploadingImage(false)
    }
    e.target.value = ''
  }

  async function openSavedChat(chat) {
    if (!chat?.id || openingChatId) return
    disconnect()
    setOpeningChatId(chat.id)
    setUiMessage('')
    setIsThinking(false)
    setActiveToolNotice(null)
    try {
      const data = await getSessionMessages(chat.id, studentId)
      const restored = (data.messages || [])
        .filter(msg => msg.role === 'user' || msg.role === 'assistant')
        .map(msg => ({ role: msg.role, content: msg.content || '', isStreaming: false }))
      setSessionId(chat.id)
      setMode('chat')
      setMessages(restored)
    } catch (err) {
      setUiMessage(err.message || 'That chat did not open just now - please try again.')
    } finally {
      setOpeningChatId(null)
    }
  }

  function handleQuizAnswer(answer) {
    if (quizSubmittingRef.current || pendingAnswer !== null) return
    quizSubmittingRef.current = true
    const question = quizData.questions[quizIndex]
    const isCorrect = answer === question.answer

    setPendingAnswer({ answer, isCorrect, correctAnswer: question.answer })

    setTimeout(async () => {
      const newAnswers = [...quizAnswers, {
        question_id: question.id,
        answer,
        correct_answer: question.answer,
      }]
      setQuizAnswers(newAnswers)
      setPendingAnswer(null)
      quizSubmittingRef.current = false

      if (quizIndex + 1 < quizData.questions.length) {
        setQuizIndex(i => i + 1)
      } else {
        try {
          const result = await submitQuiz({
            student_id: studentId,
            session_id: sessionId,
            topic: currentTopic || 'general',
            answers: newAnswers,
          })
          setQuizResult(result)
          setMode('result')
        } catch (_) {
          setUiMessage('Saving your answers did not go through - please check your connection and try again.')
          setMode('chat')
        }
      }
    }, 600)
  }

  function handleKeepLearning() {
    quizSubmittingRef.current = false
    setMode('chat')
    setQuizData(null)
    setQuizResult(null)
    setQuizAnswers([])
    setQuizIndex(0)
    setPendingAnswer(null)
  }

  async function handlePersonaSelect(persona, chosenMode) {
    setShowPersonaPicker(false)
    setPersonaLoading(true)
    try {
      let mode = 'bey'
      if (chosenMode) {
        mode = chosenMode
      } else {
        try {
          const saved = await getPersonaVoiceMode()
          if (saved?.mode) mode = saved.mode
        } catch (_) {}
      }
      const session = await startPersonaSession(persona.id, mode, conversationLanguage || 'en')
      let callUrl = ''
      if (session.mode === 'bey' || session.mode === 'both') {
        try {
          const data = await startPersonaCall(persona.id, student?.name || 'Student')
          callUrl = data.call_url || ''
        } catch (err) {
          if (session.mode === 'bey') throw err
        }
      }
      const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant' && !m.isStreaming && m.content?.trim())?.content || ''
      setPersonaCallData({
        call_url: callUrl,
        persona,
        mode: session.mode,
        greeting: session.greeting || '',
        elevenlabs_voice_id: session.elevenlabs_voice_id || null,
        lastAssistantMessage: lastAssistant,
        language: conversationLanguage || 'en',
      })
    } catch (err) {
      setUiMessage(err.message || 'Your companion is not reachable just now - please try again in a moment.')
    } finally {
      setPersonaLoading(false)
    }
  }

  const languageOptions = languages.length
    ? languages
    : [{ code: conversationLanguage || 'en', name: (conversationLanguage || 'en').toUpperCase(), flag: '' }]
  const languageName = languageOptions.find(lang => lang.code === conversationLanguage)?.name || conversationLanguage.toUpperCase()
  const topMastery = student?.topic_mastery?.[0]
  const tutorPreparing = tutorWarmup.loading && !tutorWarmup.ready && !tutorWarmup.error
  const tutorCanSend = tutorWarmup.ready || !!tutorWarmup.error
  const warmupUiMessage = tutorWarmup.error && !tutorWarmup.ready
    ? 'Your tutor is still waking up. Give it a moment, then try again.'
    : ''
  const visibleUiMessage = uiMessage || warmupUiMessage

  function renderChatPanel() {
    return (
      <section className="surface-card tutor-panel">
        <div className="tutor-toolbar">
          <span className="icon-only" aria-hidden style={{ width: 42, height: 42, borderRadius: 'var(--radius-frame)' }}>
            <Sparkle size={21} weight="duotone" />
          </span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 500, fontSize: '1.08rem' }}>Your Tutor</div>
            <div style={{ color: 'var(--text-2)', fontSize: '0.82rem' }}>
              LearnLocal Tutor · {languageName}
            </div>
          </div>
          {currentTopic && <MasteryBadge level={topMastery?.level} />}
          {isOnline && (
            <button
              type="button"
              className="tutor-icon-button"
              onClick={() => setShowPersonaPicker(true)}
              disabled={personaLoading}
              title="Chat with a learning companion"
              style={{ gap: 'var(--space-2)', paddingInline: 12, minWidth: 'auto', borderColor: 'var(--accent)', color: 'var(--accent)' }}
            >
              {personaLoading
                ? <span style={{ fontSize: '0.78rem' }}>Joining…</span>
                : <><ChatCircleText size={18} weight="duotone" /><span style={{ fontSize: '0.78rem', fontWeight: 500 }}>Chat</span></>
              }
            </button>
          )}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)', color: 'var(--text-2)', fontSize: '0.86rem' }}>
            <Translate size={18} weight="duotone" />
            <select
              className="tutor-select"
              value={conversationLanguage}
              onChange={e => {
                const lang = e.target.value
                setConversationLanguage(lang)
                startFreshChat({ ...student, language: lang })
              }}
              disabled={isThinking}
            >
              {languageOptions.map(lang => (
                <option key={lang.code} value={lang.code}>{lang.flag} {lang.name}</option>
              ))}
            </select>
          </label>
        </div>

        {activeToolNotice && (
          <div style={{
            padding: 'var(--space-2) var(--space-4)',
            borderBottom: '1px solid var(--border)',
            color: 'var(--text-2)',
            background: 'var(--surface-card)',
            fontSize: '0.84rem',
          }}>
            {activeToolNotice}
          </div>
        )}

        {visibleUiMessage && (
          <div style={{
            margin: 'var(--space-3) var(--space-4) 0',
            display: 'flex',
            gap: 'var(--space-2)',
            alignItems: 'flex-start',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-frame)',
            background: 'var(--surface-selected)',
            color: 'var(--text-1)',
            padding: 'var(--space-2) var(--space-3)',
            fontSize: '0.9rem',
          }}>
            <WarningCircle size={18} weight="duotone" />
            <span>{visibleUiMessage}</span>
          </div>
        )}

        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 'var(--space-4) var(--space-3)' }}>
          {tutorPreparing && (
            <div style={{
              margin: '0 var(--space-1) var(--space-3)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 'var(--space-2)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-frame)',
              background: 'var(--surface-card)',
              color: 'var(--text-2)',
              padding: 'var(--space-2) var(--space-3)',
              fontSize: '0.9rem',
              fontWeight: 500,
            }}>
              <Spinner size={16} color="var(--accent)" />
              <span>Getting your tutor ready...</span>
            </div>
          )}
          {messages.map((msg, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start', gap: 4 }}>
              <ChatMessage role={msg.role} content={msg.content} attachment={msg.attachment} isStreaming={msg.isStreaming} />
              {msg.role === 'assistant' && !msg.isStreaming && msg.content?.trim() && (
                <div style={{ paddingLeft: 6, marginTop: -8, marginBottom: 8 }}>
                  <TtsButton text={msg.content} language={conversationLanguage} panelId={`tutor-msg-${i}`} small />
                </div>
              )}
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {(imageAttachment || isUploadingImage) && (
          <div style={{
            padding: 'var(--space-2) var(--space-4)',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            background: 'var(--surface-card)',
          }}>
            {imageAttachment?.preview && (
              <img
                src={imageAttachment.preview}
                alt=""
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 'var(--radius-frame)',
                  objectFit: 'cover',
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                }}
              />
            )}
            <span style={{ color: 'var(--text-1)', display: 'grid', gap: 'var(--space-0-5)', minWidth: 0, flex: 1, fontSize: '0.88rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)', fontWeight: 500 }}>
                {isUploadingImage ? <Spinner size={16} color="var(--accent)" /> : <CheckCircle size={18} weight="fill" color="var(--accent)" />}
                {isUploadingImage ? 'Adding your photo...' : 'Photo ready'}
              </span>
              {imageAttachment?.name && (
                <span style={{ color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {imageAttachment.name}
                </span>
              )}
            </span>
            <button
              type="button"
              className="tutor-icon-button"
              onClick={() => { setImageB64(null); setImageAttachment(null) }}
              aria-label="Remove photo"
              disabled={isUploadingImage}
            >
              <X size={18} weight="bold" />
            </button>
          </div>
        )}

        <div style={{
          padding: 12,
          borderTop: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'flex-end',
          gap: 'var(--space-2)',
          background: 'var(--surface)',
        }}>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            ref={fileInputRef}
            onChange={handleImageSelect}
            style={{ display: 'none' }}
          />
          <button type="button" onClick={() => fileInputRef.current?.click()} className="tutor-icon-button" title="Add a photo">
            <Camera size={22} weight="duotone" />
          </button>
          <textarea
            value={inputText}
            onChange={e => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder={tutorPreparing ? 'Getting your tutor ready...' : 'Ask me anything...'}
            className="tutor-input"
          />
          <button type="button" onClick={handleSend} disabled={!tutorCanSend || isThinking || isUploadingImage || (!inputText.trim() && !imageB64)} className="tutor-send" aria-label="Send message">
            {isThinking ? <Spinner size={22} color="var(--text-inverse)" /> : <PaperPlaneTilt size={22} weight="bold" />}
          </button>
        </div>
      </section>
    )
  }

  function renderSavedChats() {
    return (
      <aside className="surface-card tutor-panel" style={{ padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 12 }}>
          <ClockCounterClockwise size={20} weight="duotone" color="var(--accent)" />
          <div style={{ fontWeight: 500, flex: 1 }}>Your Past Chats</div>
          {savedChatsLoading && <Spinner size={18} color="var(--accent)" />}
        </div>
        <button
          type="button"
          className="pill-button primary"
          onClick={() => startFreshChat(student).catch(err => setUiMessage(err.message || 'A new chat is not ready yet - please try again in a moment.'))}
          style={{ width: '100%', justifyContent: 'center', marginBottom: 12 }}
        >
          <Plus size={18} weight="bold" />
          <span>Start a New Chat</span>
        </button>
        <div style={{ display: 'grid', gap: 'var(--space-2)', overflowY: 'auto', minHeight: 0, paddingRight: 2 }}>
          {!savedChatsLoading && savedChats.length === 0 && (
            <div style={{ color: 'var(--text-2)', fontSize: '0.9rem', lineHeight: 1.5, padding: 8 }}>
              Chats you have had will live here, ready to pick up again.
            </div>
          )}
          {savedChats.map(chat => (
            <button key={chat.id} type="button" className="saved-chat" onClick={() => openSavedChat(chat)} disabled={!!openingChatId}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <ChatCircleText size={18} weight="duotone" color="var(--accent)" />
                <span style={{ fontWeight: 500, fontSize: '0.86rem', flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {sessionDateLabel(chat.last_message_at || chat.started_at)}
                </span>
                {openingChatId === chat.id ? (
                  <Spinner size={16} color="var(--accent)" />
                ) : (
                  <CaretRight size={16} weight="bold" color="var(--text-2)" />
                )}
              </div>
              <div style={{ color: 'var(--text-2)', fontSize: '0.82rem', lineHeight: 1.45, marginTop: 6 }}>
                {previewText(chat.preview)}
              </div>
            </button>
          ))}
        </div>
      </aside>
    )
  }

  if (mode === 'quiz' && quizData) {
    const q = quizData.questions[quizIndex]
    const total = quizData.questions.length

    return (
      <div className="tutor-workspace">
        <style>{css}</style>
        <section className="surface-card tutor-panel" style={{ padding: 22 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
            <div>
              <div style={{ fontWeight: 500, fontSize: '1.08rem' }}>Show What You Know</div>
              {currentTopic && <div style={{ color: 'var(--text-2)', fontSize: '0.86rem' }}>{currentTopic}</div>}
            </div>
            <span style={{ color: 'var(--text-2)', fontSize: '0.86rem' }}>{quizIndex + 1} of {total}</span>
          </div>
          <div style={{ height: 6, background: 'var(--surface-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-full)', overflow: 'hidden', marginBottom: 24 }}>
            <div style={{ height: '100%', width: `${((quizIndex + 1) / total) * 100}%`, background: 'var(--accent)' }} />
          </div>
          <QuizCard
            question={q.question}
            options={q.options}
            onAnswer={handleQuizAnswer}
            answered={pendingAnswer !== null}
            selectedAnswer={pendingAnswer?.answer}
            correctAnswer={pendingAnswer?.correctAnswer}
            language={conversationLanguage}
          />
        </section>
        {renderSavedChats()}
      </div>
    )
  }

  if (mode === 'result' && quizResult) {
    const correct = Math.round(quizResult.score * (quizData?.questions?.length || 1))
    const total = quizData?.questions?.length || 1
    const levelChanged = quizResult.new_level !== (quizResult.previous_level || quizResult.new_level)

    return (
      <div className="tutor-workspace">
        <style>{css}</style>
        <section className="surface-card tutor-panel" style={{ padding: 24, alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: '3rem', fontWeight: 500, color: 'var(--accent)', marginBottom: 8 }}>
            {correct} / {total}
          </div>
          <p style={{ color: 'var(--text-2)', marginBottom: 24 }}>all done - nice work finishing</p>
          {levelChanged && (
            <div style={{ background: 'var(--surface-selected)', color: 'var(--text-1)', border: '1px solid var(--border)', borderRadius: 'var(--radius-frame)', padding: 'var(--space-3) var(--space-5)', marginBottom: 20, fontWeight: 500 }}>
              You have grown to {quizResult.new_level.charAt(0).toUpperCase() + quizResult.new_level.slice(1)} - well done!
            </div>
          )}
          <div style={{ width: '100%', maxWidth: 420, marginBottom: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-2)', fontSize: '0.86rem', marginBottom: 6 }}>
              <span>Understanding: {currentTopic || 'this topic'}</span>
              <span>{Math.round(quizResult.mastery * 100)}%</span>
            </div>
            <div style={{ height: 10, background: 'var(--surface-card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${quizResult.mastery * 100}%`, background: 'var(--accent)' }} />
            </div>
          </div>
          <p style={{ fontSize: '1.05rem', marginBottom: 28 }}>{encouragement(quizResult.score)}</p>
          <button type="button" onClick={handleKeepLearning} className="pill-button primary" style={{ minWidth: 180, justifyContent: 'center' }}>
            Keep Going
          </button>
        </section>
        {renderSavedChats()}
      </div>
    )
  }

  return (
    <div className="tutor-workspace">
      <style>{css}</style>
      {renderChatPanel()}
      {renderSavedChats()}

      {showPersonaPicker && (
        <PersonaPickerPopup
          onSelect={handlePersonaSelect}
          onDismiss={() => setShowPersonaPicker(false)}
        />
      )}

      {personaCallData && (
        <PersonaVoiceChat
          callData={personaCallData}
          onClose={() => setPersonaCallData(null)}
        />
      )}
    </div>
  )
}