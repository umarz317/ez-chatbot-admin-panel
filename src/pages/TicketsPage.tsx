import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChatBubbleLeftRightIcon, PaperClipIcon, PhotoIcon } from '@heroicons/react/24/outline'

import { ListSearch, ListState, Pagination, SplitView } from '../components/RecordList'
import { useListNavigation } from '../useListNavigation'
import { resolveAttachmentUrl } from '../utils/attachments'
import { fetchAdminStats, fetchAdminTicket, fetchAdminTickets, updateAdminTicket } from '../api/client'
import type { AdminAttachment, AdminTicket, AdminTicketStatus } from '../types'
import { ImagePreview } from '../components/ImagePreview'
import { formatLocalDate, formatLocalDateTime } from '../utils/datetime'

type TicketsPageProps = {
  apiKey: string
}

const PAGE_SIZE = 20

const statusOptions: Array<{ value: AdminTicketStatus; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
]

function statusClass(status: AdminTicketStatus): string {
  if (status === 'open') {
    return 'bg-[#FFF5F5] text-[#8A1F1F]'
  }
  if (status === 'in_progress') {
    return 'bg-[#FFF8E6] text-[#7A4F01]'
  }
  if (status === 'resolved') {
    return 'bg-[#E3F1DF] text-[#005B3E]'
  }
  return 'bg-[#EEF2F6] text-[#4A5560]'
}

function Status({ status }: { status: AdminTicketStatus }) {
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${statusClass(status)}`}>
      {statusOptions.find(option => option.value === status)?.label}
    </span>
  )
}

function TicketImage({ attachment }: { attachment: AdminAttachment }) {
  const [missing, setMissing] = useState(false)
  const filename = attachment.original_filename || attachment.stored_name || 'Image'
  return (
    <div className="min-w-0">
      {missing ? (
        <div className="flex items-center gap-2 rounded-lg border border-dashed border-[#C9CCCF] bg-white p-4 text-sm text-[#626D6A]">
          <PhotoIcon className="h-5 w-5" /> Image unavailable
        </div>
      ) : (
        <ImagePreview attachment={attachment}>
          <img className="max-h-56 max-w-full cursor-zoom-in object-contain" src={resolveAttachmentUrl(attachment.url)}
            alt={filename} onError={() => setMissing(true)} />
        </ImagePreview>
      )}
      <p className="mt-1 break-all text-xs text-[#626D6A]">{filename}</p>
    </div>
  )
}

type Draft = { status: AdminTicketStatus; note: string }

export function TicketsPage({ apiKey }: TicketsPageProps) {
  const client = useQueryClient()
  const { search, queryText, page, setPage, filter, params, selectedId, select } = useListNavigation('ticket')
  const status = statusOptions.find(option => option.value === params.get('status'))?.value || 'all'
  const [drafts, setDrafts] = useState<Record<number, Draft>>({})

  const tickets = useQuery({
    queryKey: ['admin-tickets', apiKey, page, queryText, status],
    queryFn: () => fetchAdminTickets(apiKey, { page, limit: PAGE_SIZE, q: queryText, status }),
  })
  const stats = useQuery({
    queryKey: ['admin-stats', apiKey],
    queryFn: () => fetchAdminStats(apiKey),
  })
  const detail = useQuery({
    queryKey: ['admin-ticket-detail', apiKey, selectedId],
    queryFn: () => fetchAdminTicket(apiKey, selectedId!),
    enabled: selectedId !== null,
  })
  const items = tickets.data?.items || []
  const ticket = selectedId
    ? detail.data?.ticket ?? items.find(item => item.id === selectedId)
    : items[0]

  const save = useMutation({
    mutationFn: ({ id, draft }: { id: number; draft: Draft }) =>
      updateAdminTicket(apiKey, id, { status: draft.status, admin_note: draft.note.trim() }),
    onSuccess: result => {
      const id = result.ticket.id
      client.setQueryData(['admin-ticket-detail', apiKey, id], result)
      setDrafts(current => {
        const copy = { ...current }
        delete copy[id]
        return copy
      })
      for (const key of ['admin-tickets', 'admin-stats', 'admin-users', 'admin-conversations', 'admin-conversation-thread', 'admin-user-sessions']) {
        client.invalidateQueries({ queryKey: [key, apiKey] })
      }
    },
  })

  function editor(item: AdminTicket) {
    const savedNote = item.admin_note || ''
    const draft = drafts[item.id] || { status: item.status, note: savedNote }
    const dirty = draft.status !== item.status || draft.note.trim() !== savedNote
    const current = save.variables?.id === item.id
    const change = (values: Partial<Draft>) => {
      if (current && !save.isPending) save.reset()
      setDrafts({ ...drafts, [item.id]: { ...draft, ...values } })
    }

    return (
      <form className="grid gap-4 border-t border-[#DDE3E1] pt-5 lg:grid-cols-[10rem_minmax(0,1fr)]" onSubmit={event => {
        event.preventDefault()
        if (dirty && !save.isPending) save.mutate({ id: item.id, draft })
      }}>
        <label className="block text-sm font-medium">Status
          <select aria-label="Status" className="mt-2 block h-10 w-full rounded-lg border border-[#C9CCCF] bg-white px-3 py-2 font-normal focus:outline-[#008060]"
            value={draft.status} disabled={current && save.isPending} onChange={e => change({ status: e.target.value as AdminTicketStatus })}>
            {statusOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium">Internal note
          <textarea aria-label="Internal note" rows={3} value={draft.note} onChange={event => change({ note: event.target.value })} disabled={current && save.isPending}
            className="mt-2 block min-h-20 w-full rounded-lg border border-[#C9CCCF] bg-white p-3 font-normal focus:outline-[#008060]" />
        </label>
        {current && save.error && <p role="alert" className="col-span-full text-sm text-[#A0151A]">{save.error.message}</p>}
        <div className={`col-span-full -my-2 flex items-center gap-3 bg-[#F8FAF9] py-2 ${dirty ? 'lg:sticky lg:bottom-0' : ''}`}>
          <button disabled={!dirty || save.isPending} className="rounded-lg bg-[#008060] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#006E52] disabled:opacity-50">
            {current && save.isPending ? 'Saving…' : 'Save changes'}
          </button>
          {dirty && <button type="button" disabled={current && save.isPending} className="text-sm text-[#52645E] hover:underline"
            onClick={() => change({ status: item.status, note: savedNote })}>Discard</button>}
          {current && save.isSuccess && !dirty && <span role="status" className="text-sm text-[#006E52]">Saved</span>}
        </div>
      </form>
    )
  }

  const list = (
    <>
      <header className="shrink-0 space-y-3 border-b border-[#DDE3E1] px-4 pt-4">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight">Tickets</h1>
          <span className="text-sm tabular-nums text-[#626D6A]">{tickets.data?.total}</span>
          {!search && status === 'all' && stats.data && <span className="ml-auto text-xs font-medium text-[#52645E]">{stats.data.open_tickets_current ?? 0} active</span>}
        </div>
        <ListSearch label="Search tickets or email" value={search} onChange={q => filter({ q })} />
        <div className="flex justify-between gap-1.5 overflow-x-auto">
          {[{ value: 'all', label: 'All' }, ...statusOptions].map(option => (
            <button key={option.value} aria-pressed={status === option.value} onClick={() => filter({ status: option.value === 'all' ? '' : option.value })}
              className="shrink-0 border-b-2 border-transparent pb-3 pt-1 text-xs max-[350px]:text-[11px] font-medium text-[#626D6A] hover:text-[#006E52] aria-pressed:border-[#008060] aria-pressed:text-[#006E52]">
              {option.label}
            </button>
          ))}
        </div>
      </header>
      <div key={page + queryText + status} className="min-h-0 flex-1 divide-y divide-[#E1E3E5] overflow-y-auto">
        <ListState query={tickets} empty={!items.length ? 'No matching tickets' : undefined} />
        {items.map(item => (
          <button key={item.id} aria-current={item.id === (selectedId || ticket?.id) ? 'true' : undefined} onClick={() => select(item.id)}
            className="block w-full space-y-1.5 px-4 py-3.5 text-left hover:bg-[#F7F9F8] md:aria-[current=true]:bg-[#E8F6F1] md:aria-[current=true]:shadow-[inset_3px_0_#008060]">
            <span className="flex items-center gap-2 text-xs text-[#52645E]">
              <span className="truncate font-medium">{item.ticket_key}</span>
              {item.attachment && <PaperClipIcon aria-label="Attachment" className="h-3.5 w-3.5 shrink-0" />}
              <time className="ml-auto shrink-0">{formatLocalDate(item.created_at)}</time>
            </span>
            <span className="block truncate text-sm font-semibold">{item.subject || item.description || 'Untitled ticket'}</span>
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-xs text-[#52645E]">{item.user.full_name || item.user.email}</span>
              <Status status={item.status} />
            </span>
          </button>
        ))}
      </div>
      <Pagination page={page} pages={tickets.data?.total_pages || 1} onChange={setPage} />
    </>
  )

  return (
    <SplitView selected={!!selectedId} list={list} title="Tickets" onBack={() => select(null)}>
      {selectedId && (!ticket || detail.error) && <ListState query={detail} />}
      {!ticket && !selectedId && !tickets.isPending && <p className="m-auto text-sm text-[#626D6A]">No ticket selected</p>}
      {ticket && (
        <div key={ticket.id} className="min-h-0 flex-1 overflow-y-auto">
          <header className="space-y-2 border-b border-[#DDE3E1] bg-white p-4 md:p-6">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#52645E]">
              <span className="break-all">{ticket.ticket_key}</span>
              <Status status={ticket.status} />
              <time className="ml-auto font-normal">{formatLocalDateTime(ticket.created_at)}</time>
            </div>
            <h2 className="break-words text-lg font-semibold leading-snug md:text-xl">{ticket.subject || 'Untitled ticket'}</h2>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="min-w-0 break-words text-sm">
                {ticket.user.full_name && <p className="font-medium">{ticket.user.full_name}</p>}
                {ticket.user.email && <Link className="break-all text-[#006E52] hover:underline"
                  to={'/users?' + new URLSearchParams({ q: ticket.user.email, user: String(ticket.user.id) })}>{ticket.user.email}</Link>}
              </div>
              {ticket.session && <Link className="inline-flex items-center gap-2 rounded-lg border border-[#C9CCCF] px-3 py-2 text-sm font-medium text-[#006E52] hover:bg-[#F2F7F5]"
                to={'/conversations/' + encodeURIComponent(ticket.session.session_id)}>
                <ChatBubbleLeftRightIcon className="h-4 w-4" /> Open chat
              </Link>}
            </div>
          </header>
          <div className="space-y-5 p-4 md:p-6">
            {(ticket.description || ticket.message?.content) && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{ticket.description || ticket.message?.content}</p>}
            {ticket.attachment && <TicketImage key={ticket.attachment.id} attachment={ticket.attachment} />}
            <dl className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#52645E]">
              <div><dt className="font-medium">Priority</dt><dd className="mt-1 capitalize">{ticket.priority}</dd></div>
              <div><dt className="font-medium">Category</dt><dd className="mt-1 capitalize">{ticket.category.replaceAll('_', ' ')}</dd></div>
              <div><dt className="font-medium">Email sent</dt><dd className="mt-1">{formatLocalDateTime(ticket.email_sent_at)}</dd></div>
            </dl>
            {editor(ticket)}
          </div>
        </div>
      )}
    </SplitView>
  )
}
