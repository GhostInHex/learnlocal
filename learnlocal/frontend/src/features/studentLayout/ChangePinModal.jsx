import { useState } from 'react'
import { Key, X } from '@phosphor-icons/react'
import { changeStudentPin } from '../../api/client'

export default function ChangePinModal({ studentId, onClose }) {
  const [form, setForm] = useState({ current_pin: '', new_pin: '', confirm_pin: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)

  function onlyDigits(val) {
    return val.replace(/\D/g, '').slice(0, 4)
  }

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!form.current_pin || !form.new_pin || !form.confirm_pin) {
      setError('A few boxes are still empty - fill them all in to continue.')
      return
    }
    if (!/^\d{4}$/.test(form.new_pin)) {
      setError('Your new PIN needs 4 numbers - no more, no fewer.')
      return
    }
    if (form.new_pin !== form.confirm_pin) {
      setError('Those two new PINs look different - check them and try again.')
      return
    }
    setSaving(true)
    try {
      await changeStudentPin({ student_id: studentId, current_pin: form.current_pin, new_pin: form.new_pin, confirm_pin: form.confirm_pin })
      setDone(true)
      setTimeout(onClose, 1200)
    } catch (err) {
      setError(err.message || 'Your PIN stayed the same - that update did not go through.')
      setSaving(false)
    }
  }

  return (
    <div className="sl-modal-backdrop" style={{ zIndex: 2000 }}>
      <form onSubmit={submit} className="sl-modal-card" style={{ maxWidth: 340 }}>
        <div className="sl-modal-head">
          <span className="sl-modal-icon">
            <Key size={18} weight="duotone" />
          </span>
          <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 500 }}>Set a new PIN</h2>
          <button type="button" onClick={onClose} className="sl-modal-close">
            <X size={18} />
          </button>
        </div>

        {done ? (
          <div style={{ textAlign: 'center', padding: 'var(--space-3) 0', color: 'var(--success)', fontWeight: 500 }}>All set - your new PIN is ready to use!</div>
        ) : (
          <>
            {[
              ['current_pin', 'The PIN you use now'],
              ['new_pin', 'Your new PIN'],
              ['confirm_pin', 'Type the new PIN again'],
            ].map(([key, label]) => (
              <label key={key} style={{ display: 'grid', gap: 'var(--space-2)', fontSize: '0.83rem', color: 'var(--text-2)', fontWeight: 500 }}>
                {label}
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  autoComplete="off"
                  value={form[key]}
                  onChange={(e) => setForm(f => ({ ...f, [key]: onlyDigits(e.target.value) }))}
                  className="sl-pin-input"
                  placeholder="••••"
                />
              </label>
            ))}
            {error && <div style={{ color: 'var(--danger)', fontSize: '0.84rem' }}>{error}</div>}
            <button type="submit" disabled={saving} style={{ minHeight: 44, borderRadius: 'var(--radius-frame)', border: 'none', background: 'var(--accent)', color: 'var(--accent-contrast)', fontWeight: 500, cursor: saving ? 'default' : 'pointer', opacity: saving ? 0.72 : 1, fontSize: '0.95rem' }}>
              {saving ? 'Saving…' : 'Save new PIN'}
            </button>
          </>
        )}
      </form>
    </div>
  )
}
