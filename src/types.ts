export type AdminUser = {
  moderation_label?: string | null
  id: number | null
  full_name: string | null
  username: string | null
  email: string | null
  phone: string | null
}

export type LastMessage = {
  sender: string
  origin?: string | null
  content: string
  created_at: string | null
}

export type HandoffState = {
  status: 'bot' | 'pending_agent' | 'agent_active'
  bot_paused: boolean
  reason: string | null
  requested_at: string | null
  started_at: string | null
  ended_at: string | null
}

export type AdminConversation = {
  session_id: string
  title: string | null
  created_at: string | null
  user: AdminUser
  is_online: boolean
  last_seen_at: string | null
  handoff: HandoffState
  message_count: number
  open_ticket_count?: number
  last_message: LastMessage | null
}

export type AdminConversationsResponse = {
  page: number
  limit: number
  total: number
  total_pages: number
  items: AdminConversation[]
}

export type AdminUserListItem = {
  user: AdminUser
  is_online: boolean
  last_seen_at: string | null
  latest_session_at: string | null
  session_count: number
  open_ticket_count: number
  latest_session: {
    session_id: string
    title: string | null
    created_at: string | null
    handoff: HandoffState
  } | null
}

export type AdminUsersResponse = {
  page: number
  limit: number
  total: number
  total_pages: number
  items: AdminUserListItem[]
}

export type AdminAttachment = {
  id: number
  type: string
  url: string
  original_filename: string | null
  stored_name: string | null
  mime_type: string | null
  size_bytes: number | null
  created_at: string | null
}

export type AdminMessage = {
  offline_email_status?: 'queued' | 'sent' | 'failed'
  handoff_event?: 'ai_failure' | 'customer_request' | 'ended'
  failure_detail?: string
  id: number
  sender: string
  origin?: 'user' | 'bot' | 'admin' | 'system' | null
  content: string
  created_at: string | null
  attachments: AdminAttachment[]
  tickets?: Array<{
    id: number
    ticket_key: string
    status: string
    subject: string | null
    message_id: number | null
    created_at: string | null
  }>
}

export type AdminConversationThreadResponse = {
  session: {
    session_id: string
    title: string | null
    created_at: string | null
    open_ticket_count?: number
    user: AdminUser
    is_online: boolean
    last_seen_at: string | null
    handoff: HandoffState
  }
  messages: AdminMessage[]
  tickets?: Array<{
    id: number
    ticket_key: string
    status: string
    subject: string | null
    message_id: number | null
    created_at: string | null
  }>
}

export type AdminStats = {
  support_7d?: {
    handoffs: number
    answered: number
    ai_failures: number
    median_first_reply_seconds: number | null
  }
  total_users: number
  total_sessions: number
  total_messages: number
  messages_today: number
  active_users_last_7_days: number
  online_users_current: number
  open_tickets_current?: number
}

export type AdminTicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed'

export type AdminTicket = {
  id: number
  ticket_key: string
  category: string
  subject: string | null
  description: string | null
  status: AdminTicketStatus
  priority: string
  admin_note: string | null
  email_sent_at: string | null
  created_at: string | null
  updated_at: string | null
  user: AdminUser
  session: {
    id: number
    session_id: string
    title: string | null
  } | null
  message: {
    id: number
    sender: string
    content: string
    created_at: string | null
  } | null
  attachment: AdminAttachment | null
}

export type AdminTicketsResponse = {
  page: number
  limit: number
  total: number
  total_pages: number
  items: AdminTicket[]
}

export type AdminBlock = {
  identity_key: string
  type: 'email' | 'ip'
  value: string
  label: 'marketing_spam' | 'manual_block'
  reason: string
  evidence: string
  created_at: string | null
}

export type AdminBlocksResponse = {
  items: AdminBlock[]
  page: number
  limit: number
  total: number
  total_pages: number
}
