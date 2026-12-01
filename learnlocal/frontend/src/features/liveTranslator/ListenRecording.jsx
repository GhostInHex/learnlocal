import { Microphone as Mic, StopCircle, Translate as Languages } from '@phosphor-icons/react'
import FormattedText from '../../components/FormattedText'
import Spinner from '../../components/Spinner'
import { C, langName, TypingDots } from './shared'

export default function ListenRecording({
  phase,
  isCompact,
  recordingTab,
  chunks,
  isProcessingChunk,
  isFinalizing,
  translationProgress,
  translationStatusText,
  targetLanguage,
  lessonLanguage,
  languages,
  leftPanelRef,
  rightPanelRef,
  onSetRecordingTab,
  onStop,
}) {
  if (phase === 'ending') {
    return (
      <div className="lt-shell" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ display: 'inline-flex', marginBottom: 16 }}>
            <Spinner size={40} color={C.primary} />
          </div>
          <div style={{ fontSize: 16, color: C.textSecondary }}>Making your study notes just for you…</div>
        </div>
      </div>
    )
  }

  return (
    <div className={isCompact ? 'lt-shell-auto' : 'lt-shell'}>
      {isCompact && (
        <div className="lt-tabs">
          <button type="button" onClick={() => onSetRecordingTab('translation')} className="lt-tab-btn" style={{ border: `1px solid ${recordingTab === 'translation' ? C.primary : C.border}`, background: recordingTab === 'translation' ? C.primary : C.surface, color: recordingTab === 'translation' ? 'var(--text-inverse)' : C.textPrimary }}>
            Translation
          </button>
          <button type="button" onClick={() => onSetRecordingTab('original')} className="lt-tab-btn" style={{ border: `1px solid ${recordingTab === 'original' ? C.primary : C.border}`, background: recordingTab === 'original' ? C.primary : C.surface, color: recordingTab === 'original' ? 'var(--text-inverse)' : C.textPrimary }}>
            Original
          </button>
        </div>
      )}

      {/* Two-panel split */}
      <div className={isCompact ? 'lt-split-auto' : 'lt-split'}>
        {/* LEFT — translated */}
        {(!isCompact || recordingTab === 'translation') && <div className="lt-panel lt-panel-main">
          <div className="lt-panel-head">
            <Languages size={16} color={C.primary} />
            <span style={{ fontSize: 13, fontWeight: 500, color: C.textPrimary }}>In My Language</span>
            <span style={{ fontSize: 12, color: C.textSecondary }}>— {langName(languages, targetLanguage)}</span>
          </div>
          <div ref={leftPanelRef} className="lt-panel-scroll">
            {chunks.filter(c => c).map((chunk, i) => (
              <div
                key={i}
                data-chunk={i}
                style={{ marginBottom: 14, paddingBottom: 14, borderBottom: `1px solid ${C.border}` }}
              >
                <div style={{ fontSize: 11, color: C.textSecondary, marginBottom: 4 }}>
                  {chunk.timestamp}
                </div>
                <div style={{ fontSize: 15, lineHeight: 1.7, color: C.textPrimary }}>
                  {chunk.translated ? (
                    <FormattedText text={chunk.translated} compact fontSize={15} headingSize={16} color={C.textPrimary} />
                  ) : (
                    <span style={{ color: C.textSecondary }}>
                      Turning this into your language...
                    </span>
                  )}
                </div>
              </div>
            ))}
            {isProcessingChunk && !isFinalizing && <TypingDots />}
          </div>
        </div>}

        {/* RIGHT — original */}
        {(!isCompact || recordingTab === 'original') && <div className="lt-panel lt-panel-alt">
          <div className="lt-panel-head">
            <Mic size={16} color={C.textSecondary} />
            <span style={{ fontSize: 13, fontWeight: 500, color: C.textPrimary }}>Teacher's Words</span>
            <span style={{ fontSize: 12, color: C.textSecondary }}>— {langName(languages, lessonLanguage)}</span>
          </div>
          <div ref={rightPanelRef} className="lt-panel-scroll">
            {chunks.filter(c => c).map((chunk, i) => (
              <div
                key={i}
                data-chunk={i}
                style={{ marginBottom: 14, paddingBottom: 14, borderBottom: `1px solid ${C.border}` }}
              >
                <div style={{ fontSize: 11, color: C.textSecondary, marginBottom: 4 }}>
                  {chunk.timestamp}
                </div>
                <div style={{ fontSize: 14, lineHeight: 1.7, color: C.textSecondary }}>
                  {chunk.original}
                </div>
              </div>
            ))}
          </div>
        </div>}
      </div>

      {isFinalizing && (
        <div style={{
          background: C.surface, border: `1px solid ${C.border}`,
          borderRadius: 'var(--radius-soft)', margin: 'var(--space-2) var(--space-2) 0',
          padding: 'var(--space-2) var(--space-4) var(--space-3)', flexShrink: 0, minHeight: 62,
          display: 'flex', flexDirection: 'column', justifyContent: 'center',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-3)', marginBottom: 7, minWidth: 0 }}>
            <span style={{ fontSize: 13, fontWeight: 500, color: C.textPrimary, minWidth: 0, lineHeight: 1.35 }}>
              {translationStatusText || 'Turning your class into your language'}
            </span>
            <span style={{ fontSize: 13, color: C.textSecondary, fontWeight: 500, flexShrink: 0 }}>
              {translationProgress}%
            </span>
          </div>
          <div style={{
            height: 8, borderRadius: 'var(--radius-full)', background: C.primaryLight,
            overflow: 'hidden', border: `1px solid ${C.border}`,
          }}>
            <div style={{
              height: '100%', width: `${Math.max(0, Math.min(100, translationProgress))}%`,
              background: C.primary, transition: 'width .25s ease',
            }} />
          </div>
        </div>
      )}

      {/* Bottom bar */}
      <div
        className="lt-bottombar"
        style={{
          minHeight: 60,
          padding: isCompact ? 'var(--space-2)' : 'var(--space-2) var(--space-4)',
          gap: isCompact ? 'var(--space-2)' : 'var(--space-4)',
        }}
      >
        {/* Recording indicator */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          {isFinalizing ? (
            <Spinner size={14} color={C.primary} />
          ) : (
            <div style={{
              width: 10, height: 10, borderRadius: 'var(--radius-full)', background: C.primary,
              animation: 'lt-pulse 1.2s ease-in-out infinite',
            }} />
          )}
          <span style={{ fontSize: 13, color: C.textPrimary, fontWeight: 500 }}>
            {isFinalizing ? 'Working on it' : 'Listening and translating'}
          </span>
        </div>

        {/* Chunk counter */}
        <div style={{ flex: '1 1 240px', minWidth: 180, textAlign: 'center', fontSize: 13, color: C.textSecondary }}>
          {isFinalizing
            ? `${translationProgress}% ready for you`
            : `${chunks.filter(c => c?.translated).length} of ${chunks.filter(c => c?.original).length} parts ready in your language`}
        </div>

        {/* Finish button */}
        {isFinalizing ? null : (
          <button
            onClick={onStop}
            style={{
              height: 44, padding: '0 var(--space-4)', borderRadius: 'var(--radius-frame)', border: 'none',
              background: C.primary, color: 'var(--text-inverse)', fontSize: 14, fontWeight: 500,
              cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 'var(--space-2)',
              justifyContent: 'center', width: isCompact ? '100%' : 'auto',
            }}
          >
            <StopCircle size={18} />
            Finish and Make My Notes
          </button>
        )}
      </div>
    </div>
  )
}
