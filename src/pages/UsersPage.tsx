import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChevronRightIcon, EnvelopeIcon, LifebuoyIcon, PhoneIcon, ShieldExclamationIcon, TrashIcon,
} from '@heroicons/react/24/outline'

import { ListSearch, ListState, Pagination, RecordDialog, SplitView } from '../components/RecordList'
import { ModerationLabel } from '../components/ModerationLabel'
import { useListNavigation } from '../useListNavigation'
import type { AdminConversation, AdminUserListItem } from '../types'
import { deleteAdminUser, fetchAdminConversations, fetchAdminStats, fetchAdminUsers } from '../api/client'
import type { AdminPresenceState } from '../presence/useAdminPresence'
import { formatLocalDate, formatLocalDateTime, formatLocalLastSeen } from '../utils/datetime'

type UsersPageProps = {
  apiKey: string
  presence: AdminPresenceState
}

const PAGE_SIZE = 20

function displayUserName(email: string | null, name: string | null): string {
  return name || email || 'Unknown user'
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

function handoffLabel(status: 'bot' | 'pending_agent' | 'agent_active'): string {
  if (status === 'pending_agent') return 'Awaiting agent'
  if (status === 'agent_active') return 'Live agent'
  return 'Bot'
}

function handoffBadgeClass(status: 'bot' | 'pending_agent' | 'agent_active'): string {
  if (status === 'pending_agent') return 'bg-[#FFF0D6] text-[#85470B]'
  if (status === 'agent_active') return 'bg-[#E0EFEA] text-[#005B45]'
  return 'bg-[#EEF2F6] text-[#4A5560]'
}

export function UsersPage({ apiKey, presence }: UsersPageProps) {
  const queryClient = useQueryClient()
  const { search, queryText, page, setPage, selectedId, select, filter } = useListNavigation('user')
  const [candidate, setCandidate] = useState<AdminUserListItem | null>(null)
  const users = useQuery({
    queryKey: ['admin-users', apiKey, page, queryText],
    queryFn: () => fetchAdminUsers(apiKey, { page, limit: PAGE_SIZE, q: queryText }),
  })
  const stats = useQuery({
    queryKey: ['admin-stats', apiKey],
    queryFn: () => fetchAdminStats(apiKey),
  })
  const online = presence.isConnected ? presence.onlineUsersCount : stats.data?.online_users_current
  const items = users.data?.items || []
  const selected = selectedId ? items.find(item => item.user.id === selectedId) : items[0]
  const user = selected?.user
  const email = user?.email || ''
  const live = presence.getPresenceForUser(user)
  const sessions = useQuery({
    queryKey: ['admin-user-sessions', apiKey, user?.id, email],
    enabled: Boolean(email && selected?.session_count),
    queryFn: async () => {
      // The API matches partial emails. Only show conversations owned by this user.
      const chats: AdminConversation[] = []
      for (let current = 1; ; current++) {
        const result = await fetchAdminConversations(apiKey, {
          page: current, limit: 100, q: '', userEmail: email, fromDate: '', toDate: '', handoffStatus: 'all',
        })
        chats.push(...result.items.filter(chat => chat.user.id === user?.id))
        if (current >= result.total_pages) return chats
      }
    },
  })
  const remove = useMutation({
    mutationFn: (id: number) => deleteAdminUser(apiKey, id),
    onSuccess: () => {
      setCandidate(null)
      if (items.length === 1 && page > 1) setPage(page - 1)
      else select(null)
      for (const key of ['admin-users', 'admin-user-sessions', 'admin-conversations', 'admin-conversation-thread', 'admin-stats', 'admin-tickets', 'admin-ticket-detail']) {
        queryClient.invalidateQueries({ queryKey: [key, apiKey] })
      }
    },
  })

  const list = (
    <>
      <header className="shrink-0 space-y-3 border-b border-[#DDE3E1] p-4">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight">Users</h1>
          <span className="text-sm tabular-nums text-[#626D6A]">{users.data?.total}</span>
          <span className="ml-auto flex items-center gap-1.5 text-xs text-[#52645E]">
            <span className="h-2 w-2 rounded-full bg-[#008060]" />{online ?? '–'} online
          </span>
        </div>
        <ListSearch label="Search name, email or phone" value={search} onChange={q => filter({ q })} />
      </header>
      <div key={page + queryText} className="min-h-0 flex-1 divide-y divide-[#E1E3E5] overflow-y-auto">
        <ListState query={users} empty={!items.length ? 'No users found' : undefined} />
        {items.map(item => {
          const name = displayUserName(item.user.email, item.user.full_name)
          const current = presence.getPresenceForUser(item.user)
          const isOnline = current?.is_online ?? item.is_online
          const lastSeen = current?.last_seen_at ?? item.last_seen_at
          return (
            <button key={item.user.id} aria-current={item === selected ? 'true' : undefined} onClick={() => select(item.user.id)}
              className="flex w-full gap-3 px-4 py-3.5 text-left hover:bg-[#F7F9F8] md:aria-[current=true]:bg-[#E8F6F1] md:aria-[current=true]:shadow-[inset_3px_0_#008060]">
              <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#E0EFEA] text-sm font-semibold text-[#005B45]">
                {initialsFromName(name)}
                {isOnline && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-[#009B75]" />}
              </span>
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold">{name}</span>
                  <span title={formatLocalLastSeen(lastSeen)} className={`shrink-0 text-xs ${isOnline ? 'font-medium text-[#006E52]' : 'text-[#626D6A]'}`}>
                    {isOnline ? 'Online' : lastSeen ? formatLocalDate(lastSeen) : 'Offline'}
                  </span>
                </span>
                {item.user.email && name !== item.user.email && <span className="block truncate text-xs text-[#52645E]">{item.user.email}</span>}
                <span className="flex flex-wrap items-center gap-2 text-xs text-[#626D6A]">
                  {item.session_count} {item.session_count === 1 ? 'chat' : 'chats'}
                  {item.open_ticket_count > 0 && <span className="font-medium text-[#99510A]">{item.open_ticket_count} open {item.open_ticket_count === 1 ? 'ticket' : 'tickets'}</span>}
                  <ModerationLabel label={item.user.moderation_label} />
                </span>
              </span>
            </button>
          )
        })}
      </div>
      <Pagination page={page} pages={users.data?.total_pages || 1} onChange={setPage} />
    </>
  )

  return (
    <SplitView selected={!!selectedId} list={list} title="Users" onBack={() => select(null)}>
      {!selected && <ListState query={users} empty={selectedId ? 'User unavailable' : 'No user selected'} />}
      {selected && user && (
        <div key={user.id} className="min-h-0 flex-1 overflow-y-auto">
          <header className="space-y-3 border-b border-[#DDE3E1] bg-white p-4 md:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="min-w-0 break-words text-xl font-semibold">{displayUserName(email, user.full_name)}</h2>
              <ModerationLabel label={user.moderation_label} />
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-[#006E52]">
              {email && <a href={'mailto:' + email} className="flex min-w-0 items-center gap-2 break-all hover:underline">
                <EnvelopeIcon className="h-4 w-4 shrink-0" />{email}
              </a>}
              {user.phone && <a href={'tel:' + user.phone} className="flex items-center gap-2 hover:underline"><PhoneIcon className="h-4 w-4" />{user.phone}</a>}
              {user.username && <span className="break-all text-[#626D6A]">@{user.username}</span>}
            </div>
            <p className="text-xs text-[#52645E]">
              {(live?.is_online ?? selected.is_online) ? 'Online now' : formatLocalLastSeen(live?.last_seen_at ?? selected.last_seen_at)}
            </p>
            {email && (
              <div className="flex flex-wrap gap-2 pt-1">
                <Link to={'/tickets?' + new URLSearchParams({ q: email })}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9CCCF] px-3 py-2 text-sm font-medium hover:bg-[#F2F7F5]">
                  <LifebuoyIcon className="h-4 w-4" /> Tickets
                  {selected.open_ticket_count > 0 && <span className="text-xs text-[#99510A]">{selected.open_ticket_count} open</span>}
                </Link>
                <Link to={'/blocks?' + new URLSearchParams({ q: email, email })}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9CCCF] px-3 py-2 text-sm font-medium hover:bg-[#F2F7F5]">
                  <ShieldExclamationIcon className="h-4 w-4" /> Manage blocks
                </Link>
              </div>
            )}
          </header>
          <section className="p-4 md:p-6">
            <h3 className="mb-3 text-sm font-semibold">Conversations <span className="ml-1 font-normal text-[#626D6A]">{selected.session_count}</span></h3>
            <div className="divide-y divide-[#E1E3E5] overflow-hidden rounded-xl border border-[#DDE3E1] bg-white">
              {email && selected.session_count ? <ListState query={sessions} empty={sessions.data?.length ? undefined : 'No conversations'} />
                : <p className="p-5 text-sm text-[#626D6A]">No conversations</p>}
              {sessions.data?.map(chat => (
                <Link key={chat.session_id} to={'/conversations/' + encodeURIComponent(chat.session_id)}
                  className="flex items-center gap-2 px-4 py-3 hover:bg-[#F2F7F5]">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium">{chat.title || 'Untitled chat'}</span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${handoffBadgeClass(chat.handoff.status)}`}>{handoffLabel(chat.handoff.status)}</span>
                    </div>
                    {chat.last_message && <p className="truncate text-sm text-[#52645E]">{chat.last_message.content}</p>}
                    <p className="text-xs text-[#626D6A]">{formatLocalDateTime(chat.last_message?.created_at || chat.created_at)} · {chat.message_count} {chat.message_count === 1 ? 'message' : 'messages'}</p>
                  </div>
                  <ChevronRightIcon className="h-4 w-4 shrink-0 text-[#68726F]" />
                </Link>
              ))}
            </div>
            {user.id !== null && <button onClick={() => { remove.reset(); setCandidate(selected) }}
              className="mt-6 inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm text-[#A0151A] hover:bg-[#FFF1F0]">
              <TrashIcon className="h-4 w-4" /> Delete user
            </button>}
          </section>
        </div>
      )}
      {candidate && (
        <RecordDialog title="Delete user?" pending={remove.isPending} onClose={() => setCandidate(null)}>
          <p className="break-words text-sm">Permanently delete <strong>{candidate.user.email || candidate.user.full_name}</strong> and all their conversations, messages, tickets and discount codes?</p>
          {remove.error && <p role="alert" className="mt-3 text-sm text-[#A0151A]">{remove.error.message}</p>}
          <div className="mt-5 flex justify-end gap-3 text-sm font-medium">
            <button disabled={remove.isPending} onClick={() => setCandidate(null)}>Cancel</button>
            <button disabled={remove.isPending} className="rounded-lg bg-[#B42318] px-4 py-2 text-white hover:bg-[#941B12]"
              onClick={() => remove.mutate(candidate.user.id!)}>
              {remove.isPending ? 'Deleting…' : 'Delete user'}
            </button>
          </div>
        </RecordDialog>
      )}
    </SplitView>
  )
}
