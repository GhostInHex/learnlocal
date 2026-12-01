import {
  CaretRight,
  ChatCircleText,
  ClockCounterClockwise,
  Plus,
} from '@phosphor-icons/react'
import Spinner from '../../components/Spinner'
import { previewText, sessionDateLabel } from './helpers'

export default function SavedChats({
  savedChats,
  savedChatsLoading,
  openingChatId,
  student,
  onStartFreshChat,
  onOpenSavedChat,
}) {
  return (
    <aside className="surface-card tutor-panel" style={{ padding: 14 }}>
      <div className="ss-saved-head">
        <ClockCounterClockwise size={20} weight="duotone" color="var(--accent)" />
        <div style={{ fontWeight: 500, flex: 1 }}>Your Past Chats</div>
        {savedChatsLoading && <Spinner size={18} color="var(--accent)" />}
      </div>
      <button
        type="button"
        className="pill-button primary"
        onClick={onStartFreshChat}
        style={{ width: '100%', justifyContent: 'center', marginBottom: 12 }}
      >
        <Plus size={18} weight="bold" />
        <span>Start a New Chat</span>
      </button>
      <div className="ss-saved-list">
        {!savedChatsLoading && savedChats.length === 0 && (
          <div style={{ color: 'var(--text-2)', fontSize: '0.9rem', lineHeight: 1.5, padding: 8 }}>
            Chats you have had will live here, ready to pick up again.
          </div>
        )}
        {savedChats.map(chat => (
          <button key={chat.id} type="button" className="saved-chat" onClick={() => onOpenSavedChat(chat)} disabled={!!openingChatId}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <ChatCircleText size={18} weight="duotone" color="var(--accent)" />
              <span style={{ fontWeight: 500, fontSize: '0.86rem', flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {sessionDateLabel(chat.last_message_at || chat.started_at)}
              </span>
              {openingChatId === chat.id ? (
                <Spinner size={16} color="var(--accent)" />
              ) : (
                <CaretRight size={16} weight="bold" color="var(--text-2)" />
              )}
            </div>
            <div style={{ color: 'var(--text-2)', fontSize: '0.82rem', lineHeight: 1.45, marginTop: 6 }}>
              {previewText(chat.preview)}
            </div>
          </button>
        ))}
      </div>
    </aside>
  )
}
