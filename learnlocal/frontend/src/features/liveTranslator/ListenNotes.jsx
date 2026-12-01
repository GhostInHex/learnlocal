import { CheckCircle as CheckCircle2, DownloadSimple as Download, FileText, Sparkle as Sparkles, SpeakerHigh as Volume2, StopCircle } from '@phosphor-icons/react'
import FormattedText from '../../components/FormattedText'
import Spinner from '../../components/Spinner'
import { C, renderMarkdown, TypingDots } from './shared'

export default function ListenNotes({
  isCompact,
  notesTab,
  notesText,
  transcriptText,
  targetLanguage,
  isDownloadingNotes,
  isDownloadingTranscript,
  pdfToast,
  tts,
  onDownloadPdf,
  onStartNew,
  onSetNotesTab,
}) {
  const notesParagraphs = notesText
    ? notesText.split('\n\n').filter(p => p.trim())
    : []

  return (
    <div className={isCompact ? 'lt-shell-auto' : 'lt-shell'}>
      {isCompact && (
        <div className="lt-tabs">
          <button type="button" onClick={() => onSetNotesTab('notes')} className="lt-tab-btn" style={{ border: `1px solid ${notesTab === 'notes' ? C.primary : C.border}`, background: notesTab === 'notes' ? C.primary : C.surface, color: notesTab === 'notes' ? 'var(--text-inverse)' : C.textPrimary }}>
            Notes
          </button>
          <button type="button" onClick={() => onSetNotesTab('transcript')} className="lt-tab-btn" style={{ border: `1px solid ${notesTab === 'transcript' ? C.primary : C.border}`, background: notesTab === 'transcript' ? C.primary : C.surface, color: notesTab === 'transcript' ? 'var(--text-inverse)' : C.textPrimary }}>
            Transcript
          </button>
        </div>
      )}

      {/* Two-panel split */}
      <div className={isCompact ? 'lt-split-auto' : 'lt-split'}>
        {/* LEFT — AI Notes */}
        {(!isCompact || notesTab === 'notes') && <div className="lt-panel lt-panel-main">
          <div className="lt-panel-head">
            <Sparkles size={16} color={C.primary} />
            <span className="lt-panel-title" style={{ color: C.textPrimary }}>Your Study Notes</span>
            <button
              onClick={() => onDownloadPdf('notes')}
              disabled={!notesText || isDownloadingNotes}
              title="Save notes as PDF"
              className="lt-icon-btn"
              style={{
                cursor: notesText ? 'pointer' : 'default',
                color: C.textSecondary,
                opacity: notesText ? 1 : 0.4,
              }}
            >
              {isDownloadingNotes
                ? <Spinner size={16} color={C.primary} />
                : <Download size={16} />}
            </button>
          </div>

          <div className="lt-panel-scroll">
            {!notesText && <TypingDots />}
            {notesParagraphs.map((para, i) => (
              <div key={i} style={{ marginBottom: 16, position: 'relative', paddingRight: 28 }}>
                {renderMarkdown(para)}
                {/* Per-paragraph TTS button */}
                <button
                  onClick={() => tts.speak(para, targetLanguage, `note-para-${i}`)}
                  className="lt-icon-btn"
                  style={{
                    position: 'absolute', top: 0, right: 0,
                    cursor: 'pointer',
                    color: tts.playingId === `note-para-${i}` ? C.primary : C.textSecondary,
                    padding: 2,
                  }}
                  title="Listen to this"
                >
                  {tts.playingId === `note-para-${i}`
                    ? <StopCircle size={14} />
                    : <Volume2 size={14} />}
                </button>
              </div>
            ))}
          </div>
        </div>}

        {/* RIGHT — Transcript */}
        {(!isCompact || notesTab === 'transcript') && <div className="lt-panel lt-panel-plain">
          <div className="lt-panel-head">
            <FileText size={16} color={C.textSecondary} />
            <span className="lt-panel-title" style={{ color: C.textPrimary }}>In Your Language</span>
            <button
              onClick={() => tts.speak(transcriptText, targetLanguage, 'transcript-full')}
              disabled={!transcriptText}
              className="lt-icon-btn"
              style={{
                cursor: transcriptText ? 'pointer' : 'default',
                color: tts.playingId === 'transcript-full' ? C.primary : C.textSecondary,
                opacity: transcriptText ? 1 : 0.4,
              }}
              title="Listen to this"
            >
              {tts.playingId === 'transcript-full' ? <StopCircle size={16} /> : <Volume2 size={16} />}
            </button>
            <button
              onClick={() => onDownloadPdf('transcript')}
              disabled={!transcriptText || isDownloadingTranscript}
              title="Save this as PDF"
              className="lt-icon-btn"
              style={{
                cursor: transcriptText ? 'pointer' : 'default',
                color: C.textSecondary,
                opacity: transcriptText ? 1 : 0.4,
              }}
            >
              {isDownloadingTranscript
                ? <Spinner size={16} color={C.primary} />
                : <Download size={16} />}
            </button>
          </div>

          <div className="lt-panel-scroll">
            {transcriptText ? (
              <FormattedText text={transcriptText} fontSize={14} headingSize={16} color={C.textSecondary} />
            ) : (
              <div style={{ color: C.textSecondary, fontSize: 13 }}>Nothing to show here yet.</div>
            )}
          </div>
        </div>}
      </div>

      {/* Bottom bar */}
      <div
        className="lt-bottombar"
        style={{
          minHeight: 56,
          padding: isCompact ? '10px' : '0 20px',
          gap: isCompact ? 10 : 16,
        }}
      >
        <CheckCircle2 size={18} color={C.green} />
        <span style={{ fontSize: 13, color: C.green, fontWeight: 500 }}>All saved for you</span>
        <div style={{ flex: 1 }} />
        <button
          onClick={onStartNew}
          style={{
            fontSize: 13, color: C.primary, background: 'none', border: 'none',
            cursor: 'pointer', fontWeight: 500,
            minHeight: 38, width: isCompact ? '100%' : 'auto', textAlign: isCompact ? 'center' : 'left',
          }}
        >
          ← Start a New Class
        </button>
      </div>
    {pdfToast && (
      <div
        className="lt-toast"
        style={{ background: pdfToast.ok ? 'var(--hue-5-mark)' : 'var(--fail-mark)' }}
      >
        {pdfToast.msg}
      </div>
    )}
    </div>
  )
}
