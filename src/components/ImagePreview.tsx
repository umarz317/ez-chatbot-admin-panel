import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDownTrayIcon, MinusIcon, PlusIcon, XMarkIcon } from '@heroicons/react/24/outline'
import type { AdminAttachment } from '../types'
import { resolveAttachmentUrl } from '../utils/attachments'

const action = 'rounded-lg p-2 hover:bg-white/15 disabled:opacity-40'

export function ImagePreview({ attachment, children }: { attachment: AdminAttachment; children?: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const [failed, setFailed] = useState(false)
  const url = resolveAttachmentUrl(attachment.url)
  const filename = attachment.original_filename || attachment.stored_name || 'Image'

  useLayoutEffect(() => {
    const area = viewport.current
    if (area) {
      area.scrollLeft = (area.scrollWidth - area.clientWidth) / 2
      area.scrollTop = (area.scrollHeight - area.clientHeight) / 2
    }
  }, [zoom])

  async function download() {
    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error('Download failed')
      const link = document.createElement('a')
      link.href = URL.createObjectURL(await response.blob())
      link.download = filename
      link.click()
      URL.revokeObjectURL(link.href)
    } catch {
      setFailed(true)
    }
  }

  return (
    <>
      <button type="button" title={filename} aria-label={'Preview ' + filename}
        className={children ? 'block overflow-hidden rounded-md border border-[#C9CCCF] bg-white' : 'break-all text-left text-[#006E52] hover:underline'}
        onClick={() => dialog.current?.showModal()}>
        {children || filename}
      </button>
      <dialog ref={dialog} aria-label={filename} onClose={() => { setZoom(1); setFailed(false) }}
        className="m-0 h-dvh max-h-none w-full max-w-none bg-[#111816] text-white backdrop:bg-black open:flex open:flex-col">
        <div className="flex shrink-0 items-center gap-1 border-b border-white/20 p-2 text-sm">
          <a href={url} target="_blank" rel="noreferrer" className="mr-auto truncate px-1 hover:underline">{filename}</a>
          <button aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.5)} className={action}><MinusIcon className="h-5 w-5" /></button>
          <button aria-label="Fit image" onClick={() => setZoom(1)} className="w-12 tabular-nums">{zoom * 100}%</button>
          <button aria-label="Zoom in" disabled={zoom >= 5} onClick={() => setZoom(zoom + 0.5)} className={action}><PlusIcon className="h-5 w-5" /></button>
          <button aria-label="Download original" title="Download original" onClick={download} className={action}><ArrowDownTrayIcon className="h-5 w-5" /></button>
          <button aria-label="Close preview" onClick={() => dialog.current?.close()} className={action}><XMarkIcon className="h-5 w-5" /></button>
        </div>
        {failed && <p role="alert" className="p-2 text-center text-sm">Download failed. <a href={url} target="_blank" rel="noreferrer" className="underline">Open original</a></p>}
        <div ref={viewport} className="min-h-0 flex-1 overflow-auto">
          <img loading="lazy" src={url} alt={filename} className="max-w-none object-contain" style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }} />
        </div>
      </dialog>
    </>
  )
}
