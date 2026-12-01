import { Microphone as Mic } from '@phosphor-icons/react'
import LanguageSelect from '../../components/LanguageSelect'
import Spinner from '../../components/Spinner'
import { C, langName } from './shared'

export default function ListenIdle({
  translatorPreparing,
  translatorStatusText,
  activeSessions,
  joiningId,
  joinLang,
  languages,
  micError,
  targetLanguage,
  lessonLanguage,
  pastSessions,
  loadingPast,
  pastLiveSessions,
  loadingPastLive,
  onJoinSession,
  onSetJoinLang,
  onStartRecording,
  onSetTargetLanguage,
  onSetLessonLanguage,
  onOpenPastSession,
  onLoadPastLiveSession,
}) {
  if (translatorPreparing) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 'calc(100vh - 72px)', padding: 24 }}>
        <div style={{ textAlign: 'center', maxWidth: 420 }}>
          <div style={{ display: 'inline-flex', marginBottom: 18 }}>
            <Spinner size={54} color={C.primary} />
          </div>
          <div style={{ fontSize: 20, fontWeight: 500, color: C.textPrimary, marginBottom: 8 }}>
            Preparing live translation
          </div>
          <div style={{ fontSize: 14, lineHeight: 1.6, color: C.textSecondary }}>
            {translatorStatusText}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: 'var(--space-8) var(--space-4)' }}>
      {/* Active teacher sessions banner */}
      {activeSessions.length > 0 && (
        <div style={{ marginBottom: 28 }}>
          {activeSessions.map(session => (
            <div key={session.id} style={{ background: 'var(--accent-wash)', border: `1px solid ${C.primary}`, borderRadius: 'var(--radius-frame)', padding: 'var(--space-4) var(--space-4)', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 4 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 'var(--radius-full)', background: 'var(--hue-5-mark)', flexShrink: 0 }} />
                    <span style={{ fontWeight: 500, fontSize: '0.97rem', color: C.textPrimary }}>{session.title}</span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--hue-5-mark)', fontWeight: 500 }}>LIVE</span>
                  </div>
                  {session.teacher_display_name && (
                    <div style={{ fontSize: '0.83rem', color: C.textSecondary, marginBottom: 6 }}>With: {session.teacher_display_name}</div>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.8rem', color: C.textSecondary }}>I want to read in:</span>
                    <LanguageSelect languages={languages} value={joinLang} onChange={e => onSetJoinLang(e.target.value)}
                      style={{ border: `1px solid ${C.border}`, borderRadius: 'var(--radius-soft)', padding: 'var(--space-1) var(--space-2)', background: C.surface, color: C.textPrimary, fontSize: '0.85rem' }} />
                  </div>
                </div>
                <button
                  onClick={() => onJoinSession(session.id)}
                  disabled={joiningId === session.id}
                  style={{ minHeight: 40, padding: 'var(--space-2) var(--space-4)', border: 'none', borderRadius: 'var(--radius-frame)', background: C.primary, color: 'var(--text-inverse)', fontWeight: 500, cursor: 'pointer', fontSize: '0.9rem', flexShrink: 0, opacity: joiningId === session.id ? 0.7 : 1, display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}
                >
                  {joiningId === session.id ? <Spinner size={14} color="var(--text-inverse)" /> : null}
                  Join
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Hero */}
      <div style={{ textAlign: 'center', marginBottom: 40 }}>
        <div
          onClick={onStartRecording}
          style={{
            width: 120, height: 120, borderRadius: 'var(--radius-full)', background: C.primaryLight,
            border: `1px solid ${C.border}`, display: 'flex', alignItems: 'center',
            justifyContent: 'center', margin: '0 auto var(--space-5)', cursor: 'pointer',
            transition: 'all 0.2s',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = C.primaryLight; e.currentTarget.style.transform = 'scale(1.05)' }}
          onMouseLeave Class={e => { e.currentTarget.style.background = C.primaryLight; e.currentTarget.style.transform = 'scale(1)' }}
        >
          <Mic size={80} color={C.primary} />
        </div>
        <div style={{ fontSize: 20, fontWeight: 500, color: C.textPrimary, marginBottom: 8 }}>
          Tap the big button to hear your class in your language
        </div>
        <div style={{ fontSize: 14, color: C.textSecondary, marginBottom: 20 }}>
          Your teacher's words will show here in{' '}
          <strong>{langName(languages, targetLanguage)}</strong>
        </div>

        {micError && (
          <div style={{
            background: C.dangerLight, border: `1px solid ${C.danger}`, borderRadius: 'var(--radius-frame)',
            padding: 'var(--space-2) var(--space-4)', color: C.danger, fontSize: 13, marginBottom: 16, textAlign: 'left',
          }}>
            {micError}
          </div>
        )}

        {/* Language selectors */}
        <div style={{ display: 'inline-flex', flexDirection: 'column', gap: 'var(--space-3)', textAlign: 'left' }}>
          <div>
            <label style={{ fontSize: 12, color: C.textSecondary, display: 'block', marginBottom: 4 }}>
              My teacher is speaking in:
            </label>
            <LanguageSelect
              languages={languages}
              value={lessonLanguage}
              onChange={e => onSetLessonLanguage(e.target.value)}
              style={{
                padding: 'var(--space-2) var(--space-3)', borderRadius: 'var(--radius-soft)', border: `1px solid ${C.border}`,
                background: C.surface, color: C.textPrimary, fontSize: 14, cursor: 'pointer',
                minWidth: 200, width: '100%',
              }}
            />
          </div>
          <div>
            <label style={{ fontSize: 12, color: C.textSecondary, display: 'block', marginBottom: 4 }}>
              I want to read in:
            </label>
            <LanguageSelect
              languages={languages}
              value={targetLanguage}
              onChange={e => onSetTargetLanguage(e.target.value)}
              style={{
                padding: 'var(--space-2) var(--space-3)', borderRadius: 'var(--radius-soft)', border: `1px solid ${C.border}`,
                background: C.surface, color: C.textPrimary, fontSize: 14, cursor: 'pointer',
                minWidth: 200, width: '100%',
              }}
            />
          </div>
        </div>
      </div>

      {/* Past sessions */}
      {(loadingPast || pastSessions.length > 0) && (
        <div>
          <div style={{ fontSize: 15, fontWeight: 500, color: C.textPrimary, marginBottom: 12 }}>
            Classes You Attended Before
          </div>
          {loadingPast ? (
            <div style={{ color: C.textSecondary, fontSize: 13 }}>Loading for you…</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {pastSessions.map(s => (
                <div
                  key={s.id}
                  style={{
                    background: C.surface, border: `1px solid ${C.border}`,
                    borderRadius: 'var(--radius-frame)', padding: 'var(--space-4) var(--space-4)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-3)' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, color: C.textSecondary, marginBottom: 4 }}>
                        {s.created_at ? new Date(s.created_at).toLocaleString() : 'Earlier class'}
                        {s.notes_language ? ` · ${langName(languages, s.notes_language)}` : ''}
                      </div>
                      {s.notes_preview && (
                        <div style={{ fontSize: 13, color: C.textPrimary, lineHeight: 1.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {s.notes_preview.slice(0, 100)}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => onOpenPastSession(s.id)}
                      style={{
                        padding: 'var(--space-2) var(--space-4)', borderRadius: 'var(--radius-soft)', border: `1px solid ${C.primary}`,
                        background: C.primaryLight, color: C.primary, fontSize: 13,
                        fontWeight: 500, cursor: 'pointer', flexShrink: 0,
                      }}
                    >
                      See My Notes
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Live Class Togetheres From Before (teacher-led sessions) */}
      {(loadingPastLive || pastLiveSessions.length > 0) && (
        <div style={{ marginTop: 24 }}>
          <div style={{ fontSize: 15, fontWeight: 500, color: C.textPrimary, marginBottom: 12 }}>
            Live Class Togetheres From Before
          </div>
          {loadingPastLive ? (
            <div style={{ color: C.textSecondary, fontSize: 13 }}>Loading for you…</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {pastLiveSessions.map((s, i) => (
                <div key={i} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 'var(--radius-frame)', padding: 'var(--space-4) var(--space-4)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-3)' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 500, fontSize: 13, color: C.textPrimary, marginBottom: 2 }}>
                        {s.title || 'Live Class Together'}
                        {s.subject ? <span style={{ fontWeight: 400, color: C.textSecondary }}> · {s.subject}</span> : null}
                      </div>
                      <div style={{ fontSize: 12, color: C.textSecondary, marginBottom: 4 }}>
                        {s.joined_at ? new Date(s.joined_at).toLocaleString() : ''}
                        {s.target_language ? ` · ${langName(languages, s.target_language)}` : ''}
                        {s.notes_status === 'ready' ? ' · Notes are ready' : s.notes_status === 'pending' ? ' · Notes are being made…' : ''}
                      </div>
                      {s.notes_preview && (
                        <div style={{ fontSize: 13, color: C.textPrimary, lineHeight: 1.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {s.notes_preview.slice(0, 100)}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => onLoadPastLiveSession(s.session_id, s.target_language || 'en')}
                      style={{ padding: 'var(--space-2) var(--space-4)', borderRadius: 'var(--radius-soft)', border: `1px solid ${C.primary}`, background: C.primaryLight, color: C.primary, fontSize: 13, fontWeight: 500, cursor: 'pointer', flexShrink: 0 }}
                    >
                      See My Notes
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
