import { CircleCheck, Image as ImageIcon } from 'lucide-react'
import FormattedText from './FormattedText'
import LoadingDots from './LoadingDots'
import { cn } from '../lib/utils'

const cursorStyle = `
@keyframes blink {
  0%, 100% { opacity: 1; }
  50%       { opacity: 0; }
}
.chat-cursor {
  display: inline-block;
  width: 2px;
  height: 1em;
  background: var(--color-text-muted);
  margin-left: 2px;
  vertical-align: text-bottom;
  animation: blink 0.8s ease-in-out infinite;
}
`

export default function ChatMessage({ role, content, isStreaming, attachment }) {
  const isUser = role === 'user'

  return (
    <>
      <style>{cursorStyle}</style>
      <div className={cn('mb-3 flex px-1', isUser ? 'justify-end' : 'justify-start')}>
        <div
          className={cn('max-w-[80%] break-words px-3.5 py-2.5 text-base leading-relaxed')}
          style={{
            borderRadius: isUser
              ? 'var(--radius-md) var(--radius-md) var(--radius-sm) var(--radius-md)'
              : 'var(--radius-md) var(--radius-md) var(--radius-md) var(--radius-sm)',
            background: isUser ? 'var(--color-primary-dim)' : 'var(--color-surface-2)',
            color: isUser ? '#ffffff' : 'var(--color-text)',
            whiteSpace: isUser ? 'pre-wrap' : 'normal',
          }}
        >
          {attachment?.type === 'image' && (
            <div
              className={cn('mb-2 inline-flex items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-[0.82rem] font-bold')}
              style={{
                border: isUser ? '1px solid rgba(255,255,255,0.34)' : '1px solid var(--border)',
                background: isUser ? 'rgba(255,255,255,0.14)' : 'var(--surface)',
                color: isUser ? '#fff' : 'var(--text-muted)',
              }}
            >
              <ImageIcon className="h-[17px] w-[17px]" />
              <span>{attachment.label || 'Picture included'}</span>
              {isUser && <CircleCheck className="h-4 w-4" />}
            </div>
          )}
          {isStreaming && !content
            ? <LoadingDots />
            : <>
                {isUser ? content : <FormattedText text={content} fontSize={16} headingSize={18} color="var(--color-text)" />}
                {isStreaming && <span className="chat-cursor" />}
              </>
          }
        </div>
      </div>
    </>
  )
}
