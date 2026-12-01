import { useEffect, useRef, useState } from 'react'
import { useNavigate, useOutletContext, useParams } from 'react-router-dom'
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
import { useSSE } from '../hooks/useSSE'
import { TOOL_LABELS } from '../features/studentSession/helpers'
import ChatPanel from '../features/studentSession/ChatPanel'
import SavedChats from '../features/studentSession/SavedChats'
import QuizPanel from '../features/studentSession/QuizPanel'
import ResultPanel from '../features/studentSession/ResultPanel'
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
  const topMastery = student?.topic_mastery?.[0]
  const tutorPreparing = tutorWarmup.loading && !tutorWarmup.ready && !tutorWarmup.error
  const tutorCanSend = tutorWarmup.ready || !!tutorWarmup.error
  const warmupUiMessage = tutorWarmup.error && !tutorWarmup.ready
    ? 'Your tutor is still waking up. Give it a moment, then try again.'
    : ''
  const visibleUiMessage = uiMessage || warmupUiMessage

  const savedChatsPanel = (
    <SavedChats
      savedChats={savedChats}
      savedChatsLoading={savedChatsLoading}
      openingChatId={openingChatId}
      student={student}
      onStartFreshChat={() => startFreshChat(student).catch(err => setUiMessage(err.message || 'A new chat is not ready yet - please try again in a moment.'))}
      onOpenSavedChat={openSavedChat}
    />
  )
  if (mode === 'quiz' && quizData) {
    return (
      <div className="tutor-workspace">
        <QuizPanel
          quizData={quizData}
          quizIndex={quizIndex}
          currentTopic={currentTopic}
          pendingAnswer={pendingAnswer}
          conversationLanguage={conversationLanguage}
          onQuizAnswer={handleQuizAnswer}
        />
        {savedChatsPanel}
      </div>
    )
  }

  if (mode === 'result' && quizResult) {
    const correct = Math.round(quizResult.score * (quizData?.questions?.length || 1))
    const total = quizData?.questions?.length || 1
    const levelChanged = quizResult.new_level !== (quizResult.previous_level || quizResult.new_level)

    return (
      <div className="tutor-workspace">
        <ResultPanel
          quizResult={quizResult}
          quizData={quizData}
          currentTopic={currentTopic}
          onKeepLearning={handleKeepLearning}
        />
        {savedChatsPanel}
      </div>
    )
  }

  return (
    <div className="tutor-workspace">
      <ChatPanel
        currentTopic={currentTopic}
        topMastery={topMastery}
        isOnline={isOnline}
        personaLoading={personaLoading}
        conversationLanguage={conversationLanguage}
        languageOptions={languageOptions}
        isThinking={isThinking}
        activeToolNotice={activeToolNotice}
        visibleUiMessage={visibleUiMessage}
        tutorPreparing={tutorPreparing}
        messages={messages}
        imageAttachment={imageAttachment}
        isUploadingImage={isUploadingImage}
        imageB64={imageB64}
        inputText={inputText}
        tutorCanSend={tutorCanSend}
        student={student}
        messagesEndRef={messagesEndRef}
        fileInputRef={fileInputRef}
        onShowPersonaPicker={() => setShowPersonaPicker(true)}
        onConversationLanguageChange={e => {
          const lang = e.target.value
          setConversationLanguage(lang)
          startFreshChat({ ...student, language: lang })
        }}
        onClearImage={() => { setImageB64(null); setImageAttachment(null) }}
        onInputTextChange={e => setInputText(e.target.value)}
        onSend={handleSend}
        onKeyDown={handleKeyDown}
        onImageSelect={handleImageSelect}
      />
      {savedChatsPanel}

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