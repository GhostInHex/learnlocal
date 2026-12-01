import {
  ArrowRight,
  MagnifyingGlass as Search,
  Sparkle as Sparkles,
  ArrowsOutSimple as Maximize2,
} from '@phosphor-icons/react'
import Spinner from '../../components/Spinner'
import { C, renderMarkdown, SkeletonLines, TTSButton } from './shared'

export default function ExplainPanel({
  mainPanel,
  tutorHistory,
  isStreaming,
  suggestedQs,
  searchQuery,
  appState,
  targetLanguage,
  hasQuestions,
  historyScrollRef,
  searchInputRef,
  speak,
  playingPanel,
  onSetSearchQuery,
  onSubmitSearch,
  onAsk,
  onBackToSummary,
}) {
  const isSmall = mainPanel !== 'explain'
  const anyStreaming = tutorHistory.some(e => e.isStreaming)
  const latestSpoken = [...tutorHistory].reverse().find(e => e.type === 'summary' || e.type === 'answer')?.content || ''

  if (isSmall) return (
    <div className="tl-mini">
      <div className="tl-mini-head">
        <Sparkles size={13} color={C.primary} />
        <span className="tl-mini-title">Your Tutor</span>
        {anyStreaming && <Spinner size={12} color={C.primary} />}
        <TTSButton speak={speak} playingPanel={playingPanel} panelName="explain" text={latestSpoken} language={targetLanguage} small />
        <Maximize2 size={12} color={C.textSecondary} style={{ flexShrink: 0 }} />
      </div>

      {tutorHistory.length > 0 ? (
        <div style={{ flex: 1, overflowY: 'auto', padding: 4 }}>
          {tutorHistory.slice(-3).map((entry, i) => {
            if (entry.type === 'summary') return (
              <div key={i} style={{ padding: 8, lineHeight: 1.5, WebkitMaskImage: 'linear-gradient(to bottom,black 70%,transparent 100%)', maskImage: 'linear-gradient(to bottom,black 70%,transparent 100%)' }}>
                {renderMarkdown(entry.content, { fontSize: 12, headingSize: 14 })}
                {entry.isStreaming && <span className="tl-stream-caret">&nbsp;</span>}
              </div>
            )
            if (entry.type === 'question') return (
              <div key={i} style={{ background: C.surfaceAlt, border: `1px solid ${C.border}`, borderRadius: 'var(--radius-soft)', padding: 'var(--space-2) var(--space-3)', margin: 'var(--space-1) var(--space-2)', fontSize: 12, color: C.textPrimary, fontWeight: 500 }}>
                {entry.content}
              </div>
            )
            if (entry.type === 'answer') return (
              <div key={i} style={{ background: C.surfaceAlt, borderRadius: 'var(--radius-soft)', padding: 'var(--space-2) var(--space-3)', margin: 'var(--space-1) var(--space-2)', lineHeight: 1.5 }}>
                {renderMarkdown(entry.content, { fontSize: 12, headingSize: 14 })}
                {entry.isStreaming && <span className="tl-stream-caret">&nbsp;</span>}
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
        className="tl-searchbar-mini">
        <Search size={12} color={C.textSecondary} />
        <input value={searchQuery} onChange={e => onSetSearchQuery(e.target.value)}
          onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter' && searchQuery.trim()) { onSubmitSearch() } }}
          onClick={e => e.stopPropagation()}
          placeholder="Ask about this material..."
          style={{ flex: 1, border: 'none', outline: 'none', fontSize: 13, color: C.textPrimary, background: 'transparent' }} />
        <button onClick={e => { e.stopPropagation(); if (searchQuery.trim()) { onSubmitSearch() } }}
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex' }}>
          <ArrowRight size={14} color={C.primary} />
        </button>
      </div>
    </div>
  )

  return (
    <div className="tl-panel-main">
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 16, flexShrink: 0 }}>
        <Sparkles size={18} color={C.primary} />
        <span className="tl-title">Your Tutor</span>
        <TTSButton speak={speak} playingPanel={playingPanel} panelName="explain" text={latestSpoken} language={targetLanguage} />
        {hasQuestions && (
          <button onClick={onBackToSummary} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: C.primary, cursor: 'pointer', fontSize: 13 }}>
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
                {entry.isStreaming && entry.content && <span className="tl-stream-caret" style={{ borderRightColor: C.primary }}>&nbsp;</span>}
              </div>
            )
            if (entry.type === 'question') return (
              <div key={i} style={{ background: C.surfaceAlt, border: `1px solid ${C.border}`, borderRadius: 'var(--radius-frame)', padding: 'var(--space-3) var(--space-4)', fontSize: 14, color: C.textPrimary, fontWeight: 500, margin: 'var(--space-2) 0' }}>
                {entry.content}
              </div>
            )
            if (entry.type === 'answer') return (
              <div key={i} style={{ background: C.surfaceAlt, borderRadius: 'var(--radius-frame)', padding: 'var(--space-3) var(--space-4)', fontSize: 14, color: C.textPrimary, lineHeight: 1.7, margin: 'var(--space-2) 0' }}>
                {entry.isStreaming && !entry.content ? <SkeletonLines /> : renderMarkdown(entry.content)}
                {entry.isStreaming && entry.content && <span className="tl-stream-caret" style={{ borderRightColor: C.primary }}>&nbsp;</span>}
              </div>
            )
            return null
          })
        )}
      </div>

      {!isStreaming && suggestedQs.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: 12, flexShrink: 0 }}>
          {suggestedQs.map((q, i) => (
            <button key={i} onClick={() => onAsk(q, null)}
              style={{ border: `1px solid ${C.border}`, borderRadius: 'var(--radius-frame)', padding: 'var(--space-2) var(--space-4)', fontSize: 13, cursor: 'pointer', background: C.surface, color: C.textPrimary }}
              onMouseEnter={e => e.currentTarget.style.background = C.hover}
              onMouseLeave={e => e.currentTarget.style.background = C.surface}>
              {q}
            </button>
          ))}
        </div>
      )}

      <div className="tl-searchbar">
        <Search size={16} color={C.textSecondary} />
        <input ref={searchInputRef} value={searchQuery} onChange={e => onSetSearchQuery(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') onAsk(searchQuery, null) }}
          placeholder="What would you like to understand better?"
          style={{ flex: 1, border: 'none', outline: 'none', fontSize: 14, color: C.textPrimary, background: 'transparent' }} />
        <button onClick={() => onAsk(searchQuery, null)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}>
          <ArrowRight size={18} color={C.primary} />
        </button>
      </div>
    </div>
  )
}
