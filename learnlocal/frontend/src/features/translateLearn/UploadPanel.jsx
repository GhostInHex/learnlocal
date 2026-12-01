import {
  ArrowClockwise as RotateCcw,
  ArrowRight,
  BookOpen,
  CaretLeft as ChevronLeft,
  CheckCircle as CheckCircle2,
  Clock as Clock3,
  FileText,
  Globe,
  ArrowsOutSimple as Maximize2,
  Lightning as Zap,
  Sparkle as Sparkles,
  Upload,
  WarningCircle as AlertCircle,
} from '@phosphor-icons/react'
import LanguageSelect from '../../components/LanguageSelect'
import Spinner from '../../components/Spinner'
import { C, langName, sessionDateLabel, sessionPreview, TTSButton } from './shared'

export default function UploadPanel({
  mainPanel,
  material,
  fileType,
  fileObjectURL,
  pasteText,
  isDragging,
  appState,
  translationProgress,
  error,
  pasteMode,
  targetLanguage,
  sourceLanguage,
  languages,
  e4bAvailable,
  modelPreference,
  sessionsLoading,
  pastSessions,
  openingSession,
  detectedSourceLanguage,
  sourceReadLanguage,
  speak,
  playingPanel,
  onSetPasteText,
  onSetPasteMode,
  onReset,
  onSetModelPreference,
  onSetSourceLanguage,
  onSetTargetLanguage,
  onFileChosen,
  onTranslatePastedText,
  onDragOver,
  onDragLeave,
  onDrop,
  onOpenSession,
  fileInputRef,
}) {
  const isSmall = mainPanel !== 'upload'

  if (isSmall) return (
    <div className="tl-mini">
      <div className="tl-mini-head">
        <FileText size={13} color={C.primary} />
        <span className="tl-mini-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {material ? (material.type === 'text' ? 'Typed text' : 'Your file') : 'Nothing added yet'}
        </span>
        {(appState === 'uploading' || appState === 'translating') && <Spinner size={12} color={C.primary} />}
        <TTSButton speak={speak} playingPanel={playingPanel} panelName="upload" text={pasteText || material?.preview || ''} language={sourceReadLanguage} small />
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
    <div className="tl-panel-main">
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 20, flexWrap: 'wrap' }}>
        <BookOpen size={22} color={C.primary} />
        <Globe size={18} color={C.primary} />
        <span style={{ fontSize: 17, fontWeight: 500, color: C.textPrimary }}>Read in Your Language</span>
        {material && <TTSButton speak={speak} playingPanel={playingPanel} panelName="upload" text={pasteText || material?.preview || ''} language={sourceReadLanguage} />}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {pasteMode && (
            <button onClick={() => onSetPasteMode(false)}
              className="tl-ghost-btn">
              <ChevronLeft size={14} /> Use a file instead
            </button>
          )}
          {(material || pasteMode || appState !== 'idle') && (
            <button onClick={onReset} title="Start fresh"
              className="tl-ghost-btn">
              <RotateCcw size={14} /> Start fresh
            </button>
          )}
        {e4bAvailable && (
          <div style={{ display: 'flex', background: C.surfaceAlt, border: `1px solid ${C.border}`, borderRadius: 'var(--radius-frame)', padding: 'var(--space-1)', gap: 'var(--space-0-5)' }}>
            {[{ key: 'fast', label: 'Quick', icon: <Zap size={12} /> }, { key: 'deep', label: 'Thoughtful', icon: <Sparkles size={12} /> }].map(({ key, label, icon }) => (
              <button key={key} onClick={() => onSetModelPreference(key)}
                style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)', padding: 'var(--space-1) var(--space-3)', borderRadius: 'var(--radius-frame)', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 500, background: modelPreference === key ? C.primary : 'transparent', color: modelPreference === key ? 'var(--text-inverse)' : C.textSecondary, transition: 'all 0.15s' }}>
                {icon}{label}
              </button>
            ))}
          </div>
        )}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 140 }}>
          <label style={{ fontSize: 12, color: C.textSecondary, display: 'block', marginBottom: 4 }}>This material is in:</label>
          <LanguageSelect
            languages={languages}
            value={sourceLanguage}
            onChange={e => onSetSourceLanguage(e.target.value)}
            disabled={!!material}
            includeAutoDetect
            style={{ width: '100%', padding: 'var(--space-2) var(--space-2)', borderRadius: 'var(--radius-soft)', border: `1px solid ${C.border}`, background: C.surface, color: C.textPrimary, fontSize: 14, cursor: material ? 'default' : 'pointer', opacity: material ? 0.6 : 1 }}
          />
        </div>
        <div style={{ flex: 1, minWidth: 140 }}>
          <label style={{ fontSize: 12, color: C.textSecondary, display: 'block', marginBottom: 4 }}>I want to read it in:</label>
          <LanguageSelect
            languages={languages}
            value={targetLanguage}
            onChange={e => onSetTargetLanguage(e.target.value)}
            style={{ width: '100%', padding: 'var(--space-2) var(--space-2)', borderRadius: 'var(--radius-soft)', border: `1px solid ${C.border}`, background: C.surface, color: C.textPrimary, fontSize: 14, cursor: 'pointer' }}
          />
        </div>
      </div>

      {error && (
        <div style={{ display: 'flex', gap: 'var(--space-2)', background: C.warningSurface, border: `1px solid ${C.border}`, borderRadius: 'var(--radius-soft)', padding: 'var(--space-2) var(--space-4)', marginBottom: 14, fontSize: 13, color: C.textPrimary, alignItems: 'flex-start' }}>
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      )}

      {!pasteMode ? (
        fileObjectURL && fileType === 'pdf' ? (
          <iframe src={fileObjectURL} width="100%" height="100%" style={{ border: 'none', borderRadius: 'var(--radius-soft)', minHeight: 400, flex: 1, marginBottom: 14, display: 'block' }} title="Your document" />
        ) : fileObjectURL && fileType === 'image' ? (
          <img src={fileObjectURL} alt="Your material" style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 'var(--radius-soft)', maxHeight: 600, flex: 1, marginBottom: 14, display: 'block' }} />
        ) : (
        <div onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}
          style={{ flex: 1, border: `1px ${isDragging ? 'solid' : 'dashed'} ${isDragging ? C.primary : C.border}`, background: isDragging ? C.primaryLight : C.surfaceAlt, borderRadius: 'var(--radius-frame)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 'var(--space-3)', transition: 'all 0.15s', marginBottom: 14, minHeight: 140 }}>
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
                <div style={{ fontWeight: 500, color: C.textPrimary, fontSize: 15 }}>Drop a PDF or photo here, or paste some text</div>
                <div style={{ color: C.textSecondary, fontSize: 13, marginTop: 4 }}>PDF, JPG and PNG files all work</div>
              </div>
            </>
          )}
        </div>
        )
      ) : (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', marginBottom: 14 }}>
          <textarea value={pasteText} onChange={e => onSetPasteText(e.target.value)} placeholder="Paste or type the words you want to understand here"
            style={{ flex: 1, resize: 'none', border: `1px solid ${C.border}`, borderRadius: 'var(--radius-frame)', padding: 14, fontSize: 14, color: C.textPrimary, background: C.surfaceAlt, lineHeight: 1.6, minHeight: 120, boxSizing: 'border-box' }} />
          <div style={{ textAlign: 'right', fontSize: 11, color: C.textSecondary, marginTop: 4 }}>{pasteText.length} characters</div>
          {pasteText.trim().length > 0 && (
            <button onClick={onTranslatePastedText} style={{ width: '100%', height: 44, borderRadius: 'var(--radius-soft)', background: C.primary, color: 'var(--text-inverse)', border: 'none', fontWeight: 500, fontSize: 15, cursor: 'pointer', marginTop: 8 }}>Translate for Me</button>
          )}
        </div>
      )}

      {(sourceLanguage !== 'auto' || detectedSourceLanguage) && !error && (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)', background: C.surfaceAlt, border: `1px solid ${C.border}`, borderRadius: 'var(--radius-frame)', padding: 'var(--space-1) var(--space-3)', fontSize: 13, marginBottom: 12, color: C.textPrimary }}>
          <CheckCircle2 size={14} color={C.accentGreen} />
          {sourceLanguage !== 'auto'
            ? `Written in: ${langName(languages, sourceLanguage)}`
            : `We spotted: ${langName(languages, detectedSourceLanguage)}`}
        </div>
      )}

      {!material && !pasteMode && (sessionsLoading || pastSessions.length > 0) && (
        <div style={{ flexShrink: 0, marginBottom: 12, border: `1px solid ${C.border}`, borderRadius: 'var(--radius-frame)', background: C.surface, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', padding: 'var(--space-2) var(--space-2)', borderBottom: `1px solid ${C.border}` }}>
            <Clock3 size={14} color={C.primary} />
            <span style={{ fontSize: 13, fontWeight: 500, color: C.textPrimary, flex: 1 }}>Your recent lessons</span>
            {sessionsLoading && <Spinner size={13} color={C.primary} />}
          </div>
          <div style={{ maxHeight: 132, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {pastSessions.slice(0, 6).map(session => {
              const loadingThis = openingSession === session.material_id
              return (
                <button key={session.material_id} onClick={() => onOpenSession(session)} disabled={!!openingSession}
                  style={{ textAlign: 'left', border: `1px solid ${C.border}`, background: C.surfaceAlt, borderRadius: 'var(--radius-soft)', padding: 'var(--space-2) var(--space-2)', cursor: openingSession ? 'default' : 'pointer', color: C.textPrimary, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 'var(--space-2)', alignItems: 'center' }}>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {sessionDateLabel(session.updated_at || session.created_at)} - {langName(languages, session.target_language || targetLanguage)}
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
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button onClick={() => fileInputRef.current?.click()} disabled={appState === 'uploading' || appState === 'translating'}
            style={{ flex: 1, padding: 'var(--space-2) 0', borderRadius: 'var(--radius-soft)', border: `1px solid ${C.border}`, background: C.surface, color: C.textPrimary, fontWeight: 500, fontSize: 14, cursor: 'pointer' }}>
            Choose a File
          </button>
          <button onClick={() => onSetPasteMode(true)}
            style={{ flex: 1, padding: 'var(--space-2) 0', borderRadius: 'var(--radius-soft)', border: `1px solid ${C.border}`, background: C.surface, color: C.textPrimary, fontWeight: 500, fontSize: 14, cursor: 'pointer' }}>
            Type or Paste Text
          </button>
        </div>
      ) : null}
      <input ref={fileInputRef} type="file" accept="image/*,application/pdf" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; if (f) { onFileChosen(f) } }} />
    </div>
  )
}
