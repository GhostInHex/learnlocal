import { useState, useRef, useCallback, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { uploadMaterial, listMaterials } from '../api/client'
import { FileText } from 'lucide-react'
import SubjectComboInput from '../components/SubjectComboInput'
import Spinner from '../components/Spinner'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Label } from '../components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table'
import { cn } from '../lib/utils'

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
        <header className="flex items-center gap-3 border-b bg-card px-5 py-3.5">
          <span className="text-[1.05rem] font-bold">Add Teaching Materials</span>
        </header>
      )}

      <main className={cn('mx-auto box-border w-full', embedded ? 'max-w-[1040px] p-0' : 'max-w-[800px] px-4 py-6')}>
        {embedded && (
          <section className="mb-5 flex items-center gap-2.5">
            <FileText className="h-6 w-6 text-foreground" />
            <h1 className="m-0 text-[1.3rem] text-foreground">Add Teaching Materials</h1>
          </section>
        )}

        {/* Upload form */}
        <Card className="mb-6">
          <CardContent className="p-5 px-4">
            <h2 className="mb-4 mt-0 text-base font-bold">Add a File for Your Class</h2>
            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
              {/* Drop zone — uses <label> so tap-to-browse works natively on iOS/Android */}
              <label
                htmlFor="material-file-input"
                onDragOver={e => { e.preventDefault(); setDragOver(true) }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                className={cn(
                  'block cursor-pointer rounded-[var(--radius-lg)] border-2 border-dashed px-5 py-8 text-center transition-colors',
                  dragOver ? 'border-primary bg-muted' : 'border-border bg-transparent'
                )}
              >
                {selectedFile ? (
                  <div>
                    <div className="text-[1.1rem] font-semibold text-primary">{selectedFile.name}</div>
                    <div className="mt-1 text-[0.85rem] text-muted-foreground">{formatSize(selectedFile.size)}</div>
                  </div>
                ) : (
                  <div>
                    <div className="mb-2 inline-flex items-center justify-center"><FileText className="h-[30px] w-[30px]" /></div>
                    <div className="text-[0.95rem] text-muted-foreground">Tap to choose a file, or drop it here</div>
                    <div className="mt-1 text-xs text-muted-foreground">PDF, TXT, PNG, JPG or WEBP, up to 50 MB</div>
                  </div>
                )}
                <input
                  id="material-file-input"
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPT}
                  className="hidden"
                  onChange={e => { if (e.target.files[0]) handleFile(e.target.files[0]); e.target.value = '' }}
                />
              </label>

              <div>
                <Label className="mb-1.5 block text-[0.85rem] text-muted-foreground">Title *</Label>
                <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Year 3 Fractions Practice Sheet" required className="bg-muted text-base" />
              </div>

              <div>
                <Label className="mb-1.5 block text-[0.85rem] text-muted-foreground">Subject *</Label>
                <SubjectComboInput value={subject} onChange={setSubject} required error={error.startsWith('Subject') ? error : ''} />
              </div>

              {error && <p className="m-0 text-[0.9rem] text-destructive">{error}</p>}
              {uploadProgress && <p className="m-0 text-[0.9rem] text-primary">{uploadProgress}</p>}
              {mutation.isSuccess && <p className="m-0 text-[0.9rem] text-[hsl(var(--success))]">Added and ready for the tutor to use.</p>}

              <Button
                type="submit"
                disabled={mutation.isPending}
                className="min-h-11 self-start px-3 text-base font-semibold"
              >
                {mutation.isPending ? 'Adding…' : 'Add This Material'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Materials list */}
        <Card className="mb-6">
          <CardContent className="p-5 px-4">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="m-0 text-base font-bold">Materials in Your Library</h2>
              <Input
                value={materialSearch}
                onChange={(e) => setMaterialSearch(e.target.value)}
                placeholder="Search by title or teacher name..."
                className="max-w-[320px] bg-muted text-[0.9rem]"
              />
            </div>
            {isLoading ? (
              <div className="flex justify-center p-5"><Spinner /></div>
            ) : !materials?.length ? (
              <p className="text-muted-foreground">Nothing has been added yet.</p>
            ) : (
              <Table className="min-w-[720px] text-[0.875rem]">
                <TableHeader>
                  <TableRow>
                    {['Title', 'Subject', 'Added by', 'Ready to use', 'Added'].map(h => <TableHead key={h}>{h}</TableHead>)}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredMaterials.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="px-3 py-[18px] text-center text-muted-foreground">Nothing matches that search.</TableCell></TableRow>
                  ) : filteredMaterials.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="font-semibold">{m.title}</TableCell>
                      <TableCell className="text-muted-foreground">{m.subject || '—'}</TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{m.uploaded_by_username || m.uploaded_by_display_name || '-'}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className="border-0 px-2 py-0.5 text-xs font-semibold"
                          style={m.faiss_indexed
                            ? { background: '#14532d', color: '#4ade80' }
                            : { background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))' }}
                        >
                          {m.faiss_indexed ? 'Ready' : 'Pending'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{relativeTime(m.created_at)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

      </main>
    </>
  )

  if (embedded) return content
  return <div className="page-shell">{content}</div>
}
