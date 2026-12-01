import { useState, useRef, useCallback, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { uploadMaterial, listMaterials } from '../api/client'
import { FileText } from '@phosphor-icons/react'
import SubjectComboInput from '../components/SubjectComboInput'
import Spinner from '../components/Spinner'

const ALLOWED = ['.pdf', '.txt', '.png', '.jpg', '.jpeg', '.webp']
const ACCEPT = '.pdf,.txt,.png,.jpg,.jpeg,.webp,application/pdf,text/plain,image/png,image/jpeg,image/webp'

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1048576).toFixed(1)} MB`
}

function relativeTime(iso) {
  if (!iso) return '—'
  const diff = Date.now() - new Date(iso).getTime()
  if (diff < 60000) return 'Just now'
  if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago'
  if (diff < 86400000) return Math.floor(diff / 3600000) + 'h ago'
  return Math.floor(diff / 86400000) + 'd ago'
}

export default function MaterialUpload({ embedded = false }) {
  const qc = useQueryClient()
  const fileInputRef = useRef(null)

  const [dragOver, setDragOver] = useState(false)
  const [selectedFile, setSelectedFile] = useState(null)
  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState('')
  const [error, setError] = useState('')
  const [uploadProgress, setUploadProgress] = useState(null)
  const [materialSearch, setMaterialSearch] = useState('')

  const { data: materials, isLoading } = useQuery({
    queryKey: ['materials'],
    queryFn: listMaterials,
    refetchInterval: 15000,
  })

  const mutation = useMutation({
    mutationFn: uploadMaterial,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['materials'] })
      setSelectedFile(null)
      setTitle('')
      setSubject('')
      setError('')
      setUploadProgress(null)
    },
    onError: (err) => {
      setError(err.message)
      setUploadProgress(null)
    },
  })

  const filteredMaterials = useMemo(() => {
    const q = materialSearch.trim().toLowerCase()
    const rows = materials || []
    if (!q) return rows
    return rows.filter((material) => [
      material.title,
      material.subject,
      material.uploaded_by_username,
      material.uploaded_by_display_name,
      material.uploaded_by,
    ].some((value) => String(value || '').toLowerCase().includes(q)))
  }, [materials, materialSearch])

  function validateFile(file) {
    if (!file) return 'Choose a file first.'
    const ext = '.' + file.name.split('.').pop().toLowerCase()
    if (!ALLOWED.includes(ext)) return `That file type is not supported. You can use: ${ALLOWED.join(', ')}`
    if (file.size > 50 * 1024 * 1024) return 'That file is too big. The limit is 50 MB.'
    return null
  }

  function handleFile(file) {
    const err = validateFile(file)
    if (err) { setError(err); return }
    setError('')
    setSelectedFile(file)
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' '))
  }

  const onDrop = useCallback((e) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }, [title])

  function handleSubmit(e) {
    e.preventDefault()
    if (!selectedFile) { setError('Please choose a file to add.'); return }
    if (!title.trim()) { setError('Give this material a title.'); return }
    if (!subject.trim()) { setError('Please add a subject. Pick one from the list, or press Add to confirm a new subject.'); return }
    setError('')
    setUploadProgress('Sending your file…')
    mutation.mutate({ file: selectedFile, title: title.trim(), subject: subject.trim() || undefined })
  }

  const content = (
    <>
      {!embedded && (
        <header className="t5-mu-bar">
          <span className="t5-mu-bar-title">Add Teaching Materials</span>
        </header>
      )}

      <main className={embedded ? 't5-mu-page-embedded' : 't5-mu-page'}>
        {embedded && (
          <section className="t5-mu-embedded-head">
            <FileText size={24} weight="duotone" color="var(--color-text)" />
            <h1 className="t5-mu-embedded-h1">Add Teaching Materials</h1>
          </section>
        )}

        {/* Upload form */}
        <section className="t5-mu-card">
          <h2 className="t5-mu-head">Add a File for Your Class</h2>
          <form onSubmit={handleSubmit} className="t5-mu-form">

            {/* Drop zone — uses <label> so tap-to-browse works natively on iOS/Android */}
            <label
              htmlFor="material-file-input"
              onDragOver={e => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              className={`t5-mu-drop${dragOver ? ' t5-mu-drop-on' : ''}`}
            >
              {selectedFile ? (
                <div>
                  <div className="t5-mu-file-name">{selectedFile.name}</div>
                  <div className="t5-mu-file-size">{formatSize(selectedFile.size)}</div>
                </div>
              ) : (
                <div>
                  <div className="t5-mu-drop-icon"><FileText size={30} /></div>
                  <div className="t5-mu-drop-hint">Tap to choose a file, or drop it here</div>
                  <div className="t5-mu-drop-sub">PDF, TXT, PNG, JPG or WEBP, up to 50 MB</div>
                </div>
              )}
              <input
                id="material-file-input"
                ref={fileInputRef}
                type="file"
                accept={ACCEPT}
                className="t5-mu-hidden"
                onChange={e => { if (e.target.files[0]) handleFile(e.target.files[0]); e.target.value = '' }}
              />
            </label>

            <div>
              <label className="t5-mu-label">Title *</label>
              <input className="t5-mu-input" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Year 3 Fractions Practice Sheet" required />
            </div>

            <div>
              <label className="t5-mu-label">Subject *</label>
              <SubjectComboInput value={subject} onChange={setSubject} required error={error.startsWith('Subject') ? error : ''} />
            </div>

            {error && <p className="t5-mu-err">{error}</p>}
            {uploadProgress && <p className="t5-mu-progress">{uploadProgress}</p>}
            {mutation.isSuccess && <p className="t5-mu-done">Added and ready for the tutor to use.</p>}

            <button
              type="submit"
              disabled={mutation.isPending}
              className={`t5-mu-submit ${mutation.isPending ? 't5-mu-submit-busy' : 't5-mu-submit-idle'}`}
            >
              {mutation.isPending ? 'Adding…' : 'Add This Material'}
            </button>
          </form>
        </section>

        {/* Materials list */}
        <section className="t5-mu-card">
          <div className="t5-mu-list-head">
            <h2 className="t5-mu-head t5-mu-head-flat">Materials in Your Library</h2>
            <input
              value={materialSearch}
              onChange={(e) => setMaterialSearch(e.target.value)}
              placeholder="Search by title or teacher name..."
              className="t5-mu-input t5-mu-search"
            />
          </div>
          {isLoading ? (
            <div className="t5-mu-loading"><Spinner /></div>
          ) : !materials?.length ? (
            <p className="t5-mu-empty">Nothing has been added yet.</p>
          ) : (
            <div className="t5-mu-table-wrap">
              <table className="t5-mu-table">
                <thead>
                  <tr>
                    {['Title', 'Subject', 'Added by', 'Ready to use', 'Added'].map(h => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredMaterials.length === 0 ? (
                    <tr><td colSpan={5} className="t5-mu-nomatch">Nothing matches that search.</td></tr>
                  ) : filteredMaterials.map((m) => (
                    <tr key={m.id}>
                      <td className="t5-mu-bold">{m.title}</td>
                      <td className="t5-mu-dim">{m.subject || '—'}</td>
                      <td className="t5-mu-dim t5-mu-nowrap">{m.uploaded_by_username || m.uploaded_by_display_name || '-'}</td>
                      <td>
                        <span className={`t5-mu-ready ${m.faiss_indexed ? 't5-mu-ready-yes' : 't5-mu-ready-no'}`}>
                          {m.faiss_indexed ? 'Ready' : 'Pending'}
                        </span>
                      </td>
                      <td className="t5-mu-dim">{relativeTime(m.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

      </main>
    </>
  )

  if (embedded) return content
  return <div className="page-shell">{content}</div>
}
