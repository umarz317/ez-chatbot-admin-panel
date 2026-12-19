import { useQuery } from '@tanstack/react-query'
import { fetchAdminConversations } from './api/client'
import type { AdminConversation } from './types'
import { parseApiDate } from './utils/datetime'

export const emptyFilters = { q: '', userEmail: '', fromDate: '', toDate: '' }

// The December recovery recorded one transfer timestamp for eight failed chats.
// Match by original creation time so the admin bundle contains no session IDs.
// The widget saved three of the failed exchanges only on the next attempt.
const firstFailures: Record<string, string> = {
  '2026-12-04T15:00:35.600902': '2026-12-04T15:00:37.248Z',
  '2026-12-04T18:17:40.024287': '2026-12-04T18:17:41.324Z',
  '2026-12-08T15:08:18.996231': '2026-12-08T15:07:02.699Z',
  '2026-12-12T00:56:33.611851': '2026-12-12T00:56:35.281Z',
  '2026-12-12T00:57:46.027432': '2026-12-12T00:57:46.993Z',
  '2026-12-14T16:39:22.605595': '2026-12-14T16:38:01.280Z',
  '2026-12-14T17:59:15.321309': '2026-12-14T17:58:15.077Z',
  '2026-12-16T01:49:18.836231': '2026-12-16T01:49:20.632Z',
}

export function recoveredFailureAt(chat: Pick<AdminConversation, 'created_at' | 'handoff'>) {
  if (chat.handoff.requested_at !== '2026-12-19T11:03:51.064830' || !chat.created_at) return null
  return firstFailures[chat.created_at] ?? null
}

export function waitStart(chat: AdminConversation) {
  return parseApiDate(recoveredFailureAt(chat) || chat.handoff.requested_at || chat.created_at)?.getTime() ?? 0
}

export function isSpam(chat: AdminConversation) {
  return chat.user.moderation_label === 'marketing_spam'
}

async function fetchGroup(apiKey: string, filters: typeof emptyFilters, spam: boolean) {
  const chats: AdminConversation[] = []
  for (let page = 1; ; page++) {
    const result = await fetchAdminConversations(apiKey, {
      ...filters, page, limit: 100, handoffStatus: spam ? 'all' : 'pending_agent', spam: spam ? 'only' : 'exclude',
    })
    chats.push(...result.items.filter(chat => isSpam(chat) === spam))
    if (page >= result.total_pages) break
  }
  // The API orders by creation date. Only Waiting uses the time of the handoff.
  return spam ? chats : chats.sort((a, b) => waitStart(a) - waitStart(b))
}

export function useWaitingQueue(apiKey: string, filters = emptyFilters) {
  return useQuery({
    queryKey: ['admin-conversations', apiKey, 'waiting', filters],
    queryFn: () => fetchGroup(apiKey, filters, false),
    refetchInterval: 60_000,
  })
}

export function useSpamChats(apiKey: string, filters: typeof emptyFilters, enabled: boolean) {
  return useQuery({
    queryKey: ['admin-conversations', apiKey, 'spam', filters],
    queryFn: () => fetchGroup(apiKey, filters, true),
    enabled,
    refetchInterval: 60_000,
  })
}

export function unreadActivity(handoff: AdminConversation['handoff'], message: AdminConversation['last_message']) {
  if (handoff.status === 'bot') return 0
  const requested = handoff.status === 'pending_agent' ? parseApiDate(handoff.requested_at) : null
  const incoming = message?.sender === 'user' ? parseApiDate(message.created_at) : null
  return Math.max(requested?.getTime() ?? 0, incoming?.getTime() ?? 0)
}
