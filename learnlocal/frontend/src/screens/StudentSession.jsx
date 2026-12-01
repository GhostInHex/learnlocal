import { useEffect, useRef, useState } from 'react'
import { useNavigate, useOutletContext, useParams } from 'react-router-dom'
import {
  Camera,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  History,
  Languages,
  MessagesSquare,
  Plus,
  Send,
  Sparkles,
  X,
} from 'lucide-react'
import {
  feature1,
  getChatSessions,
  getHealth,
  getSessionMessages,
  getStudent,
  startPersonaCall,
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
import { useSSE } from '../hooks/useSSE'
import { cn } from '../lib/utils'
import { Alert, AlertDescription } from '../components/ui/alert'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Progress } from '../components/ui/progress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select'
import { Textarea } from '../components/ui/textarea'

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
          navigate('/')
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

  async function handlePersonaSelect(persona) {
    setShowPersonaPicker(false)
    setPersonaLoading(true)
    try {
      const data = await startPersonaCall(persona.id, student?.name || 'Student')
      setPersonaCallData({ ...data, persona })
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
      <Card className="flex min-h-0 flex-col overflow-hidden">
        <div className="flex items-center gap-2.5 border-b p-3.5 px-4">
          <span className="grid h-[42px] w-[42px] place-items-center rounded-[14px] bg-primary text-primary-foreground" aria-hidden>
            <Sparkles className="h-[21px] w-[21px]" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[1.08rem] font-extrabold">Your Tutor</div>
            <div className="text-[0.82rem] text-muted-foreground">
              LearnLocal Tutor · {languageName}
            </div>
          </div>
          {currentTopic && <MasteryBadge level={topMastery?.level} />}
          {isOnline && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5 rounded-full border-primary px-3 text-primary"
              onClick={() => setShowPersonaPicker(true)}
              disabled={personaLoading}
              title="Chat with a learning companion"
            >
              {personaLoading
                ? <span className="text-xs">Joining…</span>
                : <><MessagesSquare className="h-[18px] w-[18px]" /><span className="text-xs font-bold">Chat</span></>
              }
            </Button>
          )}
          <label className="inline-flex items-center gap-2 text-[0.86rem] text-muted-foreground">
            <Languages className="h-[18px] w-[18px]" />
            <Select
              value={conversationLanguage}
              onValueChange={lang => {
                setConversationLanguage(lang)
                startFreshChat({ ...student, language: lang })
              }}
              disabled={isThinking}
            >
              <SelectTrigger className="h-10 w-auto min-w-[120px] rounded-full" aria-label="Conversation language">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {languageOptions.map(lang => (
                  <SelectItem key={lang.code} value={lang.code}>{lang.flag} {lang.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        </div>

        {activeToolNotice && (
          <div className="border-b bg-muted px-4 py-2 text-[0.84rem] text-muted-foreground">
            {activeToolNotice}
          </div>
        )}

        {visibleUiMessage && (
          <div className="mx-4 mt-3">
            <Alert className="flex items-start gap-2 bg-accent">
              <CircleAlert className="mt-0.5 h-[18px] w-[18px] shrink-0" />
              <AlertDescription className="text-[0.9rem] text-foreground">{visibleUiMessage}</AlertDescription>
            </Alert>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
          {tutorPreparing && (
            <div className="mb-3 ml-1 inline-flex items-center gap-2 rounded-[14px] border bg-muted px-3 py-2.5 text-[0.9rem] font-bold text-muted-foreground">
              <Spinner size={16} color="var(--primary)" />
              <span>Getting your tutor ready...</span>
            </div>
          )}
          {messages.map((msg, i) => (
            <ChatMessage key={i} role={msg.role} content={msg.content} attachment={msg.attachment} isStreaming={msg.isStreaming} />
          ))}
          <div ref={messagesEndRef} />
        </div>

        {(imageAttachment || isUploadingImage) && (
          <div className="flex items-center gap-2.5 border-t bg-muted px-4 py-2.5">
            {imageAttachment?.preview && (
              <img
                src={imageAttachment.preview}
                alt=""
                className="h-[42px] w-[42px] rounded-[10px] border object-cover"
              />
            )}
            <span className="grid min-w-0 flex-1 gap-0.5 text-[0.88rem]">
              <span className="inline-flex items-center gap-2 font-extrabold">
                {isUploadingImage ? <Spinner size={16} color="var(--primary)" /> : <CircleCheck className="h-[18px] w-[18px] text-primary" />}
                {isUploadingImage ? 'Adding your photo...' : 'Photo ready'}
              </span>
              {imageAttachment?.name && (
                <span className="truncate whitespace-nowrap text-muted-foreground">
                  {imageAttachment.name}
                </span>
              )}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="rounded-full"
              onClick={() => { setImageB64(null); setImageAttachment(null) }}
              aria-label="Remove photo"
              disabled={isUploadingImage}
            >
              <X className="h-[18px] w-[18px]" />
            </Button>
          </div>
        )}

        <div className="flex items-end gap-2 border-t bg-card p-3">
          <input
            type="file"
            accept="image/*"
            capture="environment"
            ref={fileInputRef}
            onChange={handleImageSelect}
            className="hidden"
          />
          <Button type="button" variant="outline" size="icon" className="h-[42px] min-h-[42px] w-[42px] shrink-0 rounded-full" onClick={() => fileInputRef.current?.click()} title="Add a photo">
            <Camera className="h-[22px] w-[22px]" />
          </Button>
          <Textarea
            value={inputText}
            onChange={e => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder={tutorPreparing ? 'Getting your tutor ready...' : 'Ask me anything...'}
            className="max-h-[116px] min-h-[44px] flex-1 resize-none rounded-2xl bg-muted px-3 py-2.5 leading-relaxed"
          />
          <Button type="button" onClick={handleSend} disabled={!tutorCanSend || isThinking || isUploadingImage || (!inputText.trim() && !imageB64)} className="h-11 min-h-[44px] w-11 shrink-0 rounded-[14px]" size="icon" aria-label="Send message">
            {isThinking ? <Spinner size={22} color="#fff" /> : <Send className="h-[22px] w-[22px]" />}
          </Button>
        </div>
      </Card>
    )
  }

  function renderSavedChats() {
    return (
      <Card className="flex min-h-0 flex-col overflow-hidden p-3.5">
        <div className="mb-3 flex items-center gap-2">
          <History className="h-5 w-5 text-primary" />
          <div className="flex-1 font-extrabold">Your Past Chats</div>
          {savedChatsLoading && <Spinner size={18} color="var(--primary)" />}
        </div>
        <Button
          type="button"
          className="mb-3 w-full justify-center rounded-full"
          onClick={() => startFreshChat(student).catch(err => setUiMessage(err.message || 'A new chat is not ready yet - please try again in a moment.'))}
        >
          <Plus className="h-[18px] w-[18px]" />
          <span>Start a New Chat</span>
        </Button>
        <div className="grid min-h-0 gap-2 overflow-y-auto pr-0.5">
          {!savedChatsLoading && savedChats.length === 0 && (
            <div className="p-2 text-[0.9rem] leading-relaxed text-muted-foreground">
              Chats you have had will live here, ready to pick up again.
            </div>
          )}
          {savedChats.map(chat => (
            <button
              key={chat.id}
              type="button"
              className={cn(
                'w-full cursor-pointer rounded-xl border bg-muted p-2.5 text-left text-foreground transition-colors hover:border-primary',
                'disabled:cursor-default'
              )}
              onClick={() => openSavedChat(chat)}
              disabled={!!openingChatId}
            >
              <div className="flex items-center gap-2">
                <MessagesSquare className="h-[18px] w-[18px] text-primary" />
                <span className="min-w-0 flex-1 truncate whitespace-nowrap text-[0.86rem] font-bold">
                  {sessionDateLabel(chat.last_message_at || chat.started_at)}
                </span>
                {openingChatId === chat.id ? (
                  <Spinner size={16} color="var(--primary)" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                )}
              </div>
              <div className="mt-1.5 text-[0.82rem] leading-relaxed text-muted-foreground">
                {previewText(chat.preview)}
              </div>
            </button>
          ))}
        </div>
      </Card>
    )
  }

  if (mode === 'quiz' && quizData) {
    const q = quizData.questions[quizIndex]
    const total = quizData.questions.length

    return (
      <div className="grid h-auto min-h-0 gap-3.5 lg:h-full lg:grid-cols-[minmax(0,1fr)_minmax(248px,312px)]">
        <Card className="min-h-[560px] p-[22px] lg:min-h-0">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <div className="text-[1.08rem] font-extrabold">Show What You Know</div>
              {currentTopic && <div className="text-[0.86rem] text-muted-foreground">{currentTopic}</div>}
            </div>
            <span className="text-[0.86rem] text-muted-foreground">{quizIndex + 1} of {total}</span>
          </div>
          <Progress value={((quizIndex + 1) / total) * 100} className="mb-6 h-1.5" />
          <QuizCard
            question={q.question}
            options={q.options}
            onAnswer={handleQuizAnswer}
            answered={pendingAnswer !== null}
            selectedAnswer={pendingAnswer?.answer}
            correctAnswer={pendingAnswer?.correctAnswer}
          />
        </Card>
        {renderSavedChats()}
      </div>
    )
  }

  if (mode === 'result' && quizResult) {
    const correct = Math.round(quizResult.score * (quizData?.questions?.length || 1))
    const total = quizData?.questions?.length || 1
    const levelChanged = quizResult.new_level !== (quizResult.previous_level || quizResult.new_level)

    return (
      <div className="grid h-auto min-h-0 gap-3.5 lg:h-full lg:grid-cols-[minmax(0,1fr)_minmax(248px,312px)]">
        <Card className="items-center justify-center p-6 text-center">
          <div className="mb-2 text-[3rem] font-extrabold text-primary">
            {correct} / {total}
          </div>
          <p className="mb-6 text-muted-foreground">all done - nice work finishing</p>
          {levelChanged && (
            <Badge variant="secondary" className="mb-5 border px-3 py-2 text-sm font-bold text-foreground">
              You have grown to {quizResult.new_level.charAt(0).toUpperCase() + quizResult.new_level.slice(1)} - well done!
            </Badge>
          )}
          <div className="mb-6 w-full max-w-[420px]">
            <div className="mb-1.5 flex justify-between text-[0.86rem] text-muted-foreground">
              <span>Understanding: {currentTopic || 'this topic'}</span>
              <span>{Math.round(quizResult.mastery * 100)}%</span>
            </div>
            <Progress value={quizResult.mastery * 100} className="h-2.5" />
          </div>
          <p className="mb-7 text-[1.05rem]">{encouragement(quizResult.score)}</p>
          <Button type="button" onClick={handleKeepLearning} className="min-w-[180px] justify-center rounded-full">
            Keep Going
          </Button>
        </Card>
        {renderSavedChats()}
      </div>
    )
  }

  return (
    <div className="grid h-auto min-h-0 gap-3.5 lg:h-full lg:grid-cols-[minmax(0,1fr)_minmax(248px,312px)]">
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
