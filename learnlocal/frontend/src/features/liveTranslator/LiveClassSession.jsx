import { CheckCircle as CheckCircle2, DownloadSimple as Download, FileText, Sparkle as Sparkles, SpeakerHigh as Volume2, StopCircle } from '@phosphor-icons/react'
import FormattedText from '../../components/FormattedText'
import LanguageSelect from '../../components/LanguageSelect'
import Spinner from '../../components/Spinner'
import { C, langName, renderMarkdown, TypingDots } from './shared'

export default function LiveClassSession({
  joinedSession,
  liveStatus,
  liveChunks,
  liveNotes,
  liveSourceChunks,
  liveError,
  joinLang,
  languages,
  confusionState,
  isCompact,
  liveNotesTab,
  isDownloadingLiveNotes,
  isDownloadingLiveTranscript,
  livePdfToast,
  tts,
  onLeave,
  onConfusion,
  onSetJoinLang,
  onDownloadLivePdf,
  onSetLiveNotesTab,
}) {
  const statusColor = joinedSession.status === 'active' ? 'var(--hue-5-mark)' : joinedSession.status === 'paused' ? 'var(--warn-mark)' : 'var(--text-3)'
  const statusLabel = joinedSession.status === 'active' ? 'Happening Now' : joinedSession.status === 'paused' ? 'Paused for a Moment' : 'Finished'
  const isEnded = liveStatus === 'ended' || joinedSession.status === 'ended'

  // ── POST-SESSION: two-panel notes + transcript (mirrors personal mode notes phase) ──
  if (isEnded) {
    const liveNotesParagraphs = liveNotes ? liveNotes.split('\n\n').filter(p => p.trim()) : []
    const liveTranscriptText = liveChunks.map(c => c.text).filter(Boolean).join('\n\n')

    return (
      <div className={isCompact ? 'lt-shell-auto' : 'lt-shell'}>
        {isCompact && (
          <div className="lt-tabs">
            <button type="button" onClick={() => onSetLiveNotesTab('notes')} className="lt-tab-btn" style={{ border: `1px solid ${liveNotesTab === 'notes' ? C.primary : C.border}`, background: liveNotesTab === 'notes' ? C.primary : C.surface, color: liveNotesTab === 'notes' ? 'var(--text-inverse)' : C.textPrimary }}>My Notes</button>
            <button type="button" onClick={() => onSetLiveNotesTab('transcript')} className="lt-tab-btn" style={{ border: `1px solid ${liveNotesTab === 'transcript' ? C.primary : C.border}`, background: liveNotesTab === 'transcript' ? C.primary : C.surface, color: liveNotesTab === 'transcript' ? 'var(--text-inverse)' : C.textPrimary }}>What Was Said</button>
          </div>
        )}

        <div className={isCompact ? 'lt-split-auto' : 'lt-split'}>
          {/* LEFT — Your Study Notes */}
          {(!isCompact || liveNotesTab === 'notes') && (
            <div className="lt-panel lt-panel-main">
              <div className="lt-panel-head">
                <Sparkles size={16} color={C.primary} />
                <span className="lt-panel-title" style={{ color: C.textPrimary }}>Your Study Notes</span>
                <button
                  onClick={() => onDownloadLivePdf('notes')}
                  disabled={!liveNotes || isDownloadingLiveNotes}
                  title="Save notes as PDF"
                  className="lt-icon-btn"
                  style={{ cursor: liveNotes ? 'pointer' : 'default', color: C.textSecondary, opacity: liveNotes ? 1 : 0.4 }}
                >
                  {isDownloadingLiveNotes ? <Spinner size={16} color={C.primary} /> : <Download size={16} />}
                </button>
              </div>
              <div className="lt-panel-scroll">
                {!liveNotes && <TypingDots />}
                {liveNotesParagraphs.map((para, i) => (
                  <div key={i} style={{ marginBottom: 16, position: 'relative', paddingRight: 28 }}>
                    {renderMarkdown(para)}
                    <button
                      onClick={() => tts.speak(para, joinLang, `lc-note-para-${i}`)}
                      className="lt-icon-btn"
                      style={{ position: 'absolute', top: 0, right: 0, cursor: 'pointer', color: tts.playingId === `lc-note-para-${i}` ? C.primary : C.textSecondary, padding: 2 }}
                      title="Listen to this"
                    >
                      {tts.playingId === `lc-note-para-${i}` ? <StopCircle size={14} /> : <Volume2 size={14} />}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* RIGHT — In Your Language */}
          {(!isCompact || liveNotesTab === 'transcript') && (
            <div className="lt-panel lt-panel-plain">
              <div className="lt-panel-head">
                <FileText size={16} color={C.textSecondary} />
                <span className="lt-panel-title" style={{ color: C.textPrimary }}>In Your Language</span>
                <button
                  onClick={() => tts.speak(liveTranscriptText, joinLang, 'lc-transcript-full')}
                  disabled={!liveTranscriptText}
                  className="lt-icon-btn"
                  style={{ cursor: liveTranscriptText ? 'pointer' : 'default', color: tts.playingId === 'lc-transcript-full' ? C.primary : C.textSecondary, opacity: liveTranscriptText ? 1 : 0.4 }}
                  title="Listen to this"
                >
                  {tts.playingId === 'lc-transcript-full' ? <StopCircle size={16} /> : <Volume2 size={16} />}
                </button>
                <button
                  onClick={() => onDownloadLivePdf('transcript')}
                  disabled={!liveTranscriptText || isDownloadingLiveTranscript}
                  title="Save this as PDF"
                  className="lt-icon-btn"
                  style={{ cursor: liveTranscriptText ? 'pointer' : 'default', color: C.textSecondary, opacity: liveTranscriptText ? 1 : 0.4 }}
                >
                  {isDownloadingLiveTranscript ? <Spinner size={16} color={C.primary} /> : <Download size={16} />}
                </button>
              </div>
              <div className="lt-panel-scroll">
                {liveChunks.length === 0 ? (
                  <div style={{ color: C.textSecondary, fontSize: 13 }}>Nothing to show here yet.</div>
                ) : (
                  liveChunks.map((c, i) => (
                    <div key={i} style={{ marginBottom: 14, paddingBottom: 14, borderBottom: `1px solid ${C.border}` }}>
                      {c.timestamp && <div style={{ fontSize: 11, color: C.textSecondary, marginBottom: 4 }}>{typeof c.timestamp === 'string' ? c.timestamp.slice(11, 16) : c.timestamp}</div>}
                      <FormattedText text={c.text} compact fontSize={14} headingSize={15} color={C.textSecondary} />
                    </div>
                  ))
                )}
                {/* Original language panel (after class ends) */}
                {liveSourceChunks.length > 0 && (
                  <div style={{ marginTop: 16, borderTop: `1px solid ${C.border}`, paddingTop: 12 }}>
                    <div style={{ fontSize: 12, fontWeight: 500, color: C.textSecondary, marginBottom: 8 }}>
                      As your teacher said it ({joinedSession.source_language || 'original language'})
                    </div>
                    {liveSourceChunks.map((c, i) => (
                      <div key={i} style={{ fontSize: 13, lineHeight: 1.6, color: C.textSecondary, marginBottom: 6, paddingBottom: 6, borderBottom: i < liveSourceChunks.length - 1 ? `1px solid ${C.border}` : 'none', opacity: 0.75 }}>
                        {c.source_text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom bar */}
        <div
          className="lt-bottombar"
          style={{ minHeight: 56, padding: isCompact ? '10px' : '0 20px', gap: isCompact ? 10 : 16 }}
        >
          <CheckCircle2 size={18} color={C.green} />
          <span style={{ fontSize: 13, color: C.green, fontWeight: 500 }}>All saved for you</span>
          <div style={{ flex: 1 }} />
          <button
            onClick={onLeave}
            style={{ fontSize: 13, color: C.primary, background: 'none', border: 'none', cursor: 'pointer', fontWeight: 500, minHeight: 38, width: isCompact ? '100%' : 'auto', textAlign: isCompact ? 'center' : 'left' }}
          >
            ← Back to all classes
          </button>
        </div>

        {livePdfToast && (
          <div
            className="lt-toast"
            style={{ background: livePdfToast.ok ? 'var(--hue-5-mark)' : 'var(--fail-mark)' }}
          >
            {livePdfToast.msg}
          </div>
        )}
      </div>
    )
  }

  // ── ACTIVE / PAUSED: live translation view ───────────────────
  return (
    <div style={{ maxWidth: 700, margin: '0 auto', padding: 'var(--space-4)' }}>
      {/* Session header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flex: 1 }}>
          <span style={{ width: 10, height: 10, borderRadius: 'var(--radius-full)', background: statusColor, flexShrink: 0 }} />
          <span style={{ fontWeight: 500, fontSize: '1rem', color: C.textPrimary }}>{joinedSession.title || 'Live Class Together'}</span>
          <span style={{ fontSize: '0.78rem', color: statusColor, background: `${statusColor}20`, borderRadius: 'var(--radius-soft)', padding: 'var(--space-0-5) var(--space-2)', fontWeight: 500 }}>{statusLabel}</span>
        </div>
        {joinedSession.teacher_display_name && (
          <span style={{ fontSize: '0.82rem', color: C.textSecondary }}>{joinedSession.teacher_display_name}</span>
        )}
        <button
          type="button"
          onClick={onConfusion}
          disabled={confusionState === 'sending' || confusionState === 'cooldown'}
          style={{ minHeight: 36, padding: 'var(--space-2) var(--space-4)', border: `1px solid ${C.primary}`, borderRadius: 'var(--radius-soft)', background: C.primaryLight, color: C.primary, fontWeight: 500, cursor: confusionState === 'cooldown' ? 'default' : 'pointer', fontSize: '0.85rem', opacity: confusionState === 'sending' ? 0.65 : 1 }}
        >
          {confusionState === 'sending' ? 'Sending...' : confusionState === 'cooldown' ? 'Confused sent ✓' : confusionState === 'rate_limited' ? 'Already sent — wait 30s' : "I'm Confused"}
        </button>
        <button onClick={onLeave} style={{ minHeight: 36, padding: 'var(--space-2) var(--space-4)', border: '1px solid var(--border)', borderRadius: 'var(--radius-soft)', background: 'transparent', color: C.textSecondary, fontWeight: 500, cursor: 'pointer', fontSize: '0.85rem' }}>
          Leave Class
        </button>
      </div>

      {/* Error banner */}
      {liveError && (
        <div style={{ background: C.dangerLight, border: `1px solid ${C.danger}`, borderRadius: 'var(--radius-frame)', padding: 'var(--space-2) var(--space-4)', color: C.danger, fontSize: 13, marginBottom: 16 }}>
          {liveError}
        </div>
      )}

      {/* Language selector */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 16, flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.85rem', color: C.textSecondary, fontWeight: 500 }}>I want to read in:</span>
        <LanguageSelect languages={languages} value={joinLang} onChange={e => onSetJoinLang(e.target.value)}
          style={{ border: `1px solid ${C.border}`, borderRadius: 'var(--radius-soft)', padding: 'var(--space-2) var(--space-3)', background: C.surface, color: C.textPrimary, fontSize: '0.9rem', minHeight: 36 }} />
      </div>

      {/* Live transcript with timestamps */}
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 'var(--radius-frame)', padding: 16, minHeight: 200, maxHeight: 420, overflowY: 'auto', marginBottom: 16 }}>
        {liveChunks.length === 0 ? (
          <div style={{ color: C.textSecondary, fontSize: '0.9rem', textAlign: 'center', paddingTop: 48 }}>
            {joinedSession.status === 'paused' ? 'Your teacher has paused for a moment…' : 'Listening… your teacher\'s words will appear here…'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {liveChunks.map(c => (
              <div key={c.chunk_index} style={{ paddingBottom: 10, borderBottom: `1px solid ${C.border}` }}>
                {c.timestamp && (
                  <div style={{ fontSize: 11, color: C.textSecondary, marginBottom: 3 }}>
                    {typeof c.timestamp === 'string' ? c.timestamp.slice(11, 16) : c.timestamp}
                  </div>
                )}
                <FormattedText text={c.text} compact fontSize={15} headingSize={16} color={C.textPrimary} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
