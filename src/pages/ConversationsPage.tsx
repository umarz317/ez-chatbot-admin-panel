import { ModerationLabel } from '../components/ModerationLabel'
import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { fetchAdminConversations, fetchAdminStats } from '../api/client'
import type { AdminPresenceState } from '../presence/useAdminPresence'
import { formatLocalDate, formatLocalLastSeen, formatLocalTime } from '../utils/datetime'
import {
  UsersIcon,
  ChatBubbleLeftEllipsisIcon,
  InboxStackIcon,
  CalendarDaysIcon,
  FunnelIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ExclamationTriangleIcon,
  InboxIcon,
} from '@heroicons/react/24/outline'

type ConversationsPageProps = {
  apiKey: string
  presence: AdminPresenceState
}

const PAGE_SIZE = 20

const inputClass =
  'min-w-0 w-full rounded border border-[#C9CCCF] bg-white px-3 py-2.5 text-sm text-[#202223] outline-none transition focus:border-[#008060] focus:outline-2 focus:outline-offset-1 focus:outline-[#008060]'

const primaryButtonClass =
  'inline-flex h-10 items-center justify-center rounded border border-[#008060] bg-[#008060] px-5 text-sm font-medium text-white shadow-sm transition hover:bg-[#006E52] disabled:cursor-not-allowed disabled:bg-[#008060] disabled:opacity-50'

const secondaryButtonClass =
  'inline-flex h-10 items-center justify-center rounded border border-[#C9CCCF] bg-white px-5 text-sm font-medium text-[#202223] shadow-sm transition hover:bg-[#F6F6F7] disabled:cursor-not-allowed disabled:opacity-50'

function deriveDisplayName(email: string | null, fullName: string | null): string {
  return fullName || email || 'Unknown user'
}

function initialsFromName(value: string): string {
  const words = value
    .split(' ')
    .map((part) => part.trim())
    .filter(Boolean)
  if (words.length === 0) {
    return 'U'
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase()
  }
  return `${words[0][0]}${words[1][0]}`.toUpperCase()
}

function formatLastSeen(value: string | null): string {
  return formatLocalLastSeen(value)
}

function handoffBadgeClass(status: 'bot' | 'pending_agent' | 'agent_active'): string {
  if (status === 'pending_agent') {
    return 'bg-[#FFF1F0] text-[#A0151A]'
  }
  if (status === 'agent_active') {
    return 'bg-[#E8F3FF] text-[#0B5CAD]'
  }
  return 'bg-[#EEF2F6] text-[#4A5560]'
}

function handoffLabel(status: 'bot' | 'pending_agent' | 'agent_active'): string {
  if (status === 'pending_agent') return 'Awaiting agent'
  if (status === 'agent_active') return 'Live agent'
  return 'Bot'
}

function messageSourceLabel(origin: string | null | undefined, sender: string | null | undefined): string {
  const resolved = (origin || '').trim().toLowerCase()
  if (resolved === 'admin') return 'Live agent'
  if (resolved === 'system') return 'System'
  if (resolved === 'bot') return 'Bot'
  if (resolved === 'user' || sender === 'user') return 'Customer'
  return sender || 'Message'
}

export function ConversationsPage({ apiKey, presence }: ConversationsPageProps) {
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [emailInput, setEmailInput] = useState('')
  const [fromInput, setFromInput] = useState('')
  const [toInput, setToInput] = useState('')
  const [handoffStatusInput, setHandoffStatusInput] = useState<'all' | 'bot' | 'pending_agent' | 'agent_active'>('all')

  const [filters, setFilters] = useState({
    q: '',
    userEmail: '',
    fromDate: '',
    toDate: '',
    handoffStatus: 'all' as 'all' | 'bot' | 'pending_agent' | 'agent_active',
  })

  const conversationsQuery = useQuery({
    queryKey: ['admin-conversations', apiKey, page, filters, presence.conversationEventsVersion],
    queryFn: () =>
      fetchAdminConversations(apiKey, {
        page,
        limit: PAGE_SIZE,
        q: filters.q,
        userEmail: filters.userEmail,
        fromDate: filters.fromDate ? `${filters.fromDate}T00:00:00Z` : '',
        toDate: filters.toDate ? `${filters.toDate}T23:59:59Z` : '',
        handoffStatus: filters.handoffStatus,
      }),
  })

  const statsQuery = useQuery({
    queryKey: ['admin-stats', apiKey],
    queryFn: () => fetchAdminStats(apiKey),
  })

  const data = conversationsQuery.data
  const onlineUsersNow = presence.isConnected
    ? presence.onlineUsersCount
    : (statsQuery.data?.online_users_current ?? 0)

  const pageInfo = useMemo(() => {
    const totalPages = data?.total_pages ?? 0
    return {
      totalPages,
      hasPrev: page > 1,
      hasNext: totalPages > 0 && page < totalPages,
    }
  }, [data?.total_pages, page])

  const groupedConversations = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string
        displayName: string
        email: string | null
        moderationLabel: string | null
        isOnline: boolean
        lastSeenAt: string | null
        openTicketCount: number
        pendingHandoffCount: number
        sessions: NonNullable<typeof data>['items']
      }
    >()

    ;(data?.items || []).forEach((item) => {
      const userKey = item.user.id != null
        ? `id:${item.user.id}`
        : item.user.email
          ? `email:${item.user.email.toLowerCase()}`
          : `session:${item.session_id}`

      const displayName = deriveDisplayName(item.user.email, item.user.full_name)
      const livePresence = presence.getPresenceForUser(item.user)
      const isOnline = livePresence?.is_online ?? item.is_online
      const lastSeenAt = livePresence?.last_seen_at ?? item.last_seen_at

      const existing = groups.get(userKey)
      if (!existing) {
        groups.set(userKey, {
          key: userKey,
          displayName,
          email: item.user.email,
          moderationLabel: item.user.moderation_label || null,
          isOnline,
          lastSeenAt,
          openTicketCount: item.open_ticket_count || 0,
          pendingHandoffCount: item.handoff.status === 'pending_agent' ? 1 : 0,
          sessions: [item],
        })
        return
      }

      existing.sessions.push(item)
      existing.isOnline = existing.isOnline || isOnline
      existing.openTicketCount += item.open_ticket_count || 0
      existing.pendingHandoffCount += item.handoff.status === 'pending_agent' ? 1 : 0
      if (!existing.lastSeenAt || (lastSeenAt && new Date(lastSeenAt) > new Date(existing.lastSeenAt))) {
        existing.lastSeenAt = lastSeenAt
      }
    })

    return Array.from(groups.values())
      .map((group) => ({
        ...group,
        sessions: [...group.sessions].sort((a, b) => {
          const priority = { pending_agent: 0, agent_active: 1, bot: 2 } as const
          const aPriority = priority[a.handoff.status]
          const bPriority = priority[b.handoff.status]
          if (aPriority !== bPriority) {
            return aPriority - bPriority
          }
          return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
        }),
      }))
      .sort((a, b) => {
        if (a.pendingHandoffCount !== b.pendingHandoffCount) {
          return b.pendingHandoffCount - a.pendingHandoffCount
        }
        return new Date(b.sessions[0]?.created_at || 0).getTime() - new Date(a.sessions[0]?.created_at || 0).getTime()
      })
  }, [data?.items, presence])

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setShowFilters(false)
    setPage(1)
      setFilters({
        q: searchInput.trim(),
        userEmail: emailInput.trim(),
        fromDate: fromInput,
        toDate: toInput,
        handoffStatus: handoffStatusInput,
      })
  }

  function clearFilters() {
    setPage(1)
    setSearchInput('')
    setEmailInput('')
    setFromInput('')
    setToInput('')
    setHandoffStatusInput('all')
    setFilters({ q: '', userEmail: '', fromDate: '', toDate: '', handoffStatus: 'all' })
  }

  return (
    <section className="space-y-4">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="m-0 text-2xl font-semibold text-[#202223]">Inbox</h1>
          <p className="m-0 mt-1 text-sm text-[#6D7175]">Review and manage customer chat sessions.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded border border-[#C9CCCF] bg-white px-3 py-2 text-sm font-medium text-[#202223] shadow-sm">
            {data?.total ?? 0} conversations
          </div>
          <div className="rounded border border-[#C9CCCF] bg-white px-3 py-2 text-sm font-medium text-[#202223] shadow-sm">
            {onlineUsersNow} online
          </div>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <article className="rounded-xl border border-[#E1E3E5] bg-white p-3 shadow-sm">
          <div className="flex items-center gap-1.5">
            <UsersIcon className="h-3.5 w-3.5 text-[#6D7175]" />
            <p className="m-0 text-xs font-medium text-[#6D7175]">Users</p>
          </div>
          <p className="m-0 mt-1 text-xl font-semibold text-[#202223]">{statsQuery.data?.total_users ?? '-'}</p>
        </article>
        <article className="rounded-xl border border-[#E1E3E5] bg-white p-3 shadow-sm">
          <div className="flex items-center gap-1.5">
            <InboxStackIcon className="h-3.5 w-3.5 text-[#6D7175]" />
            <p className="m-0 text-xs font-medium text-[#6D7175]">Sessions</p>
          </div>
          <p className="m-0 mt-1 text-xl font-semibold text-[#202223]">{statsQuery.data?.total_sessions ?? '-'}</p>
        </article>
        <article className="rounded-xl border border-[#E1E3E5] bg-white p-3 shadow-sm">
          <div className="flex items-center gap-1.5">
            <ChatBubbleLeftEllipsisIcon className="h-3.5 w-3.5 text-[#6D7175]" />
            <p className="m-0 text-xs font-medium text-[#6D7175]">Messages</p>
          </div>
          <p className="m-0 mt-1 text-xl font-semibold text-[#202223]">{statsQuery.data?.total_messages ?? '-'}</p>
        </article>
        <article className="rounded-xl border border-[#E1E3E5] bg-white p-3 shadow-sm">
          <div className="flex items-center gap-1.5">
            <CalendarDaysIcon className="h-3.5 w-3.5 text-[#6D7175]" />
            <p className="m-0 text-xs font-medium text-[#6D7175]">Today</p>
          </div>
          <p className="m-0 mt-1 text-xl font-semibold text-[#202223]">{statsQuery.data?.messages_today ?? '-'}</p>
        </article>
      </div>

      <form className="rounded-xl border border-[#E1E3E5] bg-white p-2.5 shadow-sm" onSubmit={applyFilters}>
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="Search conversations" placeholder="Search conversations…" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} className={`${inputClass} !w-auto min-w-[140px] flex-1`} />
          <button type="button" aria-expanded={showFilters} aria-controls="inbox-filters" className={`${secondaryButtonClass} !px-3`} onClick={() => setShowFilters(!showFilters)}>
            <FunnelIcon className="mr-1.5 h-4 w-4" />Filters
            {[filters.userEmail, filters.fromDate, filters.toDate, filters.handoffStatus !== 'all'].filter(Boolean).length > 0 ? <span className="ml-1.5 rounded-full bg-[#E3F1DF] px-1.5 text-xs text-[#005B3E]">{[filters.userEmail, filters.fromDate, filters.toDate, filters.handoffStatus !== 'all'].filter(Boolean).length}</span> : null}
          </button>
          <button type="submit" className={`${primaryButtonClass} !px-3`}>Apply</button>
          {filters.q || filters.userEmail || filters.fromDate || filters.toDate || filters.handoffStatus !== 'all' ? <button type="button" className="px-1 text-xs text-[#6D7175] underline" onClick={clearFilters}>Reset</button> : null}
        </div>
        <div id="inbox-filters" hidden={!showFilters}>
        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#E1E3E5] pt-3 sm:grid-cols-6 lg:grid-cols-12">
          <label className="col-span-2 min-w-0 space-y-1.5 text-xs font-medium text-[#4A5560] sm:col-span-3 lg:col-span-3">
            <span>Customer email</span>
            <input placeholder="Search by email address" value={emailInput} onChange={(event) => setEmailInput(event.target.value)} className={inputClass} />
          </label>
          <label className="col-span-2 min-w-0 space-y-1.5 text-xs font-medium text-[#4A5560] sm:col-span-2 lg:col-span-3">
            <span>Chat status</span>
            <select value={handoffStatusInput} onChange={(event) => setHandoffStatusInput(event.target.value as 'all' | 'bot' | 'pending_agent' | 'agent_active')} className={inputClass}>
              <option value="all">All statuses</option><option value="pending_agent">Awaiting agent</option><option value="agent_active">Live agent</option><option value="bot">Bot only</option>
            </select>
          </label>
          <label className="min-w-0 space-y-1.5 text-xs font-medium text-[#4A5560] sm:col-span-2 lg:col-span-3">
            <span>Created from</span>
            <input type="date" value={fromInput} max={toInput || undefined} onChange={(event) => setFromInput(event.target.value)} className={inputClass} />
          </label>
          <label className="min-w-0 space-y-1.5 text-xs font-medium text-[#4A5560] sm:col-span-2 lg:col-span-3">
            <span>Created to</span>
            <input type="date" value={toInput} min={fromInput || undefined} onChange={(event) => setToInput(event.target.value)} className={inputClass} />
          </label>
        </div>
        </div>
      </form>

      {conversationsQuery.isError ? (
        <div className="flex items-start gap-2 rounded border border-[#E4B4B4] bg-[#FFF5F5] px-3 py-2.5 text-sm text-[#8A1F1F]">
          <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{(conversationsQuery.error as Error).message}</span>
        </div>
      ) : null}

      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="m-0 text-base font-semibold text-[#202223]">Conversations</h2>
          <span className="text-xs text-[#6D7175]">{data?.total ?? 0} matching sessions</span>
        </div>

        <div className="space-y-4">
          {conversationsQuery.isLoading
            ? Array.from({ length: 6 }).map((_, index) => (
              <div key={`loading-${index}`} className="animate-pulse px-4 py-4">
                <div className="h-3 w-1/4 rounded bg-[#E1E3E5]" />
                <div className="mt-2 h-3 w-1/2 rounded bg-[#E1E3E5]" />
              </div>
            ))
            : null}

          {!conversationsQuery.isLoading && (data?.items?.length || 0) === 0 ? (
            <div className="px-4 py-10 text-center">
              <InboxIcon className="mx-auto h-8 w-8 text-[#C9CCCF]" />
              <p className="m-0 mt-2 text-sm font-medium text-[#202223]">No conversations found</p>
              <p className="m-0 mt-1 text-sm text-[#6D7175]">Try adjusting the filters above.</p>
            </div>
          ) : null}

          {groupedConversations.map((group) => (
            <div key={group.key} className="overflow-hidden rounded-xl border border-[#D2D5D8] bg-white shadow-sm">
              <div className="grid grid-cols-[auto_1fr] items-center gap-3 border-b border-[#E1E3E5] bg-[#F6F8F7] px-4 py-3 sm:grid-cols-[auto_1fr_auto]">
                <div className="mt-0.5 grid h-9 w-9 place-items-center rounded-full bg-[#E3F1DF] text-xs font-semibold text-[#005B3E]">
                  {initialsFromName(group.displayName)}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="m-0 truncate text-sm font-semibold text-[#202223]">{group.displayName}</p>
                    <span className="rounded-full bg-[#EEF2F6] px-2 py-0.5 text-[11px] font-medium text-[#4A5560]">
                      {group.sessions.length} {group.sessions.length === 1 ? 'session' : 'sessions'}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        group.isOnline
                          ? 'bg-[#E3F1DF] text-[#005B3E]'
                          : 'bg-[#F1F2F3] text-[#6D7175]'
                      }`}
                    >
                      {group.isOnline ? 'Online' : 'Offline'}
                    </span>
                    {group.openTicketCount > 0 ? (
                      <span className="rounded-full bg-[#FFF1F0] px-2 py-0.5 text-[11px] font-medium text-[#A0151A]">
                        {group.openTicketCount} open ticket{group.openTicketCount > 1 ? 's' : ''}
                      </span>
                    ) : null}
                    {group.pendingHandoffCount > 0 ? (
                      <span className="rounded-full bg-[#FFF1F0] px-2 py-0.5 text-[11px] font-medium text-[#A0151A]">
                        {group.pendingHandoffCount} awaiting agent
                      </span>
                    ) : null}
                  </div>
                  <p className="m-0 mt-1 break-all text-xs text-[#6D7175]">{group.email || 'No email'}</p>
                  <ModerationLabel label={group.moderationLabel} />
                </div>
                {!group.isOnline ? <p className="col-start-2 m-0 text-xs text-[#6D7175] sm:col-start-auto sm:text-right">{formatLastSeen(group.lastSeenAt)}</p> : null}
              </div>

              <div className="divide-y divide-[#E1E3E5]">
                {group.sessions.map((item) => {
                  const conversationTitle = (item.title || '').trim() || 'Untitled chat'
                  const handoffStatusText = handoffLabel(item.handoff.status)
                  const lastMessageSourceText = item.last_message?.sender
                    ? messageSourceLabel(item.last_message.origin, item.last_message.sender)
                    : null
                  return (
                    <Link
                      key={item.session_id}
                      to={`/conversations/${encodeURIComponent(item.session_id)}`}
                      className="group block px-4 py-4 no-underline transition hover:bg-[#F2F7F5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#008060]"
                    >
                      <div className="grid grid-cols-1 items-start gap-2 sm:grid-cols-[1fr_auto] sm:gap-3">
                        <div className="min-w-0">
                          <p className="m-0 break-words text-sm font-semibold leading-relaxed text-[#202223] group-hover:text-[#006E52]">{conversationTitle}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="rounded-full bg-[#F2F7F5] px-2 py-0.5 text-[11px] font-medium text-[#005B3E]">
                              {item.message_count} {item.message_count === 1 ? 'message' : 'messages'}
                            </span>
                            {(item.open_ticket_count || 0) > 0 ? (
                              <span className="rounded-full bg-[#FFF1F0] px-2 py-0.5 text-[11px] font-medium text-[#A0151A]">
                                {(item.open_ticket_count || 0)} open ticket{(item.open_ticket_count || 0) > 1 ? 's' : ''}
                              </span>
                            ) : null}
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${handoffBadgeClass(item.handoff.status)}`}>
                              {handoffStatusText}
                            </span>

                          </div>
                          <p className="m-0 mt-2 line-clamp-2 break-words text-sm leading-relaxed text-[#6D7175]">
                            {lastMessageSourceText ? <span className="font-medium text-[#4A5560]">{lastMessageSourceText}: </span> : null}
                            {item.last_message?.content || 'No messages yet.'}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-[#6D7175] sm:flex-col sm:items-end sm:gap-1">
                          <p className="m-0 whitespace-nowrap">{formatLocalDate(item.last_message?.created_at || item.created_at)}</p>
                          <p className="m-0 whitespace-nowrap">{formatLocalTime(item.last_message?.created_at || item.created_at)}</p>
                          <span className="font-medium text-[#006E52] sm:mt-2">Open chat →</span>
                        </div>
                      </div>
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <footer className="flex flex-col items-center justify-between gap-2 rounded-xl border border-[#E1E3E5] bg-white p-3 shadow-sm sm:flex-row">
        <p className="m-0 text-sm text-[#6D7175]">
          Page {page} of {pageInfo.totalPages || 1}
        </p>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <button
            type="button"
            onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            disabled={!pageInfo.hasPrev}
            className={`${secondaryButtonClass} flex-1 sm:flex-none`}
          >
            <ChevronLeftIcon className="-ml-0.5 mr-1 h-4 w-4" />
            Previous
          </button>
          <button
            type="button"
            onClick={() => setPage((prev) => prev + 1)}
            disabled={!pageInfo.hasNext}
            className={`${secondaryButtonClass} flex-1 sm:flex-none`}
          >
            Next
            <ChevronRightIcon className="-mr-0.5 ml-1 h-4 w-4" />
          </button>
        </div>
      </footer>
    </section>
  )
}
