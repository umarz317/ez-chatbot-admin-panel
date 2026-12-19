import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRightIcon, ChevronLeftIcon, ChevronRightIcon, ExclamationTriangleIcon, FunnelIcon, InboxIcon,
  MagnifyingGlassIcon, SpeakerWaveIcon, SpeakerXMarkIcon, XMarkIcon,
} from '@heroicons/react/24/outline'

import { fetchAdminConversations, fetchAdminStats } from '../api/client'
import { SupportStats } from '../components/SupportStats'
import { ModerationLabel } from '../components/ModerationLabel'
import type { AdminPresenceState } from '../presence/useAdminPresence'
import type { AdminConversation } from '../types'
import { emptyFilters, isSpam, unreadActivity, useSpamChats, useWaitingQueue, waitStart } from '../useWaitingQueue'
import { formatLocalDate, formatLocalLastSeen, formatLocalTime, parseApiDate } from '../utils/datetime'
import { ConversationDetailPage } from './ConversationDetailPage'

const tabs = [
  ['all', 'All'], ['pending_agent', 'Waiting'], ['agent_active', 'Live'], ['bot', 'Bot'], ['spam', 'Spam'],
] as const
const field = 'w-full min-w-0 rounded-lg border border-[#C9CCCF] bg-white px-2.5 py-2 text-sm focus:outline-[#008060]'
const iconButton = 'grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[#475451] hover:bg-[#EDF3F1] disabled:opacity-30'
const readKey = 'ezx-inbox-read'

function waitDuration(chat: AdminConversation, now: number) {
  const minutes = Math.max(0, Math.floor((now - waitStart(chat)) / 60_000))
  if (minutes < 1) return '<1m'
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours}h ${minutes % 60}m` : `${Math.floor(hours / 24)}d ${hours % 24}h`
}

function nameOf(chat: AdminConversation) {
  return chat.user.full_name || chat.user.email || 'Unknown user'
}

function chatPath(chat: AdminConversation) {
  return '/conversations/' + encodeURIComponent(chat.session_id)
}

type ConversationsPageProps = {
  apiKey: string
  presence: AdminPresenceState
}

export function ConversationsPage({ apiKey, presence }: ConversationsPageProps) {
  const { sessionKey } = useParams()
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<typeof tabs[number][0]>('all')
  const [showFilters, setShowFilters] = useState(false)
  const [draft, setDraft] = useState(emptyFilters)
  const [filters, setFilters] = useState(emptyFilters)
  const [now, setNow] = useState(Date.now)
  const [read, setRead] = useState<Record<string, number>>(() => JSON.parse(localStorage.getItem(readKey) || '{}'))

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const markRead = useCallback((key: string, activity: number) => {
    const saved = JSON.parse(localStorage.getItem(readKey) || '{}')
    if (activity <= (saved[key] || 0)) return
    saved[key] = activity
    localStorage.setItem(readKey, JSON.stringify(saved))
    setRead(saved)
  }, [])

  const waiting = status === 'pending_agent'
  const spam = status === 'spam'
  const spamChats = useSpamChats(apiKey, filters, spam)
  const queue = useWaitingQueue(apiKey, waiting ? filters : emptyFilters)
  const conversations = useQuery({
    queryKey: ['admin-conversations', apiKey, status, page, filters],
    queryFn: () => fetchAdminConversations(apiKey, {
      ...filters, handoffStatus: spam ? 'all' : status, spam: 'exclude', page, limit: 20,
    }),
    enabled: !waiting && !spam,
    refetchInterval: 60_000,
  })
  const { data: stats } = useQuery({
    queryKey: ['admin-stats', apiKey],
    queryFn: () => fetchAdminStats(apiKey),
  })
  const online = presence.isConnected ? presence.onlineUsersCount : stats?.online_users_current
  const group = waiting ? queue : spam ? spamChats : null
  const rows = group ? group.data : conversations.data?.items.filter(chat => !isSpam(chat))
  const { error, isLoading } = group ?? conversations
  const totalPages = group ? 1 : conversations.data?.total_pages ?? 1
  const next = queue.data?.[0]
  const hasFilters = Object.values(filters).some(Boolean)
  const soundLabel = presence.soundEnabled ? 'Mute notifications' : 'Enable notification sounds'

  function apply(values: typeof emptyFilters) {
    setFilters({
      q: values.q.trim(),
      userEmail: values.userEmail.trim(),
      fromDate: values.fromDate && values.fromDate + 'T00:00:00Z',
      toDate: values.toDate && values.toDate + 'T23:59:59Z',
    })
    setPage(1)
    setShowFilters(false)
  }

  return (
    <section className="h-full overflow-hidden bg-white md:grid md:grid-cols-[clamp(320px,31vw,400px)_minmax(0,1fr)] md:grid-rows-1 md:rounded-xl md:border md:border-[#DDE3E1] md:shadow-sm">
      <aside className={`h-full min-h-0 flex-col border-[#DDE3E1] md:flex md:border-r ${sessionKey ? 'hidden' : 'flex'}`}>
        <div className="shrink-0 border-b border-[#E1E3E5] px-4 pt-3">
          <div className="mb-2 flex items-center gap-3">
            <h1 className="text-xl font-semibold tracking-tight">Inbox</h1>
            <span className="flex items-center gap-1.5 text-xs text-[#52645E]">
              <span className="h-2 w-2 rounded-full bg-[#008060]" />{online ?? '–'} online
            </span>
            <div className="ml-auto flex items-center">
              {stats && <SupportStats stats={stats} />}
              <button className={iconButton} title={soundLabel} aria-label={soundLabel} aria-pressed={presence.soundEnabled} onClick={presence.toggleSound}>
                {presence.soundEnabled ? <SpeakerWaveIcon className="h-5 w-5 text-[#008060]" /> : <SpeakerXMarkIcon className="h-5 w-5" />}
              </button>
            </div>
          </div>
          <form onSubmit={event => { event.preventDefault(); apply(draft) }}>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input aria-label="Search conversations" placeholder="Search conversations" value={draft.q} onChange={e => setDraft({ ...draft, q: e.target.value })} className={field + ' pr-10'} />
                <button className={iconButton + ' absolute inset-y-0 right-0 my-auto'} aria-label="Search"><MagnifyingGlassIcon className="h-4 w-4" /></button>
              </div>
              {hasFilters && <button type="button" title="Clear filters" className={iconButton} onClick={() => { setDraft(emptyFilters); apply(emptyFilters) }}><XMarkIcon className="h-4 w-4" /></button>}
              <button type="button" title="Filters" aria-expanded={showFilters} className={iconButton + ' border border-[#C9CCCF] aria-expanded:bg-[#E0F4ED]'} onClick={() => setShowFilters(!showFilters)}>
                <FunnelIcon className="h-4 w-4" />
              </button>
            </div>
            {showFilters && (
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                <input aria-label="Customer email" placeholder="Customer email" className={field + ' col-span-2'} value={draft.userEmail} onChange={e => setDraft({ ...draft, userEmail: e.target.value })} />
                <label>From<input type="date" className={field + ' mt-1'} value={draft.fromDate} max={draft.toDate} onChange={e => setDraft({ ...draft, fromDate: e.target.value })} /></label>
                <label>To<input type="date" className={field + ' mt-1'} value={draft.toDate} min={draft.fromDate} onChange={e => setDraft({ ...draft, toDate: e.target.value })} /></label>
                <button className="col-span-2 rounded-lg bg-[#008060] py-2 text-sm font-medium text-white hover:bg-[#006E52]">Apply filters</button>
              </div>
            )}
          </form>
          <div className="mt-1 flex justify-between gap-1 overflow-x-auto">
            {tabs.map(([value, label]) => (
              <button key={value} aria-pressed={status === value} onClick={() => { setStatus(value); setPage(1) }}
                className="flex shrink-0 items-center gap-1 border-b-2 border-transparent px-0.5 py-3 text-[13px] font-medium text-[#626D6A] hover:text-[#006E52] aria-pressed:border-[#008060] aria-pressed:text-[#006E52]">
                {label}
                {value === 'pending_agent' && <span className="rounded bg-[#FFF0D6] px-1.5 text-xs tabular-nums text-[#8B480A]">{queue.data?.length ?? '–'}</span>}
              </button>
            ))}
          </div>
        </div>
        <div key={status + page + JSON.stringify(filters)} className="min-h-0 flex-1 divide-y divide-[#EDF0EF] overflow-y-auto">
          {isLoading && <p className="p-6 text-center text-sm text-[#6D7175]">Loading chats…</p>}
          {error && <p role="alert" className="p-4 text-sm text-[#A0151A]">{error.message}</p>}
          {!error && rows?.length === 0 && <p className="p-6 text-center text-sm text-[#6D7175]">{waiting && !hasFilters ? 'No chats waiting' : 'No chats found'}</p>}
          {rows?.map(chat => {
            const name = nameOf(chat)
            const live = presence.getPresenceForUser(chat.user)
            const isOnline = live?.is_online ?? chat.is_online
            const pending = !spam && chat.handoff.status === 'pending_agent'
            const last = chat.last_message
            const time = last?.created_at || chat.created_at
            const today = parseApiDate(time)?.toDateString() === new Date(now).toDateString()
            const unread = !spam && unreadActivity(chat.handoff, last) > (read[chat.session_id] || 0)
            const active = sessionKey === chat.session_id
            return (
              <Link key={chat.session_id} to={chatPath(chat)} aria-current={active ? 'page' : undefined}
                className={`flex gap-3 px-4 py-3.5 ${active ? 'bg-[#E8F6F1] shadow-[inset_3px_0_#008060]' : 'hover:bg-[#F7F9F8]'}`}>
                <span title={isOnline ? 'Online' : formatLocalLastSeen(live?.last_seen_at ?? chat.last_seen_at)} className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#E0EFEA] text-sm font-semibold text-[#005B45]">
                  {name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}
                  {isOnline && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-[#009B75]" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="flex-1 truncate text-sm font-semibold" title={chat.user.email || name}>{name}</span>
                    <time className={pending ? 'text-xs font-medium tabular-nums text-[#99510A]' : 'text-xs text-[#67726F]'}>
                      {pending ? waitDuration(chat, now) : today ? formatLocalTime(time) : formatLocalDate(time)}
                    </time>
                    {unread && <span role="img" aria-label="Unread" className="h-2.5 w-2.5 rounded-full bg-[#008060]" />}
                  </div>
                  <p className={`my-1 truncate text-sm ${unread ? 'font-medium text-[#202223]' : 'text-[#626D6A]'}`}>
                    {last?.origin === 'admin' && 'Agent · '}{last?.content || 'No messages'}
                  </p>
                  <div className="flex items-center gap-2 text-xs text-[#68726F]">
                    {!spam && <span className={pending ? 'shrink-0 rounded-full bg-[#FFF0D6] px-2 py-0.5 font-medium text-[#85470B]' : chat.handoff.status === 'agent_active' ? 'font-medium text-[#006E52]' : ''}>
                      {pending ? 'Waiting' : chat.handoff.status === 'agent_active' ? 'Live' : 'Bot'}
                    </span>}
                    {!spam && chat.handoff.status !== 'bot' && chat.handoff.reason === 'Team follow-up' && (
                      <span className="inline-flex shrink-0 items-center gap-1 font-medium text-[#B42318]">
                        <ExclamationTriangleIcon aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
                        AI failure
                      </span>
                    )}
                    <span className="truncate">{chat.title || 'Untitled chat'}</span>
                    {!spam && <ModerationLabel label={chat.user.moderation_label} />}
                    {!!chat.open_ticket_count && <span className="shrink-0 text-[#A0151A]">{chat.open_ticket_count} open</span>}
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
        {(totalPages > 1 || page > 1) && (
          <footer className="flex shrink-0 items-center justify-between border-t border-[#E1E3E5] px-3 py-1 text-xs text-[#52645E]">
            <button className={iconButton} aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeftIcon className="h-4 w-4" /></button>
            {page} / {Math.max(totalPages, page)}
            <button className={iconButton} aria-label="Next page" disabled={page >= totalPages} onClick={() => setPage(page + 1)}><ChevronRightIcon className="h-4 w-4" /></button>
          </footer>
        )}
      </aside>
      {sessionKey ? (
        <ConversationDetailPage key={sessionKey} apiKey={apiKey} presence={presence} onRead={markRead} />
      ) : (
        <div className="hidden flex-col items-center justify-center gap-12 overflow-y-auto bg-[#F8FAF9] p-6 md:flex">
          <div className="flex max-w-full flex-col items-center gap-3">
            <InboxIcon className="h-10 w-10 text-[#008060]" />
            {spam ? (
              <h2 className="text-lg font-semibold">Spam{rows && <span className="ml-2 font-normal text-[#626D6A]">{rows.length}</span>}</h2>
            ) : next ? (
              <>
                <p className="text-sm text-[#52645E]">Next in line · Waiting {waitDuration(next, now)}</p>
                <h2 className="max-w-full truncate text-2xl font-semibold">{nameOf(next)}</h2>
                <p className="max-w-full truncate text-sm text-[#52645E]">{next.title}</p>
                <Link to={chatPath(next)} className="mt-2 flex items-center gap-2 rounded-lg bg-[#008060] px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-[#006E52]">
                  Open chat <ArrowRightIcon className="h-4 w-4" />
                </Link>
              </>
            ) : <h2 className="text-lg font-semibold">{queue.isError ? 'Queue unavailable' : queue.isLoading ? 'Loading queue…' : hasFilters && waiting ? 'No matching chats' : 'No chats waiting'}</h2>}
          </div>
          {stats && (
            <dl className="grid grid-cols-2 gap-5 border-t border-[#DDE3E1] pt-6 text-center lg:grid-cols-4">
              {[['Customers', stats.total_users], ['Chats', stats.total_sessions], ['Messages', stats.total_messages], ['Sent today', stats.messages_today]].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-[#52645E]">{label}</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums">{value.toLocaleString()}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </section>
  )
}
