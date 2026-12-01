import { useState, useEffect, useRef } from 'react'
import { useOutletContext } from 'react-router-dom'
import {
  ArrowClockwise as RotateCcw,
  ArrowRight,
  ArrowsOutSimple as Maximize2,
  BookOpen,
  Camera,
  CaretLeft as ChevronLeft,
  CaretRight as ChevronRight,
  CheckCircle as CheckCircle2,
  Clock as Clock3,
  DownloadSimple as Download,
  FileText,
  Globe,
  Lightning as Zap,
  MagnifyingGlass as Search,
  Microphone,
  SpeakerHigh as Volume2,
  Sparkle as Sparkles,
  StopCircle,
  Translate as Languages,
  UploadSimple as Upload,
  WarningCircle as AlertCircle,
  X,
} from '@phosphor-icons/react'
import { feature1, saveBlobAsPdf } from '../api/client'
import { enqueueOfflineEvent, saveScannedPageOffline } from '../lib/offlineStore'
import { recordQuestPractice } from '../components/VillageLearningQuest'
import LanguageSelect from '../components/LanguageSelect'
import FormattedText, { normalizeOutputText } from '../components/FormattedText'
import Spinner from '../components/Spinner'
// -- Section --
const C = {
  primary: 'var(--accent)',
  primaryLight: 'var(--accent-soft)',
  surface: 'var(--surface)',
  surfaceAlt: 'var(--surface-soft)',
  border: 'var(--border)',
  textPrimary: 'var(--text)',
  textSecondary: 'var(--text-muted)',
  accentGreen: 'var(--success)',
  hover: 'var(--bg-soft)',
  danger: 'var(--accent)',
  warningSurface: 'var(--accent-soft)',
}
// -- Section --
function cleanMarkdownText(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/^```[a-zA-Z]*\s*$/gm, '')
    .replace(/^```\s*$/gm, '')
    .replace(/`/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd()
}

function renderInlineMarkdown(text) {
  const cleaned = String(text || '').replace(/_{2}(.+?)_{2}/g, '**$1**')
  const parts = cleaned.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2).replace(/\*/g, '')}</strong>
    }
    return <span key={i}>{part.replace(/\*/g, '')}</span>
  })
}

function renderMarkdown(text, opts = {}) {
  if (!text) return null
  return <FormattedText text={text} {...opts} color={C.textPrimary} />
}

function SkeletonLines() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '16px 0' }}>
      {['100%', '85%', '95%', '60%'].map((w, i) => (
        <div key={i} style={{ height: i % 2 === 0 ? 16 : 12, width: w, background: C.border, borderRadius: 4, animation: 'pulse 1.5s ease-in-out infinite alternate' }} />
      ))}
      <style>{`@keyframes pulse{from{opacity:.4}to{opacity:1}} @keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}} @keyframes blink{0%,100%{opacity:1}50%{opacity:0}}`}</style>
    </div>
  )
}
// -- Section --
export default function TranslateLearn() {
  const { student, studentId } = useOutletContext()

  // State
  const [appState, setAppState]             = useState('idle')
  const [mainPanel, setMainPanel]           = useState('upload')
  const [material, setMaterial]             = useState(null)
  const [targetLanguage, setTargetLanguage] = useState(student?.language || 'en')
  const [languages, setLanguages]           = useState([])
  const [currentPage, setCurrentPage]       = useState(1)
  const [translatedPages, setTranslatedPages] = useState({})
  const [tutorHistory, setTutorHistory]     = useState([])   // {type:'summary'|'question'|'answer', content:string, isStreaming:bool}
  const [isStreaming, setIsStreaming]        = useState(false)
  const [suggestedQs, setSuggestedQs]       = useState([])
  const [highlightedText, setHighlightedText] = useState(null)
  const [tooltipPos, setTooltipPos]         = useState(null)
  const [isDragging, setIsDragging]         = useState(false)
  const [pasteMode, setPasteMode]           = useState(false)
  const [pasteText, setPasteText]           = useState('')
  const [detectedLang, setDetectedLang]     = useState(null)
  const [sourceLanguage, setSourceLanguage] = useState('auto')
  const [searchQuery, setSearchQuery]       = useState('')
  const [error, setError]                   = useState(null)
  const [translationProgress, setTranslationProgress] = useState({ current: 0, total: 0 })
  const [modelPreference, setModelPreference]         = useState('fast')
  const [e4bAvailable, setE4bAvailable]               = useState(false)
  const [fileObjectURL, setFileObjectURL]             = useState(null)
  const [fileType, setFileType]                       = useState(null) // "pdf" | "image" | "text"
  const [playingPanel, setPlayingPanel]               = useState(null) // "upload"|"translate"|"explain"|null
  const [isDownloadingPdf, setIsDownloadingPdf]       = useState(false)
  const [pdfToast, setPdfToast]                       = useState(null)
  const [pastSessions, setPastSessions]               = useState([])
  const [sessionsLoading, setSessionsLoading]         = useState(false)
  const [openingSession, setOpeningSession]           = useState(null)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [scannerStage, setScannerStage] = useState('camera')
  const [scanLanguage, setScanLanguage] = useState(() => ['en', 'kn'].includes(student?.language) ? student.language : 'en')
  const [cameraError, setCameraError] = useState('')
  const [cameraReady, setCameraReady] = useState(false)
  const [scanError, setScanError] = useState('')
  const [scanBusy, setScanBusy] = useState(false)
  const [scanCompressionBadge, setScanCompressionBadge] = useState('')
  const [scanResult, setScanResult] = useState(null)
  const [scanAnswers, setScanAnswers] = useState({})
  const [scanPracticeResult, setScanPracticeResult] = useState(null)
  const [scanSaving, setScanSaving] = useState(false)
  const [scanDoubt, setScanDoubt] = useState('')
  const [scanDoubtAnswer, setScanDoubtAnswer] = useState('')
  const [scanAskBusy, setScanAskBusy] = useState(false)
  const [scanRecording, setScanRecording] = useState(false)
  const [scanSavedLocally, setScanSavedLocally] = useState(false)
  const videoRef = useRef(null)
  const cameraStreamRef = useRef(null)
  const scanFileRef = useRef(null)
  const scanRecorderRef = useRef(null)
  const scanMicStreamRef = useRef(null)
  const scanMicChunksRef = useRef([])
  const scanMicCancelledRef = useRef(false)
  const audioCtxRef                                   = useRef(null)
  const playingPanelRef                               = useRef(null)

  const fileInputRef     = useRef(null)
  const searchInputRef   = useRef(null)
  const isCancelledRef   = useRef(false)
  const historyScrollRef = useRef(null)
  const uploadInFlightRef = useRef(false)
  const pdfDownloadRef = useRef(false)
  const activeTranslationRef = useRef(null)
  const activeExplanationRef = useRef(null)
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth)
  const isCompact = viewportWidth < 860

  useEffect(() => { feature1.getLanguages().then(setLanguages).catch(() => {}) }, [])
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  useEffect(() => { if (student?.language) setTargetLanguage(student.language) }, [student])
  useEffect(() => {
    setScanLanguage(['en', 'kn'].includes(student?.language) ? student.language : 'en')
  }, [student?.language])
  useEffect(() => {
    fetch('/api/health').then(r => r.json()).then(d => setE4bAvailable(!!d.e4b_available)).catch(() => {})
  }, [])
  useEffect(() => {
    if (studentId) loadPastSessions()
  }, [studentId])
  useEffect(() => {
    const clear = () => setTooltipPos(null)
    window.addEventListener('scroll', clear)
    return () => window.removeEventListener('scroll', clear)
  }, [])
  useEffect(() => {
    if (historyScrollRef.current) {
      historyScrollRef.current.scrollTop = historyScrollRef.current.scrollHeight
    }
  }, [tutorHistory])
  useEffect(() => {
    return () => {
      if (fileObjectURL) URL.revokeObjectURL(fileObjectURL)
      if (audioCtxRef.current) { try { audioCtxRef.current.close() } catch (_) {} }
    }
  }, [fileObjectURL])
  useEffect(() => {
    if (!scannerOpen || scannerStage !== 'camera') return undefined
    let cancelled = false
    setCameraError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is unavailable in this browser or local address. Use the page-photo upload below.')
      return undefined
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        cameraStreamRef.current = stream
        setCameraReady(true)
        if (videoRef.current) videoRef.current.srcObject = stream
      })
      .catch(() => {
        setCameraError('Camera access is blocked here. Choose a photo of the page instead.')
      })
    return () => {
      cancelled = true
      stopScannerCamera()
    }
  }, [scannerOpen, scannerStage])
  useEffect(() => () => {
    scanMicCancelledRef.current = true
    if (scanRecorderRef.current && scanRecorderRef.current.state !== 'inactive') scanRecorderRef.current.stop()
    if (scanMicStreamRef.current) scanMicStreamRef.current.getTracks().forEach((track) => track.stop())
    scanMicStreamRef.current = null
    if (audioCtxRef.current) { try { audioCtxRef.current.close() } catch (_) {} }
    audioCtxRef.current = null
    window.speechSynthesis?.cancel()
  }, [])
// -- Section --
  async function loadPastSessions() {
    if (!studentId) return
    setSessionsLoading(true)
    try {
      const data = await feature1.getSessions(studentId)
      setPastSessions(data.sessions || [])
    } catch (_) {
      setPastSessions([])
    } finally {
      setSessionsLoading(false)
    }
  }

  async function openSavedSession(session) {
    const materialId = session?.material_id
    if (!materialId || openingSession) return
    setOpeningSession(materialId)
    setError(null)
    isCancelledRef.current = true
    activeTranslationRef.current = null
    activeExplanationRef.current = null
    uploadInFlightRef.current = false
    stopAudio()
    setPlayingPanel(null)
    setIsStreaming(false)

    try {
      const data = await feature1.getSession(studentId, materialId)
      if (fileObjectURL) {
        URL.revokeObjectURL(fileObjectURL)
        setFileObjectURL(null)
      }
      const restoredLanguage = data.target_language || targetLanguage
      const restoredType = data.type || 'text'
      const restoredHistory = []
      if (data.tutor_summary?.trim()) {
        restoredHistory.push({ type: 'summary', content: data.tutor_summary, isStreaming: false })
      }
      ;(data.tutor_history || []).forEach(entry => {
        if ((entry.type === 'question' || entry.type === 'answer') && entry.content) {
          restoredHistory.push({ type: entry.type, content: entry.content, isStreaming: false })
        }
      })

      setMaterial({
        material_id: data.material_id,
        type: restoredType,
        page_count: data.page_count || 1,
        preview: data.preview || data.translated_preview || '',
      })
      setFileType(restoredType)
      setPasteMode(false)
      setPasteText(restoredType === 'text' ? (data.preview || '') : '')
      setTargetLanguage(restoredLanguage)
      setDetectedLang(data.detected_language || data.source_language || null)
      setTranslatedPages({ 1: data.translated_text || '' })
      setCurrentPage(1)
      setTranslationProgress({ current: data.page_count || 1, total: data.page_count || 1 })
      setTutorHistory(restoredHistory)
      setSuggestedQs([])
      setHighlightedText(null)
      setTooltipPos(null)
      setSearchQuery('')
      setAppState('translated')
      setMainPanel('translate')
    } catch (err) {
      setError(err.message || 'That saved lesson did not open - shall we try again?')
    } finally {
      isCancelledRef.current = false
      setOpeningSession(null)
    }
  }

  function stopAudio() {
    if (audioCtxRef.current) {
      try { audioCtxRef.current.close() } catch (_) {}
      audioCtxRef.current = null
    }
    playingPanelRef.current = null
  }

  function handleReset() {
    isCancelledRef.current = true
    activeTranslationRef.current = null
    activeExplanationRef.current = null
    uploadInFlightRef.current = false
    pdfDownloadRef.current = false
    stopAudio()
    setPlayingPanel(null)
    setIsDownloadingPdf(false)
    if (fileObjectURL) { URL.revokeObjectURL(fileObjectURL); setFileObjectURL(null) }
    setFileType(null)
    setAppState('idle')
    setMainPanel('upload')
    setMaterial(null)
    setCurrentPage(1)
    setTranslatedPages({})
    setTranslationProgress({ current: 0, total: 0 })
    setTutorHistory([])
    setIsStreaming(false)
    setSuggestedQs([])
    setHighlightedText(null)
    setTooltipPos(null)
    setIsDragging(false)
    setPasteMode(false)
    setPasteText('')
    setDetectedLang(null)
    setSourceLanguage('auto')
    setSearchQuery('')
    setError(null)
  }
// -- Section --
  function gridAreaFor(panel) {
    const map = {
      upload:    { upload: 'main', translate: 'topLeft',    explain: 'bottomLeft' },
      translate: { upload: 'topLeft', translate: 'main',    explain: 'bottomLeft' },
      explain:   { upload: 'bottomLeft', translate: 'topLeft', explain: 'main'    },
    }
    return map[mainPanel][panel]
  }

  function panelContainerStyle(panel) {
    const area = gridAreaFor(panel)
    const base = { borderRadius: 12, overflow: 'hidden', position: 'relative', transition: 'all 0.4s cubic-bezier(0.4,0,0.2,1)', gridArea: area, minHeight: 0, minWidth: 0 }
    return area === 'main'
      ? { ...base, background: C.surface, boxShadow: '0 1px 3px rgba(0,0,0,0.12)', display: 'flex', flexDirection: 'column' }
      : { ...base, background: C.surfaceAlt, border: `1px solid ${C.border}`, cursor: 'pointer' }
  }
// -- Section --
  async function handleUpload(fileOrNull) {
    if (uploadInFlightRef.current) return
    uploadInFlightRef.current = true
    setError(null)
    setAppState('uploading')
    setMaterial(null)
    setTranslatedPages({})
    setTutorHistory([])
    setSuggestedQs([])
    setHighlightedText(null)
    setTooltipPos(null)
    setCurrentPage(1)

    try {
      const fd = new FormData()
      fd.append('student_id', studentId)
      fd.append('target_language', targetLanguage)
      if (sourceLanguage && sourceLanguage !== 'auto') fd.append('source_language_hint', sourceLanguage)
      if (fileOrNull) fd.append('file', fileOrNull)
      else fd.append('text_input', pasteText)

      const result = await feature1.upload(fd)
      setMaterial(result)
      setDetectedLang(result.detected_language)
      setAppState('translating')
      await startTranslation(result, targetLanguage)
    } catch (err) {
      setError(err.message || 'That did not go through - please check your file or text and try again.')
      setAppState('idle')
    } finally {
      uploadInFlightRef.current = false
    }
  }

  async function startTranslation(mat, lang) {
    const key = `${mat.material_id}:${lang}:${modelPreference}`
    if (activeTranslationRef.current?.key === key) return
    const run = { key, cancelled: false }
    activeTranslationRef.current = run
    isCancelledRef.current = false
    setIsStreaming(true)
    setTranslationProgress({ current: 0, total: mat.page_count || 1 })
    setTranslatedPages({})
    let hasContent = false

    try {
      await feature1.translateStream(
        { material_id: mat.material_id, student_id: studentId, target_language: lang, model_preference: modelPreference },
        (event) => {
          if (isCancelledRef.current || activeTranslationRef.current !== run) return
          if (event.type === 'token') {
            hasContent = true
            setTranslatedPages(prev => ({ ...prev, [event.page]: (prev[event.page] || '') + event.content }))
          } else if (event.type === 'model_switch') {
            if (event.page) {
              setTranslatedPages(prev => ({ ...prev, [event.page]: '' }))
            }
          } else if (event.type === 'page_complete') {
            if (typeof event.full_text === 'string') {
              hasContent = hasContent || event.full_text.trim().length > 0
              setTranslatedPages(prev => ({ ...prev, [event.page]: event.full_text }))
            }
            setTranslationProgress(prev => ({ ...prev, current: event.page }))
          } else if (event.type === 'error') {
            setError(event.message || 'Translation paused for a moment - please try again shortly.')
          }
        },
        () => {
          if (isCancelledRef.current || activeTranslationRef.current !== run) return
          setIsStreaming(false)
          activeTranslationRef.current = null
          if (hasContent) {
            setAppState('translated')
            setMainPanel('translate')
            setTimeout(loadPastSessions, 900)
            startExplanation(mat, lang)
          } else {
            setError(prev => prev || 'Nothing came back that time - please check your material and try again.')
            setAppState('idle')
          }
        }
      )
    } catch (err) {
      if (isCancelledRef.current || activeTranslationRef.current !== run) return
      activeTranslationRef.current = null
      setIsStreaming(false)
      setError(err.message || 'That translation did not go through - shall we try again?')
      setAppState('idle')
    }
  }

  async function startExplanation(mat, lang) {
    const key = `${mat.material_id}:${lang}:${modelPreference}`
    if (activeExplanationRef.current?.key === key) return
    const run = { key }
    activeExplanationRef.current = run
    setTutorHistory([{ type: 'summary', content: '', isStreaming: true }])
    setIsStreaming(true)
    try {
      await feature1.explainStream(
        { material_id: mat.material_id, student_id: studentId, language: lang, model_preference: modelPreference },
        (event) => {
          if (isCancelledRef.current || activeExplanationRef.current !== run) return
          if (event.type === 'token') {
            setTutorHistory(prev => {
              const next = [...prev]
              const last = next[next.length - 1]
              if (last && last.type === 'summary') next[next.length - 1] = { ...last, content: last.content + event.content }
              return next
            })
          } else if (event.type === 'error') {
            setError(event.message || 'That explanation did not come through - shall we try again?')
          }
        },
        async () => {
          if (isCancelledRef.current || activeExplanationRef.current !== run) return
          activeExplanationRef.current = null
          setTutorHistory(prev => {
            const next = [...prev]
            if (next.length > 0) next[next.length - 1] = { ...next[next.length - 1], isStreaming: false }
            return next
          })
          setIsStreaming(false)
          loadPastSessions()
          try {
            const res = await feature1.ask({ material_id: mat.material_id, student_id: studentId, question: '', language: lang, format: 'json', model_preference: modelPreference })
            if (!isCancelledRef.current) setSuggestedQs(res.questions || [])
          } catch (_) {}
        }
      )
    } catch (err) {
      if (isCancelledRef.current || activeExplanationRef.current !== run) return
      activeExplanationRef.current = null
      setTutorHistory(prev => {
        const next = [...prev]
        if (next.length > 0) next[next.length - 1] = { ...next[next.length - 1], isStreaming: false }
        return next
      })
      setIsStreaming(false)
      setError(err.message || 'That explanation did not come through - shall we try again?')
    }
  }

  async function handleAsk(question, highlighted) {
    if (!material || !question.trim()) return
    setIsStreaming(true)
    setMainPanel('explain')
    setAppState('explaining')
    setSearchQuery('')
    setTutorHistory(prev => [
      ...prev,
      { type: 'question', content: question, isStreaming: false },
      { type: 'answer', content: '', isStreaming: true },
    ])
    try {
      await feature1.askStream(
        { material_id: material.material_id, student_id: studentId, question, language: targetLanguage, highlighted_text: highlighted || null, model_preference: modelPreference },
        (event) => {
          if (!isCancelledRef.current && event.type === 'token') {
            setTutorHistory(prev => {
              const next = [...prev]
              const last = next[next.length - 1]
              if (last && last.type === 'answer') next[next.length - 1] = { ...last, content: last.content + event.content }
              return next
            })
          }
        },
        () => {
          if (!isCancelledRef.current) {
            setTutorHistory(prev => {
              const next = [...prev]
              if (next.length > 0) next[next.length - 1] = { ...next[next.length - 1], isStreaming: false }
              return next
            })
            setIsStreaming(false)
          }
        }
      )
    } catch (err) {
      if (isCancelledRef.current) return
      setTutorHistory(prev => {
        const next = [...prev]
        if (next.length > 0) next[next.length - 1] = { ...next[next.length - 1], isStreaming: false }
        return next
      })
      setIsStreaming(false)
      setError(err.message || 'That question did not go through - please ask it once more.')
    }
  }
// -- Section --
  function createBlobURLForFile(file) {
    const url = URL.createObjectURL(file)
    setFileObjectURL(url)
    if (file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf')) setFileType('pdf')
    else if (file.type.startsWith('image/')) setFileType('image')
    else setFileType('text')
  }

  function onDragOver(e) { e.preventDefault(); setIsDragging(true) }
  function onDragLeave()  { setIsDragging(false) }
  function onDrop(e)      { e.preventDefault(); setIsDragging(false); const f = e.dataTransfer.files[0]; if (f) { createBlobURLForFile(f); handleUpload(f) } }
// -- Section --
  function onTranslateMouseUp() {
    const sel = window.getSelection()
    const text = sel?.toString().trim()
    if (text && text.length > 5) {
      const rect = sel.getRangeAt(0).getBoundingClientRect()
      setHighlightedText(text)
      setTooltipPos({ top: rect.bottom + window.scrollY + 6, left: rect.left + window.scrollX })
    } else {
      setHighlightedText(null); setTooltipPos(null)
    }
  }

  const translatedText = translatedPages[currentPage] || ''
  const pageCount      = material?.page_count || 1
  const langName       = (code) => languages.find(l => l.code === code)?.name || code
  const detectedSourceLanguage = detectedLang && detectedLang !== 'unknown' ? detectedLang : null
  const sourceReadLanguage = (sourceLanguage !== 'auto' ? sourceLanguage : null) || detectedSourceLanguage || student?.language || 'en'
  const hasQuestions   = tutorHistory.some(e => e.type === 'question')

  function sessionDateLabel(value) {
    if (!value) return 'Saved earlier'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return 'Saved earlier'
    return date.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  }

  function sessionPreview(session) {
    return (session.translated_preview || session.tutor_preview || session.preview || 'Learning material in your language')
      .replace(/\s+/g, ' ')
      .trim()
  }

  function stopScannerCamera() {
    const stream = cameraStreamRef.current
    if (stream) stream.getTracks().forEach((track) => track.stop())
    cameraStreamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setCameraReady(false)
  }

  function stopScannerMic(cancel = true) {
    const recorder = scanRecorderRef.current
    if (cancel) scanMicCancelledRef.current = true
    if (recorder && recorder.state !== 'inactive') recorder.stop()
    scanRecorderRef.current = null
    const stream = scanMicStreamRef.current
    if (stream) stream.getTracks().forEach((track) => track.stop())
    scanMicStreamRef.current = null
    setScanRecording(false)
  }

  function closeScanner() {
    stopScannerCamera()
    stopScannerMic()
    if (playingPanelRef.current === 'scan-explanation') {
      stopAudio()
      setPlayingPanel(null)
    }
    window.speechSynthesis?.cancel()
    setScannerOpen(false)
  }

  function openScanner() {
    setScanResult(null)
    setScanPracticeResult(null)
    setScanAnswers({})
    setScanDoubt('')
    setScanDoubtAnswer('')
    setScanError('')
    setScanCompressionBadge('')
    setScanSavedLocally(false)
    setScannerStage('camera')
    setScannerOpen(true)
  }

  function formatBytes(bytes) {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    return `${Math.max(1, Math.round(bytes / 1024))} KB`
  }

  function canvasToJpeg(canvas, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not compress this page photo.')), 'image/jpeg', quality)
    })
  }

  async function loadImageSource(file) {
    if (window.createImageBitmap) return window.createImageBitmap(file)
    const objectUrl = URL.createObjectURL(file)
    try {
      const image = new Image()
      image.src = objectUrl
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject })
      return image
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  }

  async function compressPageSource(source, width, height, originalBytes) {
    const maxSideOptions = [1024, 900, 800, 700, 600]
    const qualityOptions = [0.72, 0.64, 0.56, 0.48]
    for (const maxSide of maxSideOptions) {
      const ratio = Math.min(1, maxSide / Math.max(width, height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(width * ratio))
      canvas.height = Math.max(1, Math.round(height * ratio))
      const context = canvas.getContext('2d', { alpha: false })
      if (!context) throw new Error('Image compression is unavailable in this browser.')
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      if ('filter' in context) {
        context.filter = 'grayscale(1) contrast(1.28)'
        context.drawImage(source, 0, 0, canvas.width, canvas.height)
        context.filter = 'none'
      } else {
        context.drawImage(source, 0, 0, canvas.width, canvas.height)
        const image = context.getImageData(0, 0, canvas.width, canvas.height)
        for (let i = 0; i < image.data.length; i += 4) {
          const gray = (image.data[i] * 0.299 + image.data[i + 1] * 0.587 + image.data[i + 2] * 0.114 - 128) * 1.28 + 128
          const value = Math.max(0, Math.min(255, gray))
          image.data[i] = value
          image.data[i + 1] = value
          image.data[i + 2] = value
        }
        context.putImageData(image, 0, 0)
      }
      for (const quality of qualityOptions) {
        const blob = await canvasToJpeg(canvas, quality)
        if (blob.size <= 120 * 1024) {
          return { blob, originalBytes, width: canvas.width, height: canvas.height }
        }
      }
    }
    throw new Error('This page photo is still too large to send efficiently. Move closer to one paragraph and try again.')
  }

  async function compressPageFile(file) {
    const source = await loadImageSource(file)
    try {
      return await compressPageSource(source, source.width, source.height, file.size || source.width * source.height * 4)
    } finally {
      source.close?.()
    }
  }

  async function compressCameraFrame() {
    const video = videoRef.current
    if (!video?.videoWidth || !video?.videoHeight) throw new Error('Wait until the camera preview is clear, then capture again.')
    // Estimate the uncompressed RGBA frame size for the before/after badge.
    return compressPageSource(video, video.videoWidth, video.videoHeight, video.videoWidth * video.videoHeight * 4)
  }

  async function sendCompressedScan(compressed) {
    setScanError('')
    setScanSaving(true)
    setScanCompressionBadge(`Compressed ${formatBytes(compressed.originalBytes)} → ${formatBytes(compressed.blob.size)} • Offline LAN`)
    setScannerStage('processing')
    stopScannerCamera()
    try {
      const form = new FormData()
      form.append('student_id', studentId)
      form.append('target_language', scanLanguage)
      form.append('source_language_hint', 'auto')
      form.append('file', compressed.blob, 'textbook-page.jpg')
      const page = await feature1.scanBookPage(form)
      setScanResult(page)
      setScanAnswers({})
      setScanPracticeResult(null)
      setScanDoubtAnswer('')
      setScannerStage('result')
      try {
        await saveScannedPageOffline(studentId, page)
        setScanSavedLocally(true)
      } catch (localError) {
        setScanError(localError.message || 'This device could not cache the scan.')
      }
      try {
        await feature1.saveScannedPage(studentId, page)
      } catch (_) {
        await enqueueOfflineEvent(studentId, 'scanned_page_save', { page }, `scan-save-${page.page_id}`)
        setScanError('Saved on this device. It will sync to the classroom database when connection returns.')
      }
    } catch (err) {
      setScannerStage('camera')
      setScanError(err.message || 'Could not explain this page. Check the local classroom connection and try again.')
    } finally {
      setScanSaving(false)
    }
  }

  async function captureBookPage() {
    setScanError('')
    setScanSaving(true)
    try {
      const compressed = await compressCameraFrame()
      await sendCompressedScan(compressed)
    } catch (err) {
      setScanError(err.message || 'Could not capture the page.')
      setScanSaving(false)
    }
  }

  async function handleScanFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setScanSaving(true)
    setScanError('')
    try {
      const compressed = await compressPageFile(file)
      await sendCompressedScan(compressed)
    } catch (err) {
      setScanError(err.message || 'Could not read that page image.')
      setScanSaving(false)
    }
  }

  async function submitScanPractice() {
    if (!scanResult || scanSaving || scanPracticeResult) return
    setScanSaving(true)
    setScanError('')
    const submissionId = globalThis.crypto?.randomUUID?.() || `scan-practice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const answers = (scanResult.micro_practice || []).map((question) => ({
      question_id: question.id,
      answer: scanAnswers[question.id] || '',
    }))
    const localCorrect = answers.reduce((count, answer) => {
      const question = scanResult.micro_practice.find((item) => item.id === answer.question_id)
      return count + (String(answer.answer).trim().toLocaleLowerCase() === String(question?.correct_answer || '').trim().toLocaleLowerCase() ? 1 : 0)
    }, 0)
    const payload = {
      student_id: studentId,
      page_id: scanResult.page_id,
      submission_id: submissionId,
      answers,
      page: scanResult,
    }
    let pendingSync = false
    try {
      const result = await feature1.submitScannedPagePractice(payload)
      setScanPracticeResult(result)
    } catch (err) {
      if (err.status && err.status < 500) {
        setScanError(err.message || 'Could not save these practice answers.')
        setScanSaving(false)
        return
      }
      try {
        await enqueueOfflineEvent(studentId, 'scanned_page_practice', payload, submissionId)
        pendingSync = true
        setScanPracticeResult({ correct_count: localCorrect, total: answers.length, pending_sync: true })
      } catch (_) {
        setScanError('Could not save the answers on this device. Please keep the page open and try again.')
      }
    } finally {
      setScanSaving(false)
    }
    recordQuestPractice(studentId, {
      activity_id: submissionId,
      type: 'scan_practice',
      date: new Date().toISOString().slice(0, 10),
      correct_count: localCorrect,
      total: answers.length,
      topics: [scanResult.topic, ...(scanResult.micro_practice || []).map((question) => question.topic)],
      pending_sync: pendingSync,
    })
  }

  async function askScanDoubt() {
    if (!scanResult || !scanDoubt.trim() || scanAskBusy) return
    setScanAskBusy(true)
    setScanDoubtAnswer('')
    setScanError('')
    try {
      const result = await feature1.askScannedPageDoubt({
        student_id: studentId,
        page_id: scanResult.page_id,
        target_language: scanLanguage,
        topic: scanResult.topic,
        extracted_text: scanResult.extracted_text,
        simple_explanation: scanResult.simple_explanation,
        question: scanDoubt.trim(),
      })
      setScanDoubtAnswer(result.answer || '')
    } catch (err) {
      setScanError(err.message || 'The local tutor could not answer that doubt right now.')
    } finally {
      setScanAskBusy(false)
    }
  }

  async function toggleScanVoiceInput() {
    if (scanRecording) {
      scanMicCancelledRef.current = false
      scanRecorderRef.current?.stop()
      return
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setScanError('Voice input is not available here. Type your doubt instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      scanMicStreamRef.current = stream
      scanMicChunksRef.current = []
      scanMicCancelledRef.current = false
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) => MediaRecorder.isTypeSupported?.(type))
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      scanRecorderRef.current = recorder
      recorder.ondataavailable = (event) => { if (event.data?.size) scanMicChunksRef.current.push(event.data) }
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop())
        scanMicStreamRef.current = null
        scanRecorderRef.current = null
        setScanRecording(false)
        if (scanMicCancelledRef.current) return
        const audio = new Blob(scanMicChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        if (!audio.size) return
        setScanAskBusy(true)
        try {
          const form = new FormData()
          form.append('student_id', studentId)
          form.append('language', scanLanguage)
          form.append('audio', audio, 'page-doubt.webm')
          const result = await feature1.transcribeScannedPageDoubt(form)
          setScanDoubt(result.transcript || '')
        } catch (err) {
          setScanError(err.message || 'Voice transcription failed. You can type your doubt instead.')
        } finally {
          setScanAskBusy(false)
        }
      }
      recorder.start()
      setScanRecording(true)
      setScanError('')
    } catch (_) {
      setScanError('Microphone access is unavailable. You can type your doubt instead.')
    }
  }
// -- Section --
  function speakWebSpeech(text, language, onEnd) {
    if (!window.speechSynthesis) { onEnd(); return }
    window.speechSynthesis.cancel()
    const BCP47 = { ar: 'ar', de: 'de-DE', en: 'en-US', es: 'es-ES', fr: 'fr-FR', hi: 'hi-IN', kn: 'kn-IN', pt: 'pt-BR', ru: 'ru-RU', sw: 'sw', tr: 'tr-TR', zh: 'zh-CN', 'zh-TW': 'zh-TW', ta: 'ta-IN', so: 'so', bn: 'bn-BD', am: 'am', si: 'si-LK', ti: 'ti', ur: 'ur' }
    const utt = new SpeechSynthesisUtterance(text.slice(0, 3000))
    utt.lang = BCP47[language] || language
    utt.onend = onEnd
    utt.onerror = onEnd
    window.speechSynthesis.speak(utt)
  }

  async function speakText(text, language, panelName, offlineOnly = false) {
    if (playingPanelRef.current === panelName) {
      stopAudio()
      window.speechSynthesis?.cancel()
      setPlayingPanel(null)
      return
    }
    if (!text || text.trim().length === 0) return

    stopAudio()
    window.speechSynthesis?.cancel()
    playingPanelRef.current = panelName
    setPlayingPanel(panelName)

    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)()
      audioCtxRef.current = ctx
      if (ctx.state === 'suspended') await ctx.resume()

      const response = await fetch('/api/tts/speak-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: normalizeOutputText(text).slice(0, 3000), language, offline_only: offlineOnly }),
      })
      if (!response.ok) {
        if (playingPanelRef.current === panelName) {
          playingPanelRef.current = null
          setPlayingPanel(null)
        }
        return
      }

      const reader = response.body.getReader()
      let buf = new Uint8Array(0)
      let scheduledUntil = ctx.currentTime
      let lastSource = null
      let gotAudio = false

      const flush = async () => {
        while (buf.length >= 4) {
          const chunkLen = new DataView(buf.buffer, 0, 4).getUint32(0, true)
          if (buf.length < 4 + chunkLen) break
          const wav = buf.slice(4, 4 + chunkLen)
          buf = buf.slice(4 + chunkLen)
          try {
            const decoded = await ctx.decodeAudioData(wav.buffer)
            if (audioCtxRef.current !== ctx) return
            const src = ctx.createBufferSource()
            src.buffer = decoded
            src.connect(ctx.destination)
            const startAt = Math.max(scheduledUntil, ctx.currentTime + 0.05)
            src.start(startAt)
            scheduledUntil = startAt + decoded.duration
            lastSource = src
            gotAudio = true
          } catch (e) {
            console.error('TTS decode error:', e)
          }
        }
      }

      while (true) {
        const { done, value } = await reader.read()
        if (value) {
          const merged = new Uint8Array(buf.length + value.length)
          merged.set(buf)
          merged.set(value, buf.length)
          buf = merged
          await flush()
        }
        if (done) break
      }

      if (lastSource) {
        lastSource.onended = () => {
          if (audioCtxRef.current === ctx) {
            playingPanelRef.current = null
            setPlayingPanel(null)
          }
        }
      } else if (gotAudio) {
        playingPanelRef.current = null
        setPlayingPanel(null)
      } else {
        // Server returned silence — fall back to browser Web Speech API
        speakWebSpeech(normalizeOutputText(text), language, () => {
          if (playingPanelRef.current === panelName) {
            playingPanelRef.current = null
            setPlayingPanel(null)
          }
        })
      }
    } catch (e) {
      console.error('TTS error:', e)
      if (playingPanelRef.current === panelName) playingPanelRef.current = null
      setPlayingPanel(null)
    }
  }
  function TTSButton({ panelName, text, language, small }) {
    const isPlaying = playingPanel === panelName
    const size = small ? 14 : 18
    return (
      <button
        onClick={e => { e.stopPropagation(); speakText(text, language, panelName) }}
        disabled={!text || text.trim().length === 0}
        title={isPlaying ? 'Stop reading' : 'Listen to this'}
        style={{ background: 'transparent', border: 'none', cursor: text ? 'pointer' : 'default', color: isPlaying ? C.primary : C.textSecondary, padding: 4, borderRadius: 6, display: 'flex', alignItems: 'center', opacity: text ? 1 : 0.4, flexShrink: 0 }}>
        {isPlaying ? <StopCircle size={size} /> : <Volume2 size={size} />}
      </button>
    )
  }
// -- Section --
  function filenameFromDisposition(disposition) {
    if (!disposition) return 'learnlocal-translation.pdf'
    const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i)
    if (utf8Match?.[1]) {
      try { return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, '')) } catch {}
    }
    const asciiMatch = disposition.match(/filename="?([^";]+)"?/i)
    return asciiMatch?.[1]?.trim() || 'learnlocal-translation.pdf'
  }

  async function downloadTranslation() {
    if (!material?.material_id || pdfDownloadRef.current) return
    pdfDownloadRef.current = true
    setIsDownloadingPdf(true)
    const params = new URLSearchParams({ student_id: studentId, target_language: targetLanguage })
    try {
      const response = await fetch(`/api/feature1/materials/${material.material_id}/export?${params}`)
      if (!response.ok) {
        let message = 'That PDF did not download - please try again in a moment.'
        try {
          const body = await response.json()
          message = body.detail || body.message || message
        } catch (_) {}
        setPdfToast({ ok: false, msg: message })
        setTimeout(() => setPdfToast(null), 5000)
        return
      }
      const blob = await response.blob()
      const filename = filenameFromDisposition(response.headers.get('Content-Disposition'))
      const result = await saveBlobAsPdf(blob, filename)
      const msg = result?.path ? `Saved to your Downloads` : 'Your PDF is saved'
      setPdfToast({ ok: true, msg: result?.ok === false ? 'That PDF did not save - please try again in a moment.' : msg })
      setTimeout(() => setPdfToast(null), 4000)
    } catch (e) {
      console.error('PDF export error:', e)
      setPdfToast({ ok: false, msg: 'That PDF did not save - please try again in a moment.' })
      setTimeout(() => setPdfToast(null), 4000)
    } finally {
      pdfDownloadRef.current = false
      setIsDownloadingPdf(false)
    }
  }
// -- Section --
  function renderUploadPanel() {
    const isSmall = gridAreaFor('upload') !== 'main'

    if (isSmall) return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
        <div style={{ padding: '7px 10px', display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, borderBottom: `1px solid ${C.border}` }}>
          <FileText size={13} color={C.primary} />
          <span style={{ fontSize: 11, fontWeight: 600, color: C.textPrimary, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {material ? (material.type === 'text' ? 'Typed text' : 'Your file') : 'Nothing added yet'}
          </span>
          {(appState === 'uploading' || appState === 'translating') && <Spinner size={12} color={C.primary} />}
          <TTSButton panelName="upload" text={pasteText || material?.preview || ''} language={sourceReadLanguage} small />
          <Maximize2 size={12} color={C.textSecondary} style={{ flexShrink: 0 }} />
        </div>
        {material ? (
          fileType === 'pdf' && fileObjectURL ? (
            <div style={{ overflow: 'hidden', height: '100%', width: '100%' }}>
              <iframe src={fileObjectURL} title="Your document" style={{ transform: 'scale(0.35)', transformOrigin: 'top left', width: '285%', height: '285%', border: 'none', pointerEvents: 'none' }} />
            </div>
          ) : fileType === 'image' && fileObjectURL ? (
            <img src={fileObjectURL} alt="Your material" style={{ width: '100%', objectFit: 'cover', flex: 1, minHeight: 0 }} />
          ) : (
            <div style={{ flex: 1, overflowY: 'auto', padding: 8, fontSize: 12, color: C.textSecondary, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
              {pasteText || material.preview || ''}
            </div>
          )
        ) : (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: 11, color: C.textSecondary }}>Add a file to begin</span>
          </div>
        )}
      </div>
    )

    return (
      <div style={{ padding: 24, display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
          <BookOpen size={22} color={C.primary} />
          <Globe size={18} color={C.primary} />
          <span style={{ fontSize: 17, fontWeight: 700, color: C.textPrimary }}>Read in Your Language</span>
          {material && <TTSButton panelName="upload" text={pasteText || material?.preview || ''} language={sourceReadLanguage} />}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {pasteMode && (
              <button onClick={() => setPasteMode(false)}
                style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.surface, color: C.textSecondary, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
                <ChevronLeft size={14} /> Use a file instead
              </button>
            )}
            {(material || pasteMode || appState !== 'idle') && (
              <button onClick={handleReset} title="Start fresh"
                style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.surface, color: C.textSecondary, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
                <RotateCcw size={14} /> Start fresh
              </button>
            )}
          {e4bAvailable && (
            <div style={{ display: 'flex', background: C.surfaceAlt, border: `1px solid ${C.border}`, borderRadius: 20, padding: 3, gap: 2 }}>
              {[{ key: 'fast', label: 'Quick', icon: <Zap size={12} /> }, { key: 'deep', label: 'Thoughtful', icon: <Sparkles size={12} /> }].map(({ key, label, icon }) => (
                <button key={key} onClick={() => setModelPreference(key)}
                  style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 12px', borderRadius: 16, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 600, background: modelPreference === key ? C.primary : 'transparent', color: modelPreference === key ? '#fff' : C.textSecondary, transition: 'all 0.15s' }}>
                  {icon}{label}
                </button>
              ))}
            </div>
          )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 140 }}>
            <label style={{ fontSize: 12, color: C.textSecondary, display: 'block', marginBottom: 4 }}>This material is in:</label>
            <LanguageSelect
              languages={languages}
              value={sourceLanguage}
              onChange={e => setSourceLanguage(e.target.value)}
              disabled={!!material}
              includeAutoDetect
              style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.surface, color: C.textPrimary, fontSize: 14, cursor: material ? 'default' : 'pointer', opacity: material ? 0.6 : 1 }}
            />
          </div>
          <div style={{ flex: 1, minWidth: 140 }}>
            <label style={{ fontSize: 12, color: C.textSecondary, display: 'block', marginBottom: 4 }}>I want to read it in:</label>
            <LanguageSelect
              languages={languages}
              value={targetLanguage}
              onChange={e => setTargetLanguage(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.surface, color: C.textPrimary, fontSize: 14, cursor: 'pointer' }}
            />
          </div>
        </div>

        {error && (
          <div style={{ display: 'flex', gap: 8, background: C.warningSurface, border: `1px solid ${C.border}`, borderRadius: 8, padding: '10px 14px', marginBottom: 14, fontSize: 13, color: C.textPrimary, alignItems: 'flex-start' }}>
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        {!pasteMode ? (
          fileObjectURL && fileType === 'pdf' ? (
            <iframe src={fileObjectURL} width="100%" height="100%" style={{ border: 'none', borderRadius: 8, minHeight: 400, flex: 1, marginBottom: 14, display: 'block' }} title="Your document" />
          ) : fileObjectURL && fileType === 'image' ? (
            <img src={fileObjectURL} alt="Your material" style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 8, maxHeight: 600, flex: 1, marginBottom: 14, display: 'block' }} />
          ) : (
          <div onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}
            style={{ flex: 1, border: `2px ${isDragging ? 'solid' : 'dashed'} ${isDragging ? C.primary : C.border}`, background: isDragging ? C.primaryLight : C.surfaceAlt, borderRadius: 12, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, transition: 'all 0.15s', marginBottom: 14, minHeight: 140 }}>
            {appState === 'uploading' || appState === 'translating' ? (
              <>
                <Spinner size={36} color={C.primary} />
                <span style={{ fontSize: 14, color: C.textSecondary }}>
                  {appState === 'uploading'
                    ? 'Sending your material...'
                    : translationProgress.total > 1
                      ? `Turning page ${translationProgress.current + 1} of ${translationProgress.total} into your language...`
                      : 'Working on your translation - this can take a little while...'}
                </span>
              </>
            ) : (
              <>
                <Upload size={36} color={C.textSecondary} />
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontWeight: 600, color: C.textPrimary, fontSize: 15 }}>Drop a PDF or photo here, or paste some text</div>
                  <div style={{ color: C.textSecondary, fontSize: 13, marginTop: 4 }}>PDF, JPG and PNG files all work</div>
                </div>
              </>
            )}
          </div>
          )
        ) : (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', marginBottom: 14 }}>
            <textarea value={pasteText} onChange={e => setPasteText(e.target.value)} placeholder="Paste or type the words you want to understand here"
              style={{ flex: 1, resize: 'none', border: `1px solid ${C.border}`, borderRadius: 12, padding: 14, fontSize: 14, color: C.textPrimary, background: C.surfaceAlt, lineHeight: 1.6, minHeight: 120, boxSizing: 'border-box' }} />
            <div style={{ textAlign: 'right', fontSize: 11, color: C.textSecondary, marginTop: 4 }}>{pasteText.length} characters</div>
            {pasteText.trim().length > 0 && (
              <button onClick={() => { setFileType('text'); handleUpload(null) }} style={{ width: '100%', height: 44, borderRadius: 8, background: C.primary, color: '#fff', border: 'none', fontWeight: 600, fontSize: 15, cursor: 'pointer', marginTop: 8 }}>Translate for Me</button>
            )}
          </div>
        )}

        {(sourceLanguage !== 'auto' || detectedSourceLanguage) && !error && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: C.surfaceAlt, border: `1px solid ${C.border}`, borderRadius: 20, padding: '4px 12px', fontSize: 13, marginBottom: 12, color: C.textPrimary }}>
            <CheckCircle2 size={14} color={C.accentGreen} />
            {sourceLanguage !== 'auto'
              ? `Written in: ${langName(sourceLanguage)}`
              : `We spotted: ${langName(detectedSourceLanguage)}`}
          </div>
        )}

        {!material && !pasteMode && (sessionsLoading || pastSessions.length > 0) && (
          <div style={{ flexShrink: 0, marginBottom: 12, border: `1px solid ${C.border}`, borderRadius: 10, background: C.surface, overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 10px', borderBottom: `1px solid ${C.border}` }}>
              <Clock3 size={14} color={C.primary} />
              <span style={{ fontSize: 13, fontWeight: 700, color: C.textPrimary, flex: 1 }}>Your recent lessons</span>
              {sessionsLoading && <Spinner size={13} color={C.primary} />}
            </div>
            <div style={{ maxHeight: 132, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {pastSessions.slice(0, 6).map(session => {
                const loadingThis = openingSession === session.material_id
                return (
                  <button key={session.material_id} onClick={() => openSavedSession(session)} disabled={!!openingSession}
                    style={{ textAlign: 'left', border: `1px solid ${C.border}`, background: C.surfaceAlt, borderRadius: 8, padding: '8px 10px', cursor: openingSession ? 'default' : 'pointer', color: C.textPrimary, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 8, alignItems: 'center' }}>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {sessionDateLabel(session.updated_at || session.created_at)} - {langName(session.target_language || targetLanguage)}
                      </span>
                      <span style={{ display: 'block', fontSize: 12, color: C.textSecondary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: 2 }}>
                        {sessionPreview(session)}
                      </span>
                    </span>
                    {loadingThis ? <Spinner size={14} color={C.primary} /> : <ArrowRight size={14} color={C.primary} />}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {!pasteMode ? (
          <button type="button" onClick={openScanner} disabled={appState === 'uploading' || appState === 'translating'}
            style={{ width: '100%', minHeight: 44, borderRadius: 9, border: 'none', background: C.primary, color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', marginBottom: 10, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Camera size={18} /> Scan Book Page with Camera
          </button>
        ) : null}

        {!pasteMode ? (
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={() => fileInputRef.current?.click()} disabled={appState === 'uploading' || appState === 'translating'}
              style={{ flex: 1, padding: '10px 0', borderRadius: 8, border: `1px solid ${C.border}`, background: C.surface, color: C.textPrimary, fontWeight: 600, fontSize: 14, cursor: 'pointer' }}>
              Choose a File
            </button>
            <button onClick={() => setPasteMode(true)}
              style={{ flex: 1, padding: '10px 0', borderRadius: 8, border: `1px solid ${C.border}`, background: C.surface, color: C.textPrimary, fontWeight: 600, fontSize: 14, cursor: 'pointer' }}>
              Type or Paste Text
            </button>
          </div>
        ) : null}
        <input ref={fileInputRef} type="file" accept="image/*,application/pdf" capture="environment" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; if (f) { createBlobURLForFile(f); handleUpload(f) } }} />
      </div>
    )
  }
// -- Section --
  function renderTranslatePanel() {
    const isSmall = gridAreaFor('translate') !== 'main'

    if (isSmall) return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
        <div style={{ padding: '7px 10px', display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, borderBottom: `1px solid ${C.border}` }}>
          <Languages size={13} color={C.primary} />
          <span style={{ fontSize: 11, fontWeight: 600, color: C.textPrimary, flex: 1 }}>In Your Language</span>
          {pageCount > 1 && <span style={{ fontSize: 10, background: C.primaryLight, color: C.primary, borderRadius: 10, padding: '1px 5px' }}>{currentPage}/{pageCount}</span>}
          {appState === 'translating' && <Spinner size={12} color={C.primary} />}
          <TTSButton panelName="translate" text={translatedText} language={targetLanguage} small />
          {translatedText && <button onClick={e => { e.stopPropagation(); downloadTranslation() }} disabled={isDownloadingPdf} title={isDownloadingPdf ? 'Getting your PDF ready' : 'Save as PDF'} style={{ background: 'transparent', border: 'none', cursor: isDownloadingPdf ? 'default' : 'pointer', color: isDownloadingPdf ? C.primary : C.textSecondary, padding: 4, display: 'flex', alignItems: 'center', flexShrink: 0, opacity: isDownloadingPdf ? 0.8 : 1 }}>{isDownloadingPdf ? <Spinner size={14} color={C.primary} /> : <Download size={14} />}</button>}
          <Maximize2 size={12} color={C.textSecondary} style={{ flexShrink: 0 }} />
        </div>
        {translatedText ? (
          <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
            <FormattedText text={translatedText} compact fontSize={12} headingSize={14} color={C.textPrimary} />
          </div>
        ) : (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 8 }}>
            <span style={{ fontSize: 11, color: C.textSecondary, textAlign: 'center' }}>
              {appState === 'translating' ? 'Translating for you...' : 'Your words will appear here'}
            </span>
          </div>
        )}
      </div>
    )

    return (
      <div style={{ padding: 24, display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, flexShrink: 0 }}>
          <Languages size={18} color={C.primary} />
          <span style={{ fontSize: 14, color: C.textSecondary }}>{detectedSourceLanguage ? langName(detectedSourceLanguage) : 'Starting language'}</span>
          <ArrowRight size={14} color={C.textSecondary} />
          <span style={{ fontSize: 14, fontWeight: 600, color: C.textPrimary }}>{langName(targetLanguage)}</span>
          {appState === 'translating' && <Spinner size={15} color={C.primary} />}
          <TTSButton panelName="translate" text={translatedText} language={targetLanguage} />
          {translatedText && (
            <button onClick={downloadTranslation} disabled={isDownloadingPdf} title={isDownloadingPdf ? 'Getting your PDF ready' : 'Save as PDF'}
              style={{ display: 'flex', alignItems: 'center', gap: 5, background: 'transparent', border: `1px solid ${C.border}`, borderRadius: 8, padding: '4px 10px', fontSize: 13, color: isDownloadingPdf ? C.primary : C.textSecondary, cursor: isDownloadingPdf ? 'default' : 'pointer', opacity: isDownloadingPdf ? 0.8 : 1 }}>
              {isDownloadingPdf ? <Spinner size={14} color={C.primary} /> : <Download size={14} />} {isDownloadingPdf ? 'Working…' : 'Save PDF'}
            </button>
          )}
        </div>

        {pageCount > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, flexShrink: 0 }}>
            <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}
              style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 6, padding: '4px 8px', cursor: 'pointer' }}><ChevronLeft size={14} /></button>
            <span style={{ fontSize: 13, color: C.textSecondary }}>Page {currentPage} of {pageCount}</span>
            <button onClick={() => setCurrentPage(p => Math.min(pageCount, p + 1))} disabled={currentPage === pageCount}
              style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 6, padding: '4px 8px', cursor: 'pointer' }}><ChevronRight size={14} /></button>
          </div>
        )}

        <div style={{ height: 1, background: C.border, marginBottom: 16, flexShrink: 0 }} />

        <div onMouseUp={onTranslateMouseUp} style={{ flex: 1, overflowY: 'auto', userSelect: 'text', lineHeight: 1.7 }}>
          {appState === 'translating' && !translatedText ? (
            <SkeletonLines />
          ) : translatedText ? (
            <div style={{ fontSize: 15, color: C.textPrimary }}>
              <FormattedText text={translatedText} fontSize={15} headingSize={18} color={C.textPrimary} />
              {appState === 'translating' && <span style={{ borderRight: '2px solid currentColor', animation: 'blink 1s step-end infinite', marginLeft: 2 }}>&nbsp;</span>}
            </div>
          ) : (
            <div style={{ color: C.textSecondary, fontSize: 14, textAlign: 'center', marginTop: 40 }}>
              {appState === 'idle' ? 'Add a document first, and its translation will show here.' : 'Your translation is on its way...'}
            </div>
          )}
        </div>

        {tooltipPos && highlightedText && (
          <div onClick={() => { setTooltipPos(null); handleAsk(`Explain: "${highlightedText}"`, highlightedText) }}
            style={{ position: 'fixed', top: tooltipPos.top, left: tooltipPos.left, background: C.primary, color: '#fff', padding: '6px 12px', borderRadius: 8, fontSize: 13, cursor: 'pointer', zIndex: 9999, display: 'flex', alignItems: 'center', gap: 6, boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }}>
            <Zap size={13} /> Explain This to Me
          </div>
        )}
      </div>
    )
  }
// -- Section --
  function renderExplainPanel() {
    const isSmall = gridAreaFor('explain') !== 'main'
    const anyStreaming = tutorHistory.some(e => e.isStreaming)

    if (isSmall) return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
        <div style={{ padding: '7px 10px', display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, borderBottom: `1px solid ${C.border}` }}>
          <Sparkles size={13} color={C.primary} />
          <span style={{ fontSize: 11, fontWeight: 600, color: C.textPrimary, flex: 1 }}>Your Tutor</span>
          {anyStreaming && <Spinner size={12} color={C.primary} />}
          <TTSButton panelName="explain" text={[...tutorHistory].reverse().find(e => e.type === 'summary' || e.type === 'answer')?.content || ''} language={targetLanguage} small />
          <Maximize2 size={12} color={C.textSecondary} style={{ flexShrink: 0 }} />
        </div>

        {tutorHistory.length > 0 ? (
          <div style={{ flex: 1, overflowY: 'auto', padding: 4 }}>
            {tutorHistory.slice(-3).map((entry, i) => {
              if (entry.type === 'summary') return (
                <div key={i} style={{ padding: 8, lineHeight: 1.5, WebkitMaskImage: 'linear-gradient(to bottom,black 70%,transparent 100%)', maskImage: 'linear-gradient(to bottom,black 70%,transparent 100%)' }}>
                  {renderMarkdown(entry.content, { fontSize: 12, headingSize: 14 })}
                  {entry.isStreaming && <span style={{ borderRight: '2px solid currentColor', animation: 'blink 1s step-end infinite' }}>&nbsp;</span>}
                </div>
              )
              if (entry.type === 'question') return (
                <div key={i} style={{ background: C.surfaceAlt, border: `1px solid ${C.border}`, borderRadius: 8, padding: '8px 12px', margin: '4px 8px', fontSize: 12, color: C.textPrimary, fontWeight: 500 }}>
                  {entry.content}
                </div>
              )
              if (entry.type === 'answer') return (
                <div key={i} style={{ background: C.surfaceAlt, borderRadius: 8, padding: '8px 12px', margin: '4px 8px', lineHeight: 1.5 }}>
                  {renderMarkdown(entry.content, { fontSize: 12, headingSize: 14 })}
                  {entry.isStreaming && <span style={{ borderRight: '2px solid currentColor', animation: 'blink 1s step-end infinite' }}>&nbsp;</span>}
                </div>
              )
              return null
            })}
          </div>
        ) : (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 8 }}>
            <span style={{ fontSize: 11, color: C.textSecondary, textAlign: 'center' }}>Your tutor will walk through your material here</span>
          </div>
        )}

        <div onClick={e => e.stopPropagation()}
          style={{ margin: 8, height: 36, borderRadius: 18, border: `1px solid ${C.border}`, background: C.surface, display: 'flex', alignItems: 'center', padding: '0 10px', gap: 6, flexShrink: 0 }}>
          <Search size={12} color={C.textSecondary} />
          <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
            onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter' && searchQuery.trim()) { setMainPanel('explain'); handleAsk(searchQuery, null) } }}
            onClick={e => e.stopPropagation()}
            placeholder="Ask about this material..."
            style={{ flex: 1, border: 'none', outline: 'none', fontSize: 13, color: C.textPrimary, background: 'transparent' }} />
          <button onClick={e => { e.stopPropagation(); if (searchQuery.trim()) { setMainPanel('explain'); handleAsk(searchQuery, null) } }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex' }}>
            <ArrowRight size={14} color={C.primary} />
          </button>
        </div>
      </div>
    )
// -- Section --
    return (
      <div style={{ padding: 24, display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, flexShrink: 0 }}>
          <Sparkles size={18} color={C.primary} />
          <span style={{ fontSize: 17, fontWeight: 700, color: C.textPrimary }}>Your Tutor</span>
          <TTSButton panelName="explain" text={[...tutorHistory].reverse().find(e => e.type === 'summary' || e.type === 'answer')?.content || ''} language={targetLanguage} />
          {hasQuestions && (
            <button onClick={() => {
              const summary = tutorHistory.find(e => e.type === 'summary')
              if (summary) {
                setTutorHistory([summary])
              } else if (material) {
                startExplanation(material, targetLanguage)
              }
            }} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: C.primary, cursor: 'pointer', fontSize: 13 }}>
              Back to the summary
            </button>
          )}
        </div>

        <div ref={historyScrollRef} style={{ flex: 1, overflowY: 'auto', marginBottom: 12 }}>
          {tutorHistory.length === 0 ? (
            <div style={{ color: C.textSecondary, fontSize: 14, textAlign: 'center', marginTop: 40 }}>
              {appState === 'idle' ? 'Add and translate a document first, then come back here.' : 'A friendly explanation will appear here once your translation is ready...'}
            </div>
          ) : (
            tutorHistory.map((entry, i) => {
              if (entry.type === 'summary') return (
                <div key={i} style={{ padding: 16 }}>
                  {isStreaming && !entry.content ? <SkeletonLines /> : renderMarkdown(entry.content)}
                  {entry.isStreaming && entry.content && <span style={{ borderRight: `2px solid ${C.primary}`, animation: 'blink 1s step-end infinite' }}>&nbsp;</span>}
                </div>
              )
              if (entry.type === 'question') return (
                <div key={i} style={{ background: C.surfaceAlt, border: `1px solid ${C.border}`, borderRadius: 10, padding: '12px 16px', fontSize: 14, color: C.textPrimary, fontWeight: 500, margin: '8px 0' }}>
                  {entry.content}
                </div>
              )
              if (entry.type === 'answer') return (
                <div key={i} style={{ background: C.surfaceAlt, borderRadius: 10, padding: '12px 16px', fontSize: 14, color: C.textPrimary, lineHeight: 1.7, margin: '8px 0' }}>
                  {entry.isStreaming && !entry.content ? <SkeletonLines /> : renderMarkdown(entry.content)}
                  {entry.isStreaming && entry.content && <span style={{ borderRight: `2px solid ${C.primary}`, animation: 'blink 1s step-end infinite' }}>&nbsp;</span>}
                </div>
              )
              return null
            })
          )}
        </div>

        {!isStreaming && suggestedQs.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12, flexShrink: 0 }}>
            {suggestedQs.map((q, i) => (
              <button key={i} onClick={() => handleAsk(q, null)}
                style={{ border: `1px solid ${C.border}`, borderRadius: 20, padding: '6px 14px', fontSize: 13, cursor: 'pointer', background: C.surface, color: C.textPrimary }}
                onMouseEnter={e => e.currentTarget.style.background = C.hover}
                onMouseLeave={e => e.currentTarget.style.background = C.surface}>
                {q}
              </button>
            ))}
          </div>
        )}

        <div style={{ height: 52, borderRadius: 26, border: `1px solid ${C.border}`, background: C.surface, boxShadow: '0 1px 3px rgba(0,0,0,0.1)', display: 'flex', alignItems: 'center', padding: '0 16px', gap: 10, flexShrink: 0 }}>
          <Search size={16} color={C.textSecondary} />
          <input ref={searchInputRef} value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleAsk(searchQuery, null) }}
            placeholder="What would you like to understand better?"
            style={{ flex: 1, border: 'none', outline: 'none', fontSize: 14, color: C.textPrimary, background: 'transparent' }} />
          <button onClick={() => handleAsk(searchQuery, null)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}>
            <ArrowRight size={18} color={C.primary} />
          </button>
        </div>
      </div>
    )
  }
// -- Section --
  const panelTabs = [
    ['upload', 'Your Material', FileText],
    ['translate', 'In Your Language', Languages],
    ['explain', 'Tutor Help', Sparkles],
  ]

  const toast = pdfToast && (
    <div style={{
      position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)',
      background: pdfToast.ok ? '#1e7e34' : '#c62828',
      color: '#fff', borderRadius: 10, padding: '12px 20px',
      fontSize: 14, fontWeight: 600, zIndex: 9999,
      boxShadow: '0 4px 20px rgba(0,0,0,0.25)',
      maxWidth: 'calc(100vw - 32px)', textAlign: 'center',
    }}>
      {pdfToast.msg}
    </div>
  )

  function renderScannerModal() {
    if (!scannerOpen) return null
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="scan-book-title"
        onClick={(event) => { if (event.target === event.currentTarget) closeScanner() }}
        style={{ position: 'fixed', inset: 0, zIndex: 2500, background: 'rgba(20, 18, 16, .68)', display: 'grid', placeItems: 'center', padding: 12 }}
      >
        <div style={{ width: 'min(100%, 760px)', maxHeight: '96dvh', overflowY: 'auto', background: C.surface, color: C.textPrimary, border: `1px solid ${C.border}`, borderRadius: 18, boxShadow: '0 18px 60px rgba(0,0,0,.3)', padding: isCompact ? 14 : 20, display: 'grid', gap: 14 }}>
          <header style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Camera size={22} color={C.primary} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 id="scan-book-title" style={{ fontSize: 18, margin: 0 }}>Scan Book Page</h2>
              <div style={{ fontSize: 12, color: C.textSecondary }}>A small grayscale image goes to the local classroom server.</div>
            </div>
            <button type="button" aria-label="Close scanner" onClick={closeScanner} style={{ border: 'none', background: 'transparent', color: C.textSecondary, padding: 6, cursor: 'pointer' }}><X size={20} /></button>
          </header>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ color: C.textSecondary, fontSize: 13 }}>Explain in:</span>
            {[['en', 'English'], ['kn', 'ಕನ್ನಡ']].map(([code, label]) => (
              <button key={code} type="button" onClick={() => setScanLanguage(code)} aria-pressed={scanLanguage === code}
                style={{ minHeight: 36, borderRadius: 18, border: `1px solid ${scanLanguage === code ? C.primary : C.border}`, background: scanLanguage === code ? C.primaryLight : C.surface, color: scanLanguage === code ? C.primary : C.textPrimary, padding: '0 14px', fontWeight: 700, cursor: 'pointer' }}>
                {label}
              </button>
            ))}
            <span style={{ marginLeft: 'auto', fontSize: 12, color: C.accentGreen, fontWeight: 700 }}>Offline LAN · local OCR + Gemma</span>
          </div>

          {!scanResult ? (
            <>
              {scannerStage === 'camera' ? (
                <>
                  <div style={{ position: 'relative', minHeight: 220, maxHeight: '48dvh', aspectRatio: '4/3', overflow: 'hidden', borderRadius: 12, background: '#161616', display: 'grid', placeItems: 'center' }}>
                    <video ref={videoRef} autoPlay playsInline muted aria-label="Live textbook page camera preview" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    <div aria-hidden="true" style={{ pointerEvents: 'none', position: 'absolute', left: '8%', right: '8%', top: '12%', bottom: '12%', border: '2px dashed rgba(255,255,255,.95)', borderRadius: 12, boxShadow: '0 0 0 999px rgba(0,0,0,.18)' }} />
                    <div style={{ position: 'absolute', left: 8, right: 8, bottom: 8, color: '#fff', textAlign: 'center', fontSize: 12, textShadow: '0 1px 3px #000' }}>Fit one paragraph or diagram inside the guide. Keep the page flat and steady.</div>
                    {cameraError && <div role="status" style={{ position: 'absolute', top: 10, left: 10, right: 10, padding: 10, borderRadius: 8, background: 'rgba(0,0,0,.72)', color: '#fff', fontSize: 13 }}>{cameraError}</div>}
                  </div>
                  <input ref={scanFileRef} type="file" accept="image/*" capture="environment" onChange={handleScanFile} style={{ display: 'none' }} />
                  {scanCompressionBadge && <div role="status" style={{ color: C.accentGreen, fontSize: 12, fontWeight: 700 }}>{scanCompressionBadge}</div>}
                  {scanError && <div role="alert" style={{ padding: 10, borderRadius: 8, background: C.warningSurface, color: C.textPrimary, fontSize: 13 }}>{scanError}</div>}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                    <button type="button" onClick={captureBookPage} disabled={!cameraReady || scanSaving} style={{ minHeight: 46, border: 'none', borderRadius: 10, background: C.primary, color: '#fff', fontWeight: 800, cursor: cameraReady && !scanSaving ? 'pointer' : 'default', opacity: cameraReady && !scanSaving ? 1 : .55 }}>
                      {scanSaving ? 'Compressing & explaining…' : 'Capture & Explain'}
                    </button>
                    <button type="button" onClick={() => scanFileRef.current?.click()} disabled={scanSaving} style={{ minHeight: 46, border: `1px solid ${C.border}`, borderRadius: 10, background: C.surfaceAlt, color: C.textPrimary, fontWeight: 700, cursor: 'pointer' }}>
                      Choose / take a page photo
                    </button>
                  </div>
                  {scanSaving && <div style={{ display: 'flex', gap: 8, justifyContent: 'center', alignItems: 'center', color: C.textSecondary, fontSize: 13 }}><Spinner size={16} color={C.primary} />Reading the page locally. No internet needed.</div>}
                </>
              ) : (
                <div role="status" style={{ minHeight: 220, display: 'grid', placeItems: 'center', gap: 10, color: C.textSecondary }}>
                  <Spinner size={32} color={C.primary} />
                  <span>Reading the photo with PaddleOCR, then asking local Gemma…</span>
                  {scanCompressionBadge && <span style={{ color: C.accentGreen, fontSize: 12, fontWeight: 700 }}>{scanCompressionBadge}</span>}
                </div>
              )}
            </>
          ) : (
            <div style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: C.textSecondary }}>Topic: <strong style={{ color: C.textPrimary }}>{scanResult.topic}</strong> · Grade {scanResult.grade_level}</span>
                {scanSavedLocally && <span style={{ marginLeft: 'auto', fontSize: 11, color: C.accentGreen, fontWeight: 700 }}>Saved to this device</span>}
              </div>
              {scanCompressionBadge && <div style={{ fontSize: 12, color: C.accentGreen, fontWeight: 700 }}>{scanCompressionBadge}</div>}
              {scanError && <div role="status" style={{ padding: 9, borderRadius: 8, background: C.primaryLight, color: C.textPrimary, fontSize: 12 }}>{scanError}</div>}

              <section style={{ border: `1px solid ${C.border}`, background: C.surfaceAlt, borderRadius: 12, padding: 14, display: 'grid', gap: 9 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontSize: 16 }}>Simple explanation</h3>
                  <button type="button" className="pill-button" onClick={() => speakText(scanResult.simple_explanation, scanLanguage, 'scan-explanation', true)} style={{ minHeight: 36, padding: '5px 10px' }}><Volume2 size={16} /> Listen to Explanation</button>
                </div>
                <FormattedText text={scanResult.simple_explanation} color={C.textPrimary} />
              </section>

              <section style={{ display: 'grid', gap: 8 }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>Key words</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8 }}>
                  {(scanResult.key_terms || []).map((term, index) => (
                    <div key={`${term.term}-${index}`} style={{ border: `1px solid ${C.border}`, borderRadius: 10, padding: 11, background: C.surface }}>
                      <strong>{term.term}</strong>{term.translation && <div style={{ color: C.primary, fontWeight: 700, marginTop: 3 }}>{term.translation}</div>}
                      <div style={{ color: C.textSecondary, fontSize: 13, marginTop: 4 }}>{term.definition}</div>
                    </div>
                  ))}
                </div>
              </section>

              <section style={{ display: 'grid', gap: 9 }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>Practice what you learned</h3>
                {(scanResult.micro_practice || []).map((question, index) => (
                  <div key={question.id} style={{ border: `1px solid ${C.border}`, borderRadius: 10, padding: 12, display: 'grid', gap: 8 }}>
                    <strong style={{ fontSize: 14 }}>{index + 1}. {question.question}</strong>
                    <div style={{ display: 'grid', gap: 6 }}>
                      {(question.options || []).length ? (question.options || []).map((option) => {
                        const selected = scanAnswers[question.id] === option
                        const reviewed = scanPracticeResult && !scanPracticeResult.pending_sync
                        const correct = String(option).trim().toLowerCase() === String(question.correct_answer).trim().toLowerCase()
                        return <button key={option} type="button" disabled={!!scanPracticeResult} onClick={() => setScanAnswers((prev) => ({ ...prev, [question.id]: option }))}
                          style={{ textAlign: 'left', padding: '9px 11px', borderRadius: 8, border: `1px solid ${selected ? C.primary : C.border}`, background: selected ? C.primaryLight : (reviewed && correct ? 'rgba(50,150,80,.12)' : C.surface), color: C.textPrimary, cursor: scanPracticeResult ? 'default' : 'pointer' }}>{option}</button>
                      }) : <input value={scanAnswers[question.id] || ''} disabled={!!scanPracticeResult} onChange={(event) => setScanAnswers((prev) => ({ ...prev, [question.id]: event.target.value }))} placeholder="Write your answer" style={{ minHeight: 40, border: `1px solid ${C.border}`, borderRadius: 8, padding: '8px 10px', background: C.surface, color: C.textPrimary }} />}
                    </div>
                    {scanPracticeResult && question.explanation && <div style={{ color: C.textSecondary, fontSize: 12 }}>{question.explanation}</div>}
                  </div>
                ))}
                {scanPracticeResult ? (
                  <div role="status" style={{ padding: 10, background: C.primaryLight, borderRadius: 9, color: C.textPrimary, fontWeight: 700 }}>
                    {scanPracticeResult.pending_sync
                      ? `${scanPracticeResult.correct_count} / ${scanPracticeResult.total} correct. Saved on this device; mastery will sync when reconnected.`
                      : `${scanPracticeResult.correct_count} / ${scanPracticeResult.total} correct. Topic mastery updated.`}
                  </div>
                ) : <button type="button" onClick={submitScanPractice} disabled={scanSaving} style={{ minHeight: 44, border: 'none', borderRadius: 9, background: C.primary, color: '#fff', fontWeight: 800, cursor: 'pointer' }}>{scanSaving ? 'Saving practice…' : 'Submit Practice'}</button>}
              </section>

              <section style={{ borderTop: `1px solid ${C.border}`, paddingTop: 12, display: 'grid', gap: 8 }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>Ask a Doubt About This Page</h3>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input value={scanDoubt} onChange={(event) => setScanDoubt(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') askScanDoubt() }} maxLength={1000} placeholder="Ask about a word, sentence, or diagram…" style={{ flex: 1, minWidth: 0, minHeight: 42, border: `1px solid ${C.border}`, borderRadius: 9, padding: '8px 10px', background: C.surface, color: C.textPrimary }} />
                  <button type="button" aria-label={scanRecording ? 'Stop voice recording' : 'Speak a doubt'} onClick={toggleScanVoiceInput} className="pill-button" style={{ minHeight: 42, padding: '5px 10px' }}>
                    {scanRecording ? <StopCircle size={18} /> : <Microphone size={18} />}
                  </button>
                  <button type="button" onClick={askScanDoubt} disabled={!scanDoubt.trim() || scanAskBusy} className="pill-button primary" style={{ minHeight: 42, padding: '5px 13px' }}>{scanAskBusy ? '…' : 'Ask'}</button>
                </div>
                {scanDoubtAnswer && <div style={{ background: C.surfaceAlt, borderRadius: 9, padding: 11, fontSize: 14 }}><FormattedText text={scanDoubtAnswer} color={C.textPrimary} /></div>}
                {scanRecording && <span role="status" style={{ color: C.primary, fontSize: 12 }}>Listening… tap the microphone again when you finish.</span>}
              </section>
              <button type="button" className="pill-button" onClick={openScanner} style={{ width: 'fit-content' }}><Camera size={16} /> Scan another page</button>
            </div>
          )}
          <input ref={scanFileRef} type="file" accept="image/*" capture="environment" onChange={handleScanFile} style={{ display: 'none' }} />
        </div>
      </div>
    )
  }

  if (isCompact) {
    return (
      <div style={{ position: 'relative', display: 'grid', gap: 10, minHeight: 'calc(100dvh - 116px)', background: C.surfaceAlt, borderRadius: 12, padding: 10, boxSizing: 'border-box' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, position: 'sticky', top: 0, zIndex: 5, background: C.surfaceAlt, paddingBottom: 2 }}>
          {panelTabs.map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMainPanel(key)}
              style={{
                minHeight: 42,
                borderRadius: 10,
                border: `1px solid ${mainPanel === key ? C.primary : C.border}`,
                background: mainPanel === key ? C.primaryLight : C.surface,
                color: mainPanel === key ? C.primary : C.textSecondary,
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                padding: '8px 6px',
                cursor: 'pointer',
                fontSize: 12,
              }}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, minHeight: 'calc(100dvh - 174px)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {mainPanel === 'upload' && renderUploadPanel()}
          {mainPanel === 'translate' && renderTranslatePanel()}
          {mainPanel === 'explain' && renderExplainPanel()}
        </div>
        {renderScannerModal()}
        {toast}
      </div>
    )
  }

  return (
    <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gridTemplateRows: 'minmax(0, 1fr) minmax(0, 1fr)', gridTemplateAreas: '"topLeft main" "bottomLeft main"', height: '100%', minHeight: 0, overflow: 'hidden', gap: 10, padding: 12, boxSizing: 'border-box', background: C.surfaceAlt }}>
      {/* Upload panel */}
      <div style={panelContainerStyle('upload')} onClick={gridAreaFor('upload') !== 'main' ? () => setMainPanel('upload') : undefined}>
        {renderUploadPanel()}
      </div>

      {/* Translate panel */}
      <div style={panelContainerStyle('translate')} onClick={gridAreaFor('translate') !== 'main' ? () => setMainPanel('translate') : undefined}>
        {renderTranslatePanel()}
      </div>

      {/* AI Tutor panel */}
      <div style={panelContainerStyle('explain')} onClick={gridAreaFor('explain') !== 'main' ? () => { setMainPanel('explain'); setTimeout(() => searchInputRef.current?.focus(), 450) } : undefined}>
        {renderExplainPanel()}
      </div>

      {renderScannerModal()}
      {toast}
    </div>
  )
}

