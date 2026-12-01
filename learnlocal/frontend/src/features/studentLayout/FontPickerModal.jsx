import { TextAa, X } from '@phosphor-icons/react'

export default function FontPickerModal({ draft, onDraftChange, onKeep, onUse, onClose }) {
  return (
    <div
      className="sl-modal-backdrop"
      style={{ zIndex: 2200 }}
      onClick={onClose}
    >
      <div
        className="sl-modal-card"
        style={{ maxWidth: 420, padding: 22 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sl-modal-head">
          <span className="sl-modal-icon">
            <TextAa size={18} weight="duotone" />
          </span>
          <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 500 }}>Pick your reading font</h2>
          <button type="button" onClick={onClose} className="sl-modal-close">
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', padding: 'var(--space-2) var(--space-3)', border: '1px solid var(--border)', borderRadius: 'var(--radius-frame)', background: 'var(--surface-card)', cursor: 'pointer' }}>
            <input
              type="radio"
              name="font-choice"
              value="default"
              checked={draft === 'default'}
              onChange={() => onDraftChange('default')}
            />
            <span>Standard lettering</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', padding: 'var(--space-2) var(--space-3)', border: '1px solid var(--border)', borderRadius: 'var(--radius-frame)', background: 'var(--surface-card)', cursor: 'pointer' }}>
            <input
              type="radio"
              name="font-choice"
              value="geist"
              checked={draft === 'geist'}
              onChange={() => onDraftChange('geist')}
            />
            <span>Geist, clean modern lettering</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', padding: 'var(--space-2) var(--space-3)', border: '1px solid var(--border)', borderRadius: 'var(--radius-frame)', background: 'var(--surface-card)', cursor: 'pointer' }}>
            <input
              type="radio"
              name="font-choice"
              value="opendyslexia"
              checked={draft === 'opendyslexia'}
              onChange={() => onDraftChange('opendyslexia')}
            />
            <span>OpenDyslexia, easier to read</span>
          </label>
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button type="button" onClick={onKeep} style={{ minHeight: 44, borderRadius: 'var(--radius-frame)', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-1)', fontWeight: 500, cursor: 'pointer', flex: 1 }}>
            Keep current
          </button>
          <button type="button" onClick={onUse} style={{ minHeight: 44, borderRadius: 'var(--radius-frame)', border: 'none', background: 'var(--accent)', color: 'var(--accent-contrast)', fontWeight: 500, cursor: 'pointer', flex: 1 }}>
            Use this font
          </button>
        </div>
      </div>
    </div>
  )
}
