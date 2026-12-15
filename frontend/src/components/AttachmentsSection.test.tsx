import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AttachmentsSection, { formatFileSize } from './AttachmentsSection'
import { MAX_ATTACHMENTS, type AttachmentDto } from '../lib/api'
import '../i18n'

// INC-109: files on tasks and events.

const file = (id: string, name: string, by = 'me', isImage = false): AttachmentDto => ({
  id,
  fileName: name,
  contentType: isImage ? 'image/png' : 'application/pdf',
  sizeBytes: 2 * 1024 * 1024,
  isImage,
  uploadedByMemberId: by,
  uploadedByName: by === 'me' ? 'Alex' : 'Sara Peeters',
  createdAtUtc: '2026-12-10T10:00:00Z',
})

function fakeApi(initial: AttachmentDto[]) {
  let files = [...initial]
  return {
    list: vi.fn(async () => files),
    upload: vi.fn(async (_c: string, _t: unknown, f: File) => {
      const added = file(`new-${f.name}`, f.name)
      files = [...files, added]
      return added
    }),
    blob: vi.fn(async () => new Blob(['x'], { type: 'image/png' })),
    remove: vi.fn(async (_c: string, id: string) => {
      files = files.filter((x) => x.id !== id)
    }),
  }
}

function renderSection(api: ReturnType<typeof fakeApi>, props: Partial<React.ComponentProps<typeof AttachmentsSection>> = {}) {
  return render(<AttachmentsSection clubId="c" target={{ kind: 'task', id: 't1' }} token="tok" currentMemberId="me" api={api} {...props} />)
}

const pick = (...files: File[]) => fireEvent.change(screen.getByTestId('attachments-input'), { target: { files } })

describe('AttachmentsSection (INC-109)', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() }))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('lists the files with a preview for images, and size, uploader and date for each', async () => {
    renderSection(fakeApi([file('a', 'poster.png', 'sara', true), file('b', 'quote.pdf')]))

    const items = await screen.findAllByTestId('attachment-item')
    expect(items.map((i) => within(i).getByTestId('attachment-name').textContent)).toEqual(['poster.png', 'quote.pdf'])
    expect(await within(items[0]).findByTestId('attachment-thumbnail')).toHaveAttribute('src', 'blob:preview')
    expect(items[0]).toHaveTextContent(/2 MB, added by Sara Peeters on (10 Dec|Dec 10)/)
    expect(items[1]).toHaveTextContent('added by you')
  })

  it('shows an empty box that invites dropping files', async () => {
    renderSection(fakeApi([]))
    expect(await screen.findByTestId('attachments-empty')).toHaveTextContent('Drop files here')
  })

  it('adds chosen files and lists them', async () => {
    const api = fakeApi([])
    renderSection(api)
    await screen.findByTestId('attachments-empty')

    pick(new File(['%PDF'], 'programme.pdf', { type: 'application/pdf' }))

    await waitFor(() => expect(api.upload).toHaveBeenCalledOnce())
    expect(await screen.findByText('programme.pdf')).toBeInTheDocument()
  })

  it('says at once why a file is refused: wrong type, too large, or too many', async () => {
    const api = fakeApi(Array.from({ length: MAX_ATTACHMENTS - 1 }, (_, i) => file(`f${i}`, `f${i}.pdf`)))
    renderSection(api)
    await screen.findAllByTestId('attachment-item')

    const big = new File(['x'], 'huge.pdf')
    Object.defineProperty(big, 'size', { value: 11 * 1024 * 1024 })
    pick(new File(['<script>'], 'page.html'), big, new File(['a'], 'ok.pdf'), new File(['b'], 'one-too-many.pdf'))

    const errors = await screen.findByTestId('attachments-errors')
    expect(errors).toHaveTextContent('page.html: this type of file cannot be attached.')
    expect(errors).toHaveTextContent('huge.pdf is larger than 10 MB.')
    expect(errors).toHaveTextContent('one-too-many.pdf was not added: at most 10 files.')
    await waitFor(() => expect(api.upload).toHaveBeenCalledOnce())
    expect(api.upload.mock.calls[0][2].name).toBe('ok.pdf')
  })

  it('only the member who added a file, or an admin, can remove it', async () => {
    const api = fakeApi([file('mine', 'mine.pdf', 'me'), file('theirs', 'theirs.pdf', 'sara')])
    const { unmount } = renderSection(api)
    const items = await screen.findAllByTestId('attachment-item')
    expect(within(items[0]).getByTestId('attachment-remove')).toBeInTheDocument()
    expect(within(items[1]).queryByTestId('attachment-remove')).not.toBeInTheDocument()

    fireEvent.click(within(items[0]).getByTestId('attachment-remove'))
    await waitFor(() => expect(screen.queryByText('mine.pdf')).not.toBeInTheDocument())
    expect(api.remove).toHaveBeenCalledWith('c', 'mine', 'tok')
    unmount()

    renderSection(fakeApi([file('theirs', 'theirs.pdf', 'sara')]), { isAdmin: true })
    expect(await screen.findByTestId('attachment-remove')).toBeInTheDocument()
  })

  it('opens a file by fetching it with the token', async () => {
    const api = fakeApi([file('b', 'quote.pdf')])
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    renderSection(api)
    fireEvent.click(await screen.findByTestId('attachment-open'))
    await waitFor(() => expect(api.blob).toHaveBeenCalledWith('c', 'b', 'tok'))
    expect(open).toHaveBeenCalledWith('blob:preview', '_blank', 'noopener')
  })

  it('formats sizes in the reader’s language', () => {
    expect(formatFileSize(512, 'en')).toBe('512 B')
    expect(formatFileSize(1536, 'en')).toBe('1.5 KB')
    expect(formatFileSize(2.5 * 1024 * 1024, 'nl-BE')).toBe('2,5 MB')
  })
})
