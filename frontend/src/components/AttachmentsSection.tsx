import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ATTACHMENT_EXTENSIONS,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS,
  deleteAttachment,
  getAttachmentBlob,
  getAttachments,
  uploadAttachment,
  type AttachmentDto,
  type AttachmentTarget,
} from '../lib/api'
import { Spinner, cn } from './ui'

export interface AttachmentsSectionProps {
  clubId: string
  target: AttachmentTarget
  token?: string
  currentMemberId?: string
  isAdmin?: boolean
  /** For tests: replace the API calls. */
  api?: {
    list: typeof getAttachments
    upload: typeof uploadAttachment
    blob: typeof getAttachmentBlob
    remove: typeof deleteAttachment
  }
}

const defaultApi = { list: getAttachments, upload: uploadAttachment, blob: getAttachmentBlob, remove: deleteAttachment }

export function formatFileSize(bytes: number, language: string): string {
  const format = (n: number, unit: string) => `${new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(n)} ${unit}`
  if (bytes < 1024) return format(bytes, 'B')
  if (bytes < 1024 * 1024) return format(bytes / 1024, 'KB')
  return format(bytes / (1024 * 1024), 'MB')
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot >= 0 ? name.slice(dot).toLowerCase() : ''
}

/** A small image preview; the file is fetched with the token, so it cannot be a plain <img src>. */
function Thumbnail({ fileId, load, name }: { fileId: string; load: () => Promise<Blob>; name: string }) {
  const [url, setUrl] = useState<string | null>(null)
  // Fetched once per file: `load` is a new function on every render of the list.
  useEffect(() => {
    let objectUrl: string | null = null
    let cancelled = false
    load()
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch(() => {})
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  }, [fileId])
  return url ? (
    <img src={url} alt={name} data-testid="attachment-thumbnail" className="h-10 w-10 shrink-0 rounded-md object-cover ring-1 ring-aurora-border" />
  ) : (
    <span aria-hidden="true" className="h-10 w-10 shrink-0 animate-pulse rounded-md bg-aurora-elevated" />
  )
}

function FileIcon({ name }: { name: string }) {
  const ext = extensionOf(name).replace('.', '').toUpperCase().slice(0, 4)
  return (
    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-aurora-elevated text-[10px] font-bold text-aurora-text-secondary ring-1 ring-aurora-border">
      {ext || 'FILE'}
    </span>
  )
}

/**
 * Files on a task or an event, like in Linear (INC-109): drop files on the box or click "Add file";
 * images get a preview, other files an icon; a click opens or downloads the file. The member who
 * added a file, and Club Admins, can remove it.
 */
export default function AttachmentsSection({ clubId, target, token, currentMemberId, isAdmin = false, api = defaultApi }: AttachmentsSectionProps) {
  const { t, i18n } = useTranslation()
  const [files, setFiles] = useState<AttachmentDto[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [uploading, setUploading] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Depends on the ids, not on the target object (callers pass a new object on every render).
  const { kind, id } = target
  const refresh = useCallback(async () => {
    try {
      setFiles(await api.list(clubId, { kind, id }, token))
      setLoadError(false)
    } catch {
      setLoadError(true)
    }
  }, [api, clubId, kind, id, token])

  useEffect(() => {
    void refresh()
  }, [refresh])

  async function addFiles(list: FileList | File[]) {
    const chosen = Array.from(list)
    const problems: string[] = []
    let room = MAX_ATTACHMENTS - (files?.length ?? 0) - uploading.length
    const accepted: File[] = []
    for (const file of chosen) {
      if (!ATTACHMENT_EXTENSIONS.includes(extensionOf(file.name))) problems.push(t('attachments.errors.type', { name: file.name }))
      else if (file.size > MAX_ATTACHMENT_BYTES) problems.push(t('attachments.errors.size', { name: file.name }))
      else if (file.size === 0) problems.push(t('attachments.errors.empty', { name: file.name }))
      else if (room <= 0) problems.push(t('attachments.errors.count', { name: file.name, max: MAX_ATTACHMENTS }))
      else {
        accepted.push(file)
        room -= 1
      }
    }
    setErrors(problems)
    if (accepted.length === 0) return
    setUploading((names) => [...names, ...accepted.map((f) => f.name)])
    await Promise.all(
      accepted.map(async (file) => {
        try {
          await api.upload(clubId, target, file, token)
        } catch (err) {
          setErrors((prev) => [...prev, `${file.name}: ${err instanceof Error ? err.message : t('attachments.errors.upload')}`])
        } finally {
          setUploading((names) => {
            const i = names.indexOf(file.name)
            return i < 0 ? names : [...names.slice(0, i), ...names.slice(i + 1)]
          })
        }
      }),
    )
    await refresh()
  }

  async function openFile(file: AttachmentDto) {
    try {
      const blob = await api.blob(clubId, file.id, token)
      const url = URL.createObjectURL(blob)
      if (file.isImage || file.contentType === 'application/pdf') {
        window.open(url, '_blank', 'noopener')
      } else {
        const link = document.createElement('a')
        link.href = url
        link.download = file.fileName
        link.click()
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (err) {
      setErrors([err instanceof Error ? err.message : t('attachments.errors.open')])
    }
  }

  async function removeFile(file: AttachmentDto) {
    try {
      await api.remove(clubId, file.id, token)
      setFiles((current) => current?.filter((f) => f.id !== file.id) ?? null)
    } catch (err) {
      setErrors([err instanceof Error ? err.message : t('attachments.errors.remove')])
    }
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    if (e.dataTransfer.files.length > 0) void addFiles(e.dataTransfer.files)
  }

  const dateFormat = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' })
  const count = files?.length ?? 0

  return (
    <section aria-labelledby={`attachments-${target.kind}-${target.id}`} data-testid="attachments-section" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 id={`attachments-${target.kind}-${target.id}`} className="text-sm font-semibold text-aurora-text">
          {t('attachments.title')}
          {count > 0 && <span className="ml-1.5 text-xs font-medium text-aurora-text-secondary tabular-nums">{count}</span>}
        </h3>
        <button
          type="button"
          data-testid="attachments-add"
          onClick={() => inputRef.current?.click()}
          disabled={count + uploading.length >= MAX_ATTACHMENTS}
          className="cursor-pointer rounded text-xs font-semibold text-aurora-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t('attachments.add')}
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          data-testid="attachments-input"
          accept={ATTACHMENT_EXTENSIONS.join(',')}
          onChange={(e) => {
            if (e.target.files) void addFiles(e.target.files)
            e.target.value = ''
          }}
        />
      </div>

      <div
        data-testid="attachments-dropzone"
        data-dragging={dragging ? 'true' : undefined}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes('Files')) return
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'rounded-xl border border-dashed p-2 transition-colors',
          dragging ? 'border-aurora-primary bg-aurora-primary/5' : 'border-aurora-border',
        )}
      >
        {files === null && !loadError ? (
          <p className="flex items-center gap-2 px-2 py-3 text-xs text-aurora-text-secondary">
            <Spinner size="sm" /> {t('attachments.loading')}
          </p>
        ) : loadError ? (
          <p role="alert" className="px-2 py-3 text-xs text-aurora-danger-bright">{t('attachments.errors.load')}</p>
        ) : count === 0 && uploading.length === 0 ? (
          <p data-testid="attachments-empty" className="px-2 py-3 text-center text-xs text-aurora-text-secondary">
            {t('attachments.empty')}
          </p>
        ) : (
          <ul className="space-y-1">
            {files!.map((file) => {
              const canRemove = isAdmin || file.uploadedByMemberId === currentMemberId
              return (
                <li key={file.id} data-testid="attachment-item" className="flex items-center gap-3 rounded-lg p-1.5 hover:bg-aurora-elevated/60">
                  {file.isImage ? <Thumbnail fileId={file.id} load={() => api.blob(clubId, file.id, token)} name={file.fileName} /> : <FileIcon name={file.fileName} />}
                  <button
                    type="button"
                    data-testid="attachment-open"
                    onClick={() => void openFile(file)}
                    className="min-w-0 flex-1 cursor-pointer rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
                  >
                    <span data-testid="attachment-name" className="block truncate text-sm font-medium text-aurora-text hover:underline">
                      {file.fileName}
                    </span>
                    <span className="block truncate text-xs text-aurora-text-secondary">
                      {t('attachments.meta', {
                        size: formatFileSize(file.sizeBytes, i18n.language),
                        name: file.uploadedByMemberId === currentMemberId ? t('attachments.you') : file.uploadedByName,
                        date: dateFormat.format(new Date(file.createdAtUtc)),
                      })}
                    </span>
                  </button>
                  {canRemove && (
                    <button
                      type="button"
                      data-testid="attachment-remove"
                      aria-label={t('attachments.removeLabel', { name: file.fileName })}
                      onClick={() => void removeFile(file)}
                      className="shrink-0 cursor-pointer rounded px-1.5 py-1 text-xs font-medium text-aurora-text-secondary hover:text-aurora-danger-bright focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aurora-primary"
                    >
                      {t('attachments.remove')}
                    </button>
                  )}
                </li>
              )
            })}
            {uploading.map((name, i) => (
              <li key={`up-${i}-${name}`} data-testid="attachment-uploading" className="flex items-center gap-3 p-1.5 text-sm text-aurora-text-secondary">
                <span className="flex h-10 w-10 items-center justify-center"><Spinner size="sm" /></span>
                <span className="truncate">{t('attachments.uploading', { name })}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="px-2 pt-1 text-[11px] text-aurora-text-muted">{t('attachments.hint', { max: MAX_ATTACHMENTS })}</p>
      </div>

      {errors.length > 0 && (
        <ul role="alert" data-testid="attachments-errors" className="space-y-0.5 text-xs font-medium text-aurora-danger-bright">
          {errors.map((error, i) => (
            <li key={i}>{error}</li>
          ))}
        </ul>
      )}
    </section>
  )
}
