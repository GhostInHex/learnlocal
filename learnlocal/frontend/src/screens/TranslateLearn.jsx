import { useState, useEffect, useRef } from 'react'
import { useOutletContext } from 'react-router-dom'
import {
  FileText,

  Translate as Languages,
  Sparkle as Sparkles,
} from '@phosphor-icons/react'
import { feature1, saveBlobAsPdf } from '../api/client'
import { normalizeOutputText } from '../components/FormattedText'
import UploadPanel from '../features/translateLearn/UploadPanel'
import TranslatePanel from '../features/translateLearn/TranslatePanel'
import ExplainPanel from '../features/translateLearn/ExplainPanel'
import { C } from '../features/translateLearn/shared'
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
  const [isDownloadingPdf, setIsDownloadingPdf]       = useState(false)
  const [pdfToast, setPdfToast]                       = useState(null)
  const [pastSessions, setPastSessions]               = useState([])
  const [sessionsLoading, setSessionsLoading]         = useState(false)
  const [openingSession, setOpeningSession]           = useState(null)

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
    }
  }, [fileObjectURL])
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

  function handleReset() {
    isCancelledRef.current = true
    activeTranslationRef.current = null
    activeExplanationRef.current = null
    uploadInFlightRef.current = false
    pdfDownloadRef.current = false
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
// -- Section --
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
  function handleFileChosen(file) {
    createBlobURLForFile(file)
    handleUpload(file)
  }

  function translatePastedText() {
    setFileType('text')
    handleUpload(null)
  }

  function submitMiniSearch() {
    setMainPanel('explain')
    handleAsk(searchQuery, null)
  }

  function restoreSummary() {
    const summary = tutorHistory.find(e => e.type === 'summary')
    if (summary) {
      setTutorHistory([summary])
    } else if (material) {
      startExplanation(material, targetLanguage)
    }
  }

  const uploadPanel = (
    <UploadPanel
      mainPanel={mainPanel}
      material={material}
      fileType={fileType}
      fileObjectURL={fileObjectURL}
      pasteText={pasteText}
      isDragging={isDragging}
      appState={appState}
      translationProgress={translationProgress}
      error={error}
      pasteMode={pasteMode}
      targetLanguage={targetLanguage}
      sourceLanguage={sourceLanguage}
      languages={languages}
      e4bAvailable={e4bAvailable}
      modelPreference={modelPreference}
      sessionsLoading={sessionsLoading}
      pastSessions={pastSessions}
      openingSession={openingSession}
      detectedSourceLanguage={detectedSourceLanguage}
      sourceReadLanguage={sourceReadLanguage}
      speak={speakText}
      playingPanel={playingPanel}
      onSetPasteText={setPasteText}
      onSetPasteMode={setPasteMode}
      onReset={handleReset}
      onSetModelPreference={setModelPreference}
      onSetSourceLanguage={setSourceLanguage}
      onSetTargetLanguage={setTargetLanguage}
      onFileChosen={handleFileChosen}
      onTranslatePastedText={translatePastedText}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onOpenSession={openSavedSession}
      fileInputRef={fileInputRef}
    />
  )

  const translatePanel = (
    <TranslatePanel
      mainPanel={mainPanel}
      pageCount={pageCount}
      currentPage={currentPage}
      appState={appState}
      translatedText={translatedText}
      targetLanguage={targetLanguage}
      languages={languages}
      detectedSourceLanguage={detectedSourceLanguage}
      tooltipPos={tooltipPos}
      highlightedText={highlightedText}
      isDownloadingPdf={isDownloadingPdf}
      speak={speakText}
      playingPanel={playingPanel}
      onSetCurrentPage={setCurrentPage}
      onTranslateMouseUp={onTranslateMouseUp}
      onExplainHighlight={(text) => { setTooltipPos(null); handleAsk(`Explain: "${text}"`, text) }}
      onDownload={downloadTranslation}
    />
  )

  const explainPanel = (
    <ExplainPanel
      mainPanel={mainPanel}
      tutorHistory={tutorHistory}
      isStreaming={isStreaming}
      suggestedQs={suggestedQs}
      searchQuery={searchQuery}
      appState={appState}
      targetLanguage={targetLanguage}
      hasQuestions={hasQuestions}
      historyScrollRef={historyScrollRef}
      searchInputRef={searchInputRef}
      speak={speakText}
      playingPanel={playingPanel}
      onSetSearchQuery={setSearchQuery}
      onSubmitSearch={submitMiniSearch}
      onAsk={handleAsk}
      onBackToSummary={restoreSummary}
    />
  )

  const panelTabs = [
    ['upload', 'Your Material', FileText],
    ['translate', 'In Your Language', Languages],
    ['explain', 'Tutor Help', Sparkles],
  ]

  const toast = pdfToast && (
    <div
      className="tl-toast"
      style={{ background: pdfToast.ok ? 'var(--hue-5-mark)' : 'var(--fail-mark)' }}
    >
      {pdfToast.msg}
    </div>
  )

  if (isCompact) {
    return (
      <div className="tl-compact">
        <div className="tl-tabs">
          {panelTabs.map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMainPanel(key)}
              style={{
                minHeight: 42,
                borderRadius: 'var(--radius-frame)',
                border: `1px solid ${mainPanel === key ? C.primary : C.border}`,
                background: mainPanel === key ? C.primaryLight : C.surface,
                color: mainPanel === key ? C.primary : C.textSecondary,
                fontWeight: 500,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 'var(--space-2)',
                padding: 'var(--space-2) var(--space-2)',
                cursor: 'pointer',
                fontSize: 12,
              }}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 'var(--radius-frame)', minHeight: 'calc(100dvh - 174px)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {mainPanel === 'upload' && uploadPanel}
          {mainPanel === 'translate' && translatePanel}
          {mainPanel === 'explain' && explainPanel}
        </div>
        {toast}
      </div>
    )
  }

  return (
    <div className="tl-grid">
      {/* Upload panel */}
      <div className={`tl-grid-panel ${gridAreaFor('upload') === 'main' ? 'main' : 'mini'}`} style={{ gridArea: gridAreaFor('upload') }} onClick={gridAreaFor('upload') !== 'main' ? () => setMainPanel('upload') : undefined}>
        {uploadPanel}
      </div>

      {/* Translate panel */}
      <div className={`tl-grid-panel ${gridAreaFor('translate') === 'main' ? 'main' : 'mini'}`} style={{ gridArea: gridAreaFor('translate') }} onClick={gridAreaFor('translate') !== 'main' ? () => setMainPanel('translate') : undefined}>
        {translatePanel}
      </div>

      {/* AI Tutor panel */}
      <div className={`tl-grid-panel ${gridAreaFor('explain') === 'main' ? 'main' : 'mini'}`} style={{ gridArea: gridAreaFor('explain') }} onClick={gridAreaFor('explain') !== 'main' ? () => { setMainPanel('explain'); setTimeout(() => searchInputRef.current?.focus(), 450) } : undefined}>
        {explainPanel}
      </div>

      {toast}
    </div>
  )
}