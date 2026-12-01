import {
  ArrowRight,
  CaretLeft as ChevronLeft,
  CaretRight as ChevronRight,
  DownloadSimple as Download,
  Translate as Languages,
  ArrowsOutSimple as Maximize2,
  Lightning as Zap,
} from '@phosphor-icons/react'
import FormattedText from '../../components/FormattedText'
import Spinner from '../../components/Spinner'
import { C, langName, SkeletonLines, TTSButton } from './shared'

export default function TranslatePanel({
  mainPanel,
  pageCount,
  currentPage,
  appState,
  translatedText,
  targetLanguage,
  languages,
  detectedSourceLanguage,
  tooltipPos,
  highlightedText,
  isDownloadingPdf,
  speak,
  playingPanel,
  onSetCurrentPage,
  onTranslateMouseUp,
  onExplainHighlight,
  onDownload,
}) {
  const isSmall = mainPanel !== 'translate'

  if (isSmall) return (
    <div className="tl-mini">
      <div className="tl-mini-head">
        <Languages size={13} color={C.primary} />
        <span className="tl-mini-title">In Your Language</span>
        {pageCount > 1 && <span style={{ fontSize: 10, background: C.primaryLight, color: C.primary, borderRadius: 'var(--radius-frame)', padding: 'var(--space-1) var(--space-1)' }}>{currentPage}/{pageCount}</span>}
        {appState === 'translating' && <Spinner size={12} color={C.primary} />}
        <TTSButton speak={speak} playingPanel={playingPanel} panelName="translate" text={translatedText} language={targetLanguage} small />
        {translatedText && <button onClick={e => { e.stopPropagation(); onDownload() }} disabled={isDownloadingPdf} title={isDownloadingPdf ? 'Getting your PDF ready' : 'Save as PDF'} style={{ background: 'transparent', border: 'none', cursor: isDownloadingPdf ? 'default' : 'pointer', color: isDownloadingPdf ? C.primary : C.textSecondary, padding: 4, display: 'flex', alignItems: 'center', flexShrink: 0, opacity: isDownloadingPdf ? 0.8 : 1 }}>{isDownloadingPdf ? <Spinner size={14} color={C.primary} /> : <Download size={14} />}</button>}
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
    <div className="tl-panel-main">
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 12, flexShrink: 0 }}>
        <Languages size={18} color={C.primary} />
        <span style={{ fontSize: 14, color: C.textSecondary }}>{detectedSourceLanguage ? langName(languages, detectedSourceLanguage) : 'Starting language'}</span>
        <ArrowRight size={14} color={C.textSecondary} />
        <span style={{ fontSize: 14, fontWeight: 500, color: C.textPrimary }}>{langName(languages, targetLanguage)}</span>
        {appState === 'translating' && <Spinner size={15} color={C.primary} />}
        <TTSButton speak={speak} playingPanel={playingPanel} panelName="translate" text={translatedText} language={targetLanguage} />
        {translatedText && (
          <button onClick={onDownload} disabled={isDownloadingPdf} title={isDownloadingPdf ? 'Getting your PDF ready' : 'Save as PDF'}
            style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)', background: 'transparent', border: `1px solid ${C.border}`, borderRadius: 'var(--radius-soft)', padding: 'var(--space-1) var(--space-2)', fontSize: 13, color: isDownloadingPdf ? C.primary : C.textSecondary, cursor: isDownloadingPdf ? 'default' : 'pointer', opacity: isDownloadingPdf ? 0.8 : 1 }}>
            {isDownloadingPdf ? <Spinner size={14} color={C.primary} /> : <Download size={14} />} {isDownloadingPdf ? 'Working…' : 'Save PDF'}
          </button>
        )}
      </div>

      {pageCount > 1 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 12, flexShrink: 0 }}>
          <button onClick={() => onSetCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}
            style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 'var(--radius-soft)', padding: 'var(--space-1) var(--space-2)', cursor: 'pointer' }}><ChevronLeft size={14} /></button>
          <span style={{ fontSize: 13, color: C.textSecondary }}>Page {currentPage} of {pageCount}</span>
          <button onClick={() => onSetCurrentPage(p => Math.min(pageCount, p + 1))} disabled={currentPage === pageCount}
            style={{ background: 'none', border: `1px solid ${C.border}`, borderRadius: 'var(--radius-soft)', padding: 'var(--space-1) var(--space-2)', cursor: 'pointer' }}><ChevronRight size={14} /></button>
        </div>
      )}

      <div style={{ height: 1, background: C.border, marginBottom: 16, flexShrink: 0 }} />

      <div onMouseUp={onTranslateMouseUp} style={{ flex: 1, overflowY: 'auto', userSelect: 'text', lineHeight: 1.7 }}>
        {appState === 'translating' && !translatedText ? (
          <SkeletonLines />
        ) : translatedText ? (
          <div style={{ fontSize: 15, color: C.textPrimary }}>
            <FormattedText text={translatedText} fontSize={15} headingSize={18} color={C.textPrimary} />
            {appState === 'translating' && <span className="tl-stream-caret" style={{ marginLeft: 2 }}>&nbsp;</span>}
          </div>
        ) : (
          <div style={{ color: C.textSecondary, fontSize: 14, textAlign: 'center', marginTop: 40 }}>
            {appState === 'idle' ? 'Add a document first, and its translation will show here.' : 'Your translation is on its way...'}
          </div>
        )}
      </div>

      {tooltipPos && highlightedText && (
        <div onClick={() => onExplainHighlight(highlightedText)}
          style={{ position: 'fixed', top: tooltipPos.top, left: tooltipPos.left, background: C.primary, color: 'var(--text-inverse)', padding: 'var(--space-2) var(--space-3)', borderRadius: 'var(--radius-soft)', fontSize: 13, cursor: 'pointer', zIndex: 9999, display: 'flex', alignItems: 'center', gap: 'var(--space-2)', boxShadow: '0 2px 8px var(--elev-overlay)' }}>
          <Zap size={13} /> Explain This to Me
        </div>
      )}
    </div>
  )
}
