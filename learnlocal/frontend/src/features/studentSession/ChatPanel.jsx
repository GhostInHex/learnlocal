import { useRef } from 'react'
import {
  Camera,
  ChatCircleText,
  CheckCircle,
  PaperPlaneTilt,
  Sparkle,
  Translate,
  WarningCircle,
  X,
} from '@phosphor-icons/react'
import ChatMessage from '../../components/ChatMessage'
import MasteryBadge from '../../components/MasteryBadge'
import Spinner from '../../components/Spinner'
import TtsButton from '../../components/TtsButton'

export default function ChatPanel({
  currentTopic,
  topMastery,
  isOnline,
  personaLoading,
  conversationLanguage,
  languageOptions,
  isThinking,
  activeToolNotice,
  visibleUiMessage,
  tutorPreparing,
  messages,
  imageAttachment,
  isUploadingImage,
  imageB64,
  inputText,
  tutorCanSend,
  student,
  messagesEndRef,
  fileInputRef,
  onShowPersonaPicker,
  onConversationLanguageChange,
  onClearImage,
  onInputTextChange,
  onSend,
  onKeyDown,
  onImageSelect,
}) {
  return (
    <section className="surface-card tutor-panel">
      <div className="tutor-toolbar">
        <span className="icon-only" aria-hidden style={{ width: 42, height: 42, borderRadius: 'var(--radius-frame)' }}>
          <Sparkle size={21} weight="duotone" />
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 500, fontSize: '1.08rem' }}>Your Tutor</div>
          <div style={{ color: 'var(--text-2)', fontSize: '0.82rem' }}>
            LearnLocal Tutor · {languageOptions.find(lang => lang.code === conversationLanguage)?.name || conversationLanguage.toUpperCase()}
          </div>
        </div>
        {currentTopic && <MasteryBadge level={topMastery?.level} />}
        {isOnline && (
          <button
            type="button"
            className="tutor-icon-button"
            onClick={onShowPersonaPicker}
            disabled={personaLoading}
            title="Chat with a learning companion"
            style={{ gap: 'var(--space-2)', paddingInline: 12, minWidth: 'auto', borderColor: 'var(--accent)', color: 'var(--accent)' }}
          >
            {personaLoading
              ? <span style={{ fontSize: '0.78rem' }}>Joining…</span>
              : <><ChatCircleText size={18} weight="duotone" /><span style={{ fontSize: '0.78rem', fontWeight: 500 }}>Chat</span></>
            }
          </button>
        )}
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)', color: 'var(--text-2)', fontSize: '0.86rem' }}>
          <Translate size={18} weight="duotone" />
          <select
            className="tutor-select"
            value={conversationLanguage}
            onChange={onConversationLanguageChange}
            disabled={isThinking}
          >
            {languageOptions.map(lang => (
              <option key={lang.code} value={lang.code}>{lang.flag} {lang.name}</option>
            ))}
          </select>
        </label>
      </div>

      {activeToolNotice && (
        <div className="ss-tool-notice">
          {activeToolNotice}
        </div>
      )}

      {visibleUiMessage && (
        <div className="ss-ui-banner">
          <WarningCircle size={18} weight="duotone" />
          <span>{visibleUiMessage}</span>
        </div>
      )}

      <div className="ss-messages">
        {tutorPreparing && (
          <div className="ss-preparing">
            <Spinner size={16} color="var(--accent)" />
            <span>Getting your tutor ready...</span>
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start', gap: 4 }}>
            <ChatMessage role={msg.role} content={msg.content} attachment={msg.attachment} isStreaming={msg.isStreaming} />
            {msg.role === 'assistant' && !msg.isStreaming && msg.content?.trim() && (
              <div style={{ paddingLeft: 6, marginTop: -8, marginBottom: 8 }}>
                <TtsButton text={msg.content} language={conversationLanguage} panelId={`tutor-msg-${i}`} small />
              </div>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {(imageAttachment || isUploadingImage) && (
        <div className="ss-attach-bar">
          {imageAttachment?.preview && (
            <img
              src={imageAttachment.preview}
              alt=""
              className="ss-attach-thumb"
            />
          )}
          <span style={{ color: 'var(--text-1)', display: 'grid', gap: 'var(--space-0-5)', minWidth: 0, flex: 1, fontSize: '0.88rem' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)', fontWeight: 500 }}>
              {isUploadingImage ? <Spinner size={16} color="var(--accent)" /> : <CheckCircle size={18} weight="fill" color="var(--accent)" />}
              {isUploadingImage ? 'Adding your photo...' : 'Photo ready'}
            </span>
            {imageAttachment?.name && (
              <span style={{ color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {imageAttachment.name}
              </span>
            )}
          </span>
          <button
            type="button"
            className="tutor-icon-button"
            onClick={onClearImage}
            aria-label="Remove photo"
            disabled={isUploadingImage}
          >
            <X size={18} weight="bold" />
          </button>
        </div>
      )}

      <div className="ss-composer">
        <input
          type="file"
          accept="image/*"
          capture="environment"
          ref={fileInputRef}
          onChange={onImageSelect}
          style={{ display: 'none' }}
        />
        <button type="button" onClick={() => fileInputRef.current?.click()} className="tutor-icon-button" title="Add a photo">
          <Camera size={22} weight="duotone" />
        </button>
        <textarea
          value={inputText}
          onChange={onInputTextChange}
          onKeyDown={onKeyDown}
          rows={1}
          placeholder={tutorPreparing ? 'Getting your tutor ready...' : 'Ask me anything...'}
          className="tutor-input"
        />
        <button type="button" onClick={onSend} disabled={!tutorCanSend || isThinking || isUploadingImage || (!inputText.trim() && !imageB64)} className="tutor-send" aria-label="Send message">
          {isThinking ? <Spinner size={22} color="var(--text-inverse)" /> : <PaperPlaneTilt size={22} weight="bold" />}
        </button>
      </div>
    </section>
  )
}
