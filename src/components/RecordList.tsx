import { type ReactNode, useEffect, useRef } from 'react'
import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon, MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline'

const iconButton = 'grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[#475451] hover:bg-[#EDF3F1] disabled:opacity-30'

export function SplitView({ selected, list, children, onBack, title }: {
  selected: boolean
  list: ReactNode
  children: ReactNode
  onBack: () => void
  title: string
}) {
  return (
    <section className="h-full overflow-hidden bg-white md:grid md:grid-cols-[clamp(320px,31vw,400px)_minmax(0,1fr)] md:grid-rows-1 md:rounded-xl md:border md:border-[#DDE3E1] md:shadow-sm">
      <aside className={`h-full min-h-0 flex-col border-[#DDE3E1] md:flex md:border-r ${selected ? 'hidden' : 'flex'}`}>
        {list}
      </aside>
      <article className={`h-full min-w-0 flex-col bg-[#F8FAF9] md:flex ${selected ? 'flex' : 'hidden'}`}>
        <div className="shrink-0 border-b border-[#DDE3E1] bg-white px-3 py-1 md:hidden">
          <button onClick={onBack} className="flex items-center gap-2 rounded-lg p-2 text-sm font-medium text-[#006E52]">
            <ArrowLeftIcon className="h-4 w-4" /> {title}
          </button>
        </div>
        {children}
      </article>
    </section>
  )
}

export function ListSearch({ label, value, onChange }: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="relative min-w-0 flex-1">
      <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#626D6A]" />
      <input aria-label={label} placeholder={label} value={value} onChange={e => onChange(e.target.value)}
        className="h-10 w-full rounded-lg border border-[#C9CCCF] bg-white px-9 text-sm outline-offset-1 focus:outline-[#008060]" />
      {value && <button aria-label="Clear search" className={iconButton + ' absolute right-0.5 top-0.5'} onClick={() => onChange('')}>
        <XMarkIcon className="h-4 w-4" />
      </button>}
    </div>
  )
}

export function Pagination({ page, pages, onChange }: { page: number; pages: number; onChange: (page: number) => void }) {
  if (pages < 2 && page === 1) return null
  return (
    <footer className="flex shrink-0 items-center justify-between border-t border-[#DDE3E1] bg-white px-3 py-1 text-xs tabular-nums text-[#52645E]">
      <button aria-label="Previous page" className={iconButton} disabled={page <= 1} onClick={() => onChange(page - 1)}><ChevronLeftIcon className="h-4 w-4" /></button>
      {page} / {Math.max(page, pages)}
      <button aria-label="Next page" className={iconButton} disabled={page >= pages} onClick={() => onChange(page + 1)}><ChevronRightIcon className="h-4 w-4" /></button>
    </footer>
  )
}

export function ListState({ query, empty }: {
  query: { isPending: boolean; error: Error | null; refetch: () => unknown }
  empty?: string
}) {
  if (query.error) return (
    <div role="alert" className="p-5 text-center text-sm text-[#A0151A]">
      {query.error.message} <button onClick={() => query.refetch()} className="font-medium underline">Retry</button>
    </div>
  )
  if (query.isPending) return (
    <div role="status" className="space-y-3 p-4">
      <span className="sr-only">Loading</span>
      {[1, 2, 3].map(key => <div key={key} className="h-12 rounded-lg bg-[#F0F3F2] motion-safe:animate-pulse" />)}
    </div>
  )
  return empty ? <p className="my-auto p-8 text-center text-sm text-[#626D6A]">{empty}</p> : null
}

export function RecordDialog({ title, onClose, pending, children }: {
  title: string
  onClose: () => void
  pending: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); if (!pending) onClose() }}
      className="m-auto max-h-[90dvh] w-[92%] max-w-md rounded-xl bg-white p-5 shadow-xl backdrop:bg-black/40">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        <button aria-label="Close" disabled={pending} className={iconButton} onClick={onClose}><XMarkIcon className="h-5 w-5" /></button>
      </div>
      {children}
    </dialog>
  )
}
