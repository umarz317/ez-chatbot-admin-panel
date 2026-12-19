import { BlockDialog } from '../components/BlockDialog'
import { RecordDialog } from '../components/RecordList'
import { ImagePreview } from '../components/ImagePreview'
import { QuickReplies } from '../components/QuickReplies'
import { ModalBackdrop } from '../components/ModalBackdrop'
import { ModerationLabel } from '../components/ModerationLabel'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { fetchAdminBlocks, fetchConversationMessages, createAdminMessage, editAdminMessage, deleteAdminMessage, deleteAdminConversation, updateAdminConversationTitle, updateAdminConversationHandoff } from '../api/client'
import type { AdminPresenceState } from '../presence/useAdminPresence'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeftIcon,
  ArrowUturnLeftIcon,
  PhoneIcon,
  CalendarIcon,
  FingerPrintIcon,
  ClockIcon,
  PaperClipIcon,
  ExclamationTriangleIcon,
  ChatBubbleLeftRightIcon,
  PencilSquareIcon,
  TrashIcon,
  PaperAirplaneIcon,
  LifebuoyIcon,
  InformationCircleIcon,
  NoSymbolIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkBreaks from 'remark-breaks'
import { recoveredFailureAt, unreadActivity } from '../useWaitingQueue'
import { resolveAttachmentUrl } from '../utils/attachments'
import type { AdminConversationThreadResponse } from '../types'
import { formatLocalDate, formatLocalDateTime, formatLocalLastSeen } from '../utils/datetime'

type ConversationDetailPageProps = {
  apiKey: string
  presence: AdminPresenceState
  onRead: (key: string, activity: number) => void
}

function displayUserName(email: string | null, name: string | null): string {
  return name || email || 'Unknown user'
}

function initialsFromName(value: string): string {
  const parts = value
    .split(' ')
    .map((item) => item.trim())
    .filter(Boolean)

  if (parts.length === 0) {
    return 'U'
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

function formatLastSeen(value: string | null): string {
  const formatted = formatLocalLastSeen(value)
  return formatted === 'Offline' ? '-' : formatted.replace(/^Last seen\s+/, '')
}

function handoffBadgeClass(status: 'bot' | 'pending_agent' | 'agent_active'): string {
  if (status === 'pending_agent') return 'bg-[#FFF1F0] text-[#A0151A]'
  if (status === 'agent_active') return 'bg-[#E8F3FF] text-[#0B5CAD]'
  return 'bg-[#EEF2F6] text-[#4A5560]'
}

function handoffLabel(status: 'bot' | 'pending_agent' | 'agent_active'): string {
  if (status === 'pending_agent') return 'Awaiting agent'
  if (status === 'agent_active') return 'Live agent active'
  return 'Bot mode'
}

function messageOriginLabel(origin: string | null | undefined, sender: string): string {
  const resolved = (origin || '').trim().toLowerCase()
  if (resolved === 'admin') return 'Live agent'
  if (resolved === 'system') return 'System'
  if (resolved === 'bot') return 'Bot'
  if (resolved === 'user' || sender === 'user') return 'Customer'
  return sender === 'assistant' ? 'Assistant' : 'Customer'
}

function isImageAttachment(attachment: {
  mime_type: string | null
  original_filename: string | null
  stored_name: string | null
  url: string
}): boolean {
  const mime = (attachment.mime_type || '').toLowerCase()
  if (mime.startsWith('image/')) {
    return true
  }
  const name = (
    attachment.original_filename
    || attachment.stored_name
    || attachment.url
    || ''
  ).toLowerCase()
  return /\.(png|jpe?g|gif|webp|bmp|svg|avif|heic|heif)$/.test(name)
}

function normalizeText(value: string | null | undefined): string {
  return (value || '').trim().toLowerCase()
}

function shouldHideAttachmentFilenameCaption(message: {
  content: string
  attachments: Array<{
    original_filename: string | null
    stored_name: string | null
    url: string
  }>
}): boolean {
  if (!message.attachments.length) {
    return false
  }
  const content = normalizeText(message.content)
  if (!content) {
    return true
  }

  const candidates = new Set<string>()
  message.attachments.forEach((attachment) => {
    const original = normalizeText(attachment.original_filename)
    const stored = normalizeText(attachment.stored_name)
    const basename = normalizeText(attachment.url.split('/').pop() || '')
    if (original) candidates.add(original)
    if (stored) candidates.add(stored)
    if (basename) candidates.add(basename)
  })

  return candidates.has(content)
}

function MarkdownMessage({ content }: { content: string }) {
  return (
    <div className="mt-2 break-words text-sm leading-relaxed text-[#202223]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks]}
        components={{
          p: ({ children }) => <p className="m-0">{children}</p>,
          a: ({ href, children }) => (
            <a
              href={href || '#'}
              target="_blank"
              rel="noreferrer"
              className="break-all text-[#006E52] underline"
            >
              {children}
            </a>
          ),
          ul: ({ children }) => <ul className="m-0 list-disc pl-5">{children}</ul>,
          ol: ({ children }) => <ol className="m-0 list-decimal pl-5">{children}</ol>,
          li: ({ children }) => <li className="my-0.5">{children}</li>,
          code: ({ className, children }) => {
            if (className) {
              return <code className={className}>{children}</code>
            }
            return (
              <code className="rounded bg-[#EEF2F6] px-1 py-0.5 font-mono text-[12px] text-[#202223]">
                {children}
              </code>
            )
          },
          pre: ({ children }) => (
            <pre className="my-2 overflow-x-auto rounded-md bg-[#111827] p-3 text-xs text-[#F9FAFB]">
              {children}
            </pre>
          ),
          strong: ({ children }) => <strong className="font-semibold text-[#202223]">{children}</strong>,
        }}
      >
        {content || ''}
      </ReactMarkdown>
    </div>
  )
}

function ChatBlockButton({ apiKey, email }: { apiKey: string; email: string }) {
  const [open, setOpen] = useState(false)
  const blocks = useQuery({
    queryKey: ['admin-blocks', apiKey, 'email', email],
    queryFn: () => fetchAdminBlocks(apiKey, { q: email, type: 'email', page: 1 }),
  })
  const block = blocks.data?.items.find(item => item.identity_key === 'email:' + email)
  const label = block ? 'Unblock' : 'Block'
  const close = () => setOpen(false)

  return (
    <>
      <button type="button" title={blocks.isError ? 'Retry checking block status' : label + ' ' + email}
        disabled={blocks.isPending} onClick={() => blocks.isError ? blocks.refetch() : setOpen(true)}
        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-[#A0151A] hover:bg-[#FFF5F5] disabled:opacity-50">
        <NoSymbolIcon className="h-4 w-4" />
        {blocks.isError ? 'Retry' : label}
      </button>
      {open && <BlockDialog apiKey={apiKey} fixedEmail onClose={close} onSuccess={close}
        initial={block ? { kind: 'remove', block } : {
          kind: 'create', draft: { type: 'email', value: email, label: 'manual_block', reason: '' },
        }} />}
    </>
  )
}

export function ConversationDetailPage({ apiKey, presence, onRead }: ConversationDetailPageProps) {
  const { sessionKey = '' } = useParams<{ sessionKey: string }>()
  const navigate = useNavigate()
  const composer = useRef<HTMLTextAreaElement>(null)
  const threadContainerRef = useRef<HTMLDivElement | null>(null)
  const shouldAutoScrollRef = useRef(true)

  const threadQuery = useQuery({
    queryKey: ['admin-conversation-thread', apiKey, sessionKey],
    queryFn: () => fetchConversationMessages(apiKey, sessionKey),
    enabled: Boolean(sessionKey),
    refetchInterval: presence.isConnected ? false : 60_000,
  })

  const queryClient = useQueryClient()
  const [showDetails, setShowDetails] = useState(false)
  const [confirmReturn, setConfirmReturn] = useState(false)
  const [editingMessageId, setEditingMessageId] = useState<number | null>(null)
  const [editContent, setEditContent] = useState('')
  const [newMessage, setNewMessage] = useState('')
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const [deleteTargetMessageId, setDeleteTargetMessageId] = useState<number | null>(null)
  const [isDeleteSessionModalOpen, setIsDeleteSessionModalOpen] = useState(false)
  const [modalErrorMessage, setModalErrorMessage] = useState<string | null>(null)

  const scrollThreadToBottom = (behavior: ScrollBehavior = 'smooth') => {
    const container = threadContainerRef.current
    if (!container) {
      return
    }
    container.scrollTo({
      top: container.scrollHeight,
      behavior,
    })
  }

  const editMutation = useMutation({
    mutationFn: (params: { messageId: number; content: string }) =>
      editAdminMessage(apiKey, sessionKey, params.messageId, params.content),
    onSuccess: () => {
      setEditingMessageId(null)
      queryClient.invalidateQueries({ queryKey: ['admin-conversation-thread', apiKey, sessionKey] })
      queryClient.invalidateQueries({ queryKey: ['admin-conversations', apiKey] })
    },
    onError: (err: Error) => {
      setModalErrorMessage(`Failed to save edit: ${err.message}`)
    }
  })

  const replyMutation = useMutation({
    mutationFn: (content: string) => createAdminMessage(apiKey, sessionKey, content),
    onSuccess: (result) => {
      setNewMessage('')
      shouldAutoScrollRef.current = true
      queryClient.setQueriesData(
        { queryKey: ['admin-conversation-thread', apiKey, sessionKey] },
        (existing: AdminConversationThreadResponse | undefined) => {
          if (!existing) {
            return existing
          }

          const alreadyPresent = existing.messages.some((message) => message.id === result.message.id)
          if (alreadyPresent) {
            return existing
          }

          return {
            ...existing,
            messages: [...existing.messages, result.message],
          }
        },
      )
      queryClient.invalidateQueries({ queryKey: ['admin-conversation-thread', apiKey, sessionKey] })
      queryClient.invalidateQueries({ queryKey: ['admin-conversations', apiKey] })
    },
    onError: (err: Error) => {
      setModalErrorMessage(`Failed to send message: ${err.message}`)
    }
  })

  const deleteMutation = useMutation({
    mutationFn: (messageId: number) => deleteAdminMessage(apiKey, sessionKey, messageId),
    onSuccess: () => {
      setDeleteTargetMessageId(null)
      queryClient.invalidateQueries({ queryKey: ['admin-conversation-thread', apiKey, sessionKey] })
      queryClient.invalidateQueries({ queryKey: ['admin-conversations', apiKey] })
    },
    onError: (err: Error) => {
      setModalErrorMessage(`Failed to delete message: ${err.message}`)
    }
  })

  const deleteSessionMutation = useMutation({
    mutationFn: () => deleteAdminConversation(apiKey, sessionKey),
    onSuccess: () => {
      setIsDeleteSessionModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['admin-conversations', apiKey] })
      queryClient.invalidateQueries({ queryKey: ['admin-stats', apiKey] })
      navigate('/conversations')
    },
    onError: (err: Error) => {
      setModalErrorMessage(`Failed to delete session: ${err.message}`)
    }
  })

  const updateTitleMutation = useMutation({
    mutationFn: (title: string) => updateAdminConversationTitle(apiKey, sessionKey, title),
    onSuccess: (data) => {
      setIsEditingTitle(false)
      setTitleDraft((data?.session?.title || '').trim())
      queryClient.invalidateQueries({ queryKey: ['admin-conversation-thread', apiKey, sessionKey] })
      queryClient.invalidateQueries({ queryKey: ['admin-conversations', apiKey] })
    },
    onError: (err: Error) => {
      setModalErrorMessage(`Failed to update title: ${err.message}`)
    }
  })

  const handoffMutation = useMutation({
    mutationFn: (action: 'accept' | 'take_over' | 'end') => updateAdminConversationHandoff(apiKey, sessionKey, action),
    onSuccess: ({ session }) => {
      setConfirmReturn(false)
      queryClient.setQueryData<AdminConversationThreadResponse>(['admin-conversation-thread', apiKey, sessionKey],
        thread => thread && { ...thread, session: { ...thread.session, handoff: session.handoff } })
      queryClient.invalidateQueries({ queryKey: ['admin-conversation-thread', apiKey, sessionKey] })
      queryClient.invalidateQueries({ queryKey: ['admin-conversations', apiKey] })
    },
    onError: (err: Error, action) => {
      if (action !== 'end') setModalErrorMessage(`Failed to update handoff: ${err.message}`)
    }
  })

  const session = threadQuery.data?.session
  const handoff = session?.handoff
  const waiting = handoff?.status === 'pending_agent'
  const returning = handoffMutation.isPending && handoffMutation.variables === 'end'
  const messages = threadQuery.data?.messages || []
  const sessionTickets = threadQuery.data?.tickets || []
  const openTicketCount = session?.open_ticket_count || 0
  const userName = displayUserName(session?.user?.email ?? null, session?.user?.full_name ?? null)
  const conversationTitle = (session?.title || '').trim() || 'Untitled chat'
  const livePresence = presence.getPresenceForUser(session?.user)
  const isOnline = livePresence?.is_online ?? session?.is_online ?? false
  const lastSeenAt = livePresence?.last_seen_at ?? session?.last_seen_at ?? null
  const automatic = handoff?.reason === 'Team follow-up'
  const failedAt = session && recoveredFailureAt(session)
  const timelineEvents = [
    {
      key: 'started',
      label: 'Started',
      value: formatLocalDateTime(session?.created_at || null),
    },
    {
      key: 'latest',
      label: 'Latest',
      value: messages.length ? formatLocalDateTime(messages[messages.length - 1].created_at) : '-',
    },
    failedAt ? {
      key: 'failed',
      label: 'First AI failure',
      value: formatLocalDateTime(failedAt),
    } : null,
    handoff?.requested_at ? {
      key: 'requested',
      label: failedAt ? 'Transferred' : 'Requested',
      value: formatLocalDateTime(handoff.requested_at),
    } : null,
    handoff?.started_at ? {
      key: 'accepted',
      label: 'Accepted',
      value: formatLocalDateTime(handoff.started_at),
    } : null,
  ].filter(Boolean) as Array<{
    key: string
    label: string
    value: string
  }>

  const activity = handoff ? unreadActivity(handoff, messages[messages.length - 1]) : 0

  useEffect(() => {
    function readVisibleThread() {
      if (activity && !document.hidden && shouldAutoScrollRef.current) onRead(sessionKey, activity)
    }
    const timer = window.setTimeout(() => {
      if (shouldAutoScrollRef.current) scrollThreadToBottom('auto')
      readVisibleThread()
    }, 0)
    document.addEventListener('visibilitychange', readVisibleThread)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', readVisibleThread)
    }
  }, [messages.length, activity, sessionKey, onRead])

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col bg-[#F6F8F7]">
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[#DDE3E1] bg-white px-3 py-3 md:px-5">
        <Link to="/conversations" aria-label="Back to inbox" className="rounded-lg p-1.5 text-[#006E52] hover:bg-[#F6F6F7] md:hidden">
          <ArrowLeftIcon className="h-5 w-5" />
        </Link>
        {session && handoff && (
          <>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="truncate font-semibold" title={userName}>{userName}</h2>
                <span title={isOnline ? 'Online' : formatLocalLastSeen(lastSeenAt)} className={`h-2 w-2 shrink-0 rounded-full ${isOnline ? 'bg-[#009B75]' : 'bg-[#B3BAB8]'}`} />
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#626D6A]">
                <span role="status" className={`shrink-0 font-medium ${waiting ? 'text-[#99510A]' : handoff.status === 'agent_active' ? 'text-[#006E52]' : ''}`}>
                  {waiting ? 'Waiting' : handoff.status === 'agent_active' ? 'Live agent' : 'Bot'}
                </span>
                <span className="truncate" title={conversationTitle}>
                  · {handoff.status !== 'bot' && automatic && <span className="font-medium text-[#99510A]">AI failure · </span>}
                  {conversationTitle}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2 max-[600px]:order-last max-[600px]:w-full md:max-lg:order-last md:max-lg:w-full">
              {handoff.status !== 'bot' && (
                <button type="button" disabled={handoffMutation.isPending}
                  onClick={() => { handoffMutation.reset(); setConfirmReturn(true) }}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#C9CCCF] px-3 text-sm font-medium hover:bg-[#F6F6F7] disabled:opacity-50">
                  <ArrowUturnLeftIcon className="h-4 w-4" />
                  Return to bot
                </button>
              )}
              {handoff.status !== 'agent_active' && (
                <button type="button" disabled={handoffMutation.isPending}
                  onClick={() => handoffMutation.mutate(waiting ? 'accept' : 'take_over')}
                  className="h-10 flex-1 whitespace-nowrap rounded-lg bg-[#008060] px-3 text-sm font-medium text-white hover:bg-[#006E52] disabled:opacity-50">
                  {handoffMutation.isPending && !returning ? (waiting ? 'Accepting…' : 'Taking over…') : waiting ? 'Accept chat' : 'Take over'}
                </button>
              )}
            </div>
            {session.user.email && (
              <div className="min-[601px]:max-md:border-l min-[601px]:max-md:pl-2 lg:border-l lg:pl-2">
                <ChatBlockButton apiKey={apiKey} email={session.user.email.trim().toLowerCase()} />
              </div>
            )}
            <button title="Chat details" aria-label="Chat details" onClick={() => setShowDetails(true)} className="rounded-lg p-1.5 text-[#52645E] hover:bg-[#F6F6F7]">
              <InformationCircleIcon className="h-6 w-6" />
            </button>
          </>
        )}
      </header>

      {threadQuery.isLoading && !threadQuery.data ? (
        <div className="space-y-2 rounded-xl border border-[#E1E3E5] bg-white shadow-sm p-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={`loading-${index}`} className="h-3 w-full animate-pulse rounded bg-[#E1E3E5]" />
          ))}
        </div>
      ) : null}

      {threadQuery.isError ? (
        <div className="flex items-start gap-2 rounded border border-[#E4B4B4] bg-[#FFF5F5] px-3 py-2.5 text-sm text-[#8A1F1F]">
          <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{(threadQuery.error as Error).message}</span>
        </div>
      ) : null}

      {confirmReturn && handoff && handoff.status !== 'bot' && (
        <RecordDialog title="Return to bot?" pending={returning} onClose={() => setConfirmReturn(false)}>
          <p className="text-sm"><strong className="break-words">{userName}</strong> will see this message in the chat.</p>
          <blockquote className="mt-3 rounded-lg bg-[#F2F7F5] p-3 text-sm leading-relaxed text-[#344A42]">
            The live-agent handoff has ended. The assistant is available again in this chat.
          </blockquote>
          {handoffMutation.error && <p role="alert" className="mt-3 text-sm text-[#A0151A]">{handoffMutation.error.message}</p>}
          <div className="mt-5 flex justify-end gap-2 text-sm font-medium">
            <button disabled={returning} className="rounded-lg px-3 py-2 hover:bg-[#F6F6F7]" onClick={() => setConfirmReturn(false)}>Cancel</button>
            <button disabled={returning} className="rounded-lg bg-[#008060] px-3 py-2 text-white hover:bg-[#006E52] disabled:opacity-50"
              onClick={() => handoffMutation.mutate('end')}>
              {returning ? 'Returning…' : 'Return to bot'}
            </button>
          </div>
        </RecordDialog>
      )}

      {showDetails && (
        <ModalBackdrop>
          <aside role="dialog" aria-modal="true" aria-label="Chat details" onKeyDown={event => { if (event.key === 'Escape') setShowDetails(false) }}
            className="max-h-[90dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-xl bg-[#F6F8F7] p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Chat details</h2>
              <button autoFocus aria-label="Close details" onClick={() => setShowDetails(false)} className="rounded-lg p-1 hover:bg-[#E1E3E5]">
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="min-w-0 rounded-xl border border-[#E1E3E5] bg-white p-4">
              <div className="flex items-start gap-2">
                <h1 className="m-0 min-w-0 flex-1 break-words text-base font-semibold leading-snug text-[#202223]">{conversationTitle}</h1>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingTitle(true)
                    setTitleDraft(conversationTitle)
                  }}
                  disabled={updateTitleMutation.isPending}
                  className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#C9CCCF] bg-white text-[#6D7175] transition hover:bg-[#F6F6F7] disabled:cursor-not-allowed disabled:opacity-50"
                  title="Edit title"
                >
                  <PencilSquareIcon className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#F2F7F5] px-2 py-0.5 text-[11px] font-medium text-[#005B3E]">
                  {messages.length} messages
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    isOnline ? 'bg-[#E3F1DF] text-[#005B3E]' : 'bg-[#F1F2F3] text-[#6D7175]'
                  }`}
                >
                  {isOnline ? 'Online' : 'Offline'}
                </span>
                <ModerationLabel label={session?.user.moderation_label} />
                <Link className="text-xs font-medium text-[#008060] underline" to={`/blocks?email=${encodeURIComponent(session?.user.email || '')}&q=${encodeURIComponent(session?.user.email || '')}`}>Manage blocks</Link>
                {handoff ? (
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${handoffBadgeClass(handoff.status)}`}>
                    {handoffLabel(handoff.status)}
                  </span>
                ) : null}
                {openTicketCount > 0 ? (
                  <span className="rounded-full bg-[#FFF1F0] px-2 py-0.5 text-[11px] font-medium text-[#A0151A]">
                    {openTicketCount} open ticket{openTicketCount > 1 ? 's' : ''}
                  </span>
                ) : null}
              </div>
              {isEditingTitle ? (
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    disabled={updateTitleMutation.isPending}
                    className="h-9 w-full max-w-sm rounded border border-[#C9CCCF] bg-white px-3 text-sm text-[#202223] outline-none transition focus:border-[#008060] focus:outline-2 focus:outline-offset-1 focus:outline-[#008060]"
                    placeholder="Conversation title"
                    maxLength={120}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const nextTitle = titleDraft.trim()
                      if (!nextTitle || updateTitleMutation.isPending) return
                      updateTitleMutation.mutate(nextTitle)
                    }}
                    disabled={updateTitleMutation.isPending || !titleDraft.trim()}
                    className="inline-flex h-9 items-center justify-center rounded border border-[#008060] bg-[#008060] px-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#006E52] disabled:cursor-not-allowed disabled:bg-[#008060] disabled:opacity-50"
                  >
                    {updateTitleMutation.isPending ? 'Saving...' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingTitle(false)
                      setTitleDraft(conversationTitle)
                    }}
                    disabled={updateTitleMutation.isPending}
                    className="inline-flex h-9 items-center justify-center rounded border border-[#C9CCCF] bg-white px-3 text-sm font-medium text-[#202223] shadow-sm transition hover:bg-[#F6F6F7] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              ) : null}
            </div>
            <article className="rounded-xl border border-[#E1E3E5] bg-white shadow-sm p-4">
              <div className="flex items-start gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#E3F1DF] text-sm font-semibold text-[#005B3E]">
                  {initialsFromName(userName)}
                </div>
                <div className="min-w-0">
                  <p className="m-0 truncate text-sm font-semibold text-[#202223]">{userName}</p>
                  <p className="m-0 mt-0.5 truncate text-sm text-[#6D7175]">{session?.user?.email || '-'}</p>
                </div>
              </div>

              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <dt className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[#6D7175]">
                    <ClockIcon className="h-3.5 w-3.5 shrink-0" />
                    Last Seen
                  </dt>
                  <dd className="m-0 ml-auto whitespace-nowrap text-right text-[#202223]">{isOnline ? 'Online now' : formatLastSeen(lastSeenAt)}</dd>
                </div>
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                  <dt className="flex items-center gap-1.5 text-[#6D7175]">
                    <PhoneIcon className="h-3.5 w-3.5" />
                    Phone
                  </dt>
                  <dd className="m-0 break-words text-[#202223] sm:text-right">{session?.user?.phone || '-'}</dd>
                </div>
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                  <dt className="flex items-center gap-1.5 text-[#6D7175]">
                    <CalendarIcon className="h-3.5 w-3.5" />
                    Created
                  </dt>
                  <dd className="m-0 text-[#202223] sm:text-right">{formatLocalDate(session?.created_at || null)}</dd>
                </div>
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                  <dt className="flex items-center gap-1.5 text-[#6D7175]">
                    <FingerPrintIcon className="h-3.5 w-3.5" />
                    Session ID
                  </dt>
                  <dd className="m-0 break-all font-mono text-xs text-[#202223] sm:max-w-[120px] sm:text-right">
                    {session?.session_id || '-'}
                  </dd>
                </div>
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                  <dt className="flex items-center gap-1.5 text-[#6D7175]">
                    <ChatBubbleLeftRightIcon className="h-3.5 w-3.5" />
                    Handoff
                  </dt>
                  <dd className="m-0 text-[#202223] sm:text-right">{handoff ? handoffLabel(handoff.status) : 'Bot mode'}</dd>
                </div>
                {handoff?.reason && (
                  <div className="flex flex-wrap justify-between gap-2">
                    <dt className="text-[#6D7175]">Reason</dt>
                    <dd className="min-w-0 break-words">{automatic ? 'AI failure' : handoff.reason}</dd>
                  </div>
                )}
              </dl>
            </article>

            <article className="rounded-xl border border-[#E1E3E5] bg-white shadow-sm p-4">
              <div className="flex items-center gap-1.5">
                <ClockIcon className="h-3.5 w-3.5 text-[#6D7175]" />
                <p className="m-0 text-xs font-medium uppercase tracking-wide text-[#6D7175]">Timeline</p>
              </div>
              <div className="mt-3 divide-y divide-[#E1E3E5]">
                {timelineEvents.map((event) => (
                  <div key={event.key} className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                    <p className="m-0 text-sm text-[#6D7175]">{event.label}</p>
                    <p className="m-0 max-w-[170px] text-right text-sm font-medium leading-5 text-[#202223]">
                      {event.value}
                    </p>
                  </div>
                ))}
              </div>
              {sessionTickets.length > 0 ? (
                <div className="mt-3 border-t border-[#E1E3E5] pt-2">
                  <p className="m-0 text-xs font-medium uppercase tracking-wide text-[#6D7175]">Tickets</p>
                  <div className="mt-1 space-y-1">
                    {sessionTickets.slice(0, 3).map((ticket) => (
                      <Link key={ticket.id} to={`/tickets?ticket=${ticket.id}`} className="block text-xs text-[#006E52] underline hover:text-[#004C3F]">
                        {ticket.ticket_key} · {ticket.status}
                      </Link>
                    ))}
                    {sessionTickets.length > 3 ? (
                      <p className="m-0 text-xs text-[#6D7175]">+{sessionTickets.length - 3} more</p>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </article>
            <div className="flex flex-wrap justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsDeleteSessionModalOpen(true)}
                disabled={deleteSessionMutation.isPending}
                className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-[#D72C0D] bg-white px-4 text-sm font-medium text-[#D72C0D] shadow-sm transition hover:bg-[#FFF5F5] disabled:cursor-not-allowed disabled:opacity-50 sm:h-10 sm:w-auto sm:rounded-lg"
              >
                <TrashIcon className="h-4 w-4" />
                Delete session
              </button>
            </div>
          </aside>
        </ModalBackdrop>
      )}

      {threadQuery.data ? (
        <div className="flex min-h-0 flex-1 flex-col">
            <div
              ref={threadContainerRef}
              onScroll={() => {
                const container = threadContainerRef.current
                if (!container) {
                  return
                }
                const distanceFromBottom =
                  container.scrollHeight - container.scrollTop - container.clientHeight
                shouldAutoScrollRef.current = distanceFromBottom <= 96
                if (activity && !document.hidden && distanceFromBottom <= 4) onRead(sessionKey, activity)
              }}
              className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 md:p-5"
            >
              {messages.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#C9CCCF] p-8 text-center">
                  <ChatBubbleLeftRightIcon className="mx-auto h-8 w-8 text-[#C9CCCF]" />
                  <p className="m-0 mt-2 text-sm font-medium text-[#202223]">No messages in this conversation yet.</p>
                </div>
              ) : null}

              {messages.map((message) => {
                const messageOrigin = (message.origin || (message.sender === 'user' ? 'user' : 'bot')).toLowerCase()
                const isAssistant = message.sender === 'assistant'
                const isAdminMessage = messageOrigin === 'admin'
                const isBotMessage = messageOrigin === 'bot'
                const isSystemMessage = messageOrigin === 'system'
                const canDeleteMessage = isAssistant && (isAdminMessage || isBotMessage)
                const hideFilenameCaption = shouldHideAttachmentFilenameCaption(message)
                const messageTickets = message.tickets?.length ? message.tickets : sessionTickets.filter(ticket => message.content.includes(ticket.ticket_key))
                const hasTicketTrigger = messageTickets.length > 0

                return (
                  <article
                    key={message.id}
                    className={`flex ${isSystemMessage ? 'justify-center' : isAssistant ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className={`max-w-[92%] rounded-xl border px-3 py-2.5 sm:max-w-[75%] ${isAssistant
                      ? isAdminMessage
                        ? 'border-[#B7E2D4] bg-[#DFF5EC]'
                        : isSystemMessage
                          ? 'border-[#D9DCE0] bg-[#F6F6F7]'
                          : 'border-[#D4ECDD] bg-[#F2F7F5]'
                      : 'border-[#DFE5E3] bg-white'
                      } ${hasTicketTrigger ? 'ring-1 ring-[#F9C8C5]' : ''}`}>
                      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-[#4A5560]">
                            {message.handoff_event === 'ai_failure' ? 'AI failure' : message.handoff_event === 'customer_request' ? 'Customer requested an agent' : messageOriginLabel(message.origin, message.sender)}
                          </span>
                          {hasTicketTrigger ? (
                            <Link to={`/tickets?ticket=${messageTickets[0].id}`} className="inline-flex items-center gap-1 rounded-full bg-[#FFF1F0] px-2 py-0.5 text-[11px] font-medium text-[#A0151A] underline hover:bg-[#FFE3E0]">
                              <LifebuoyIcon className="h-3 w-3" />
                              {isAssistant ? 'Related ticket' : 'Triggered ticket'}
                            </Link>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-3 self-end sm:self-auto">
                          <time className="text-xs text-[#6D7175]">{formatLocalDateTime(message.created_at)}</time>
                          {isAdminMessage && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMessageId(message.id)
                                setEditContent(message.content)
                              }}
                              className="text-[#6D7175] transition hover:text-[#008060] focus:outline-none"
                              title="Edit message"
                            >
                              <PencilSquareIcon className="h-4 w-4" />
                            </button>
                          )}
                          {canDeleteMessage ? (
                            <button
                              type="button"
                              onClick={() => setDeleteTargetMessageId(message.id)}
                              disabled={deleteMutation.isPending}
                              className="text-[#6D7175] transition hover:text-[#D72C0D] focus:outline-none disabled:opacity-50"
                              title="Delete message"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          ) : null}
                        </div>
                      </header>

                      {editingMessageId === message.id ? (
                        <div className="mt-2">
                          <textarea
                            className="w-full resize-none rounded-md border border-[#C9CCCF] bg-white p-2 text-sm text-[#202223] outline-none transition focus:border-[#008060] focus:outline-2 focus:outline-offset-1 focus:outline-[#008060]"
                            rows={4}
                            value={editContent}
                            onChange={(e) => setEditContent(e.target.value)}
                            disabled={editMutation.isPending}
                          />
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => editMutation.mutate({ messageId: message.id, content: editContent })}
                              disabled={editMutation.isPending || !editContent.trim()}
                              className="inline-flex h-8 items-center justify-center rounded border border-[#008060] bg-[#008060] px-3 text-xs font-medium text-white shadow-sm transition hover:bg-[#006E52] disabled:cursor-not-allowed disabled:bg-[#008060] disabled:opacity-50"
                            >
                              {editMutation.isPending ? 'Saving...' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMessageId(null)}
                              disabled={editMutation.isPending}
                              className="inline-flex h-8 items-center justify-center rounded border border-[#C9CCCF] bg-white px-3 text-xs font-medium text-[#202223] shadow-sm transition hover:bg-[#F6F6F7] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : !hideFilenameCaption ? (
                        <MarkdownMessage content={message.content} />
                      ) : null}

                      {message.failure_detail && (
                        <p className="mt-2 break-words border-t border-[#D9DCE0] pt-2 text-xs text-[#85470B]">{message.failure_detail}</p>
                      )}
                      {message.offline_email_status && (
                        <p className={message.offline_email_status === 'failed' ? 'mt-2 text-xs font-medium text-[#A0151A]' : 'mt-2 text-xs text-[#52645E]'}>
                          {{ queued: 'Email queued', sent: 'Email sent', failed: 'Email failed' }[message.offline_email_status]}
                        </p>
                      )}

                      {message.attachments.length > 0 ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {message.attachments.map((attachment) => (
                            <div key={attachment.id} className="space-y-1.5">
                              {isImageAttachment(attachment) ? (
                                <ImagePreview attachment={attachment}>
                                  <img
                                    src={resolveAttachmentUrl(attachment.url)}
                                    alt={attachment.original_filename || attachment.stored_name || 'Attachment'}
                                    className="block h-auto max-h-60 w-full min-w-[120px] object-contain bg-[#F6F6F7] sm:min-w-[160px]"
                                    loading="lazy"
                                    onLoad={() => { if (shouldAutoScrollRef.current) scrollThreadToBottom('auto') }}
                                    onError={(e) => {
                                      const img = e.currentTarget
                                      const fallback = document.createElement('div')
                                      fallback.className = 'flex min-w-[120px] sm:min-w-[160px] flex-col items-center justify-center gap-1.5 bg-[#F6F6F7] px-4 py-6 text-[#6D7175]'
                                      fallback.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="h-8 w-8"><path stroke-linecap="round" stroke-linejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0 0 22.5 18.75V5.25A2.25 2.25 0 0 0 20.25 3H3.75A2.25 2.25 0 0 0 1.5 5.25v13.5A2.25 2.25 0 0 0 3.75 21Z" /></svg><span class="text-xs font-medium">Image unavailable</span>`
                                      img.replaceWith(fallback)
                                    }}
                                  />
                                </ImagePreview>
                              ) : null}
                              <a
                                href={resolveAttachmentUrl(attachment.url)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex max-w-full items-center gap-1 break-all rounded-md border border-[#C9CCCF] bg-white px-2.5 py-1 text-xs font-medium text-[#202223] no-underline hover:bg-[#F6F6F7]"
                              >
                                <PaperClipIcon className="h-3 w-3 text-[#6D7175]" />
                                {attachment.original_filename || attachment.stored_name || attachment.url}
                              </a>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      {hasTicketTrigger ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {messageTickets.map((ticket) => (
                            <Link
                              key={ticket.id}
                              to={`/tickets?ticket=${ticket.id}`}
                              className="rounded-full bg-[#FFF1F0] px-2 py-0.5 text-[11px] font-medium text-[#A0151A] underline hover:bg-[#FFE3E0]"
                              title={`Open ${ticket.ticket_key}`}
                            >
                              {ticket.ticket_key} · {ticket.status}
                            </Link>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </article>
                )
              })}
            </div>

            <div className="shrink-0 border-t border-[#E1E3E5] bg-white px-3 pb-3 pt-1">
              <QuickReplies disabled={replyMutation.isPending} onInsert={text => {
                setNewMessage(current => current ? current + '\n' + text : text)
                composer.current?.focus()
              }} />
              <div className="relative">
                <textarea
                  className="block w-full resize-none rounded-xl border border-[#C9CCCF] bg-white py-3 pl-4 pr-14 text-sm text-[#202223] shadow-sm outline-none transition focus:border-[#008060] focus:outline-2 focus:outline-offset-1 focus:outline-[#008060]"
                  rows={2}
                  ref={composer}
                  aria-label="Reply"
                  placeholder="Write a reply…"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  disabled={replyMutation.isPending}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      if (newMessage.trim() && !replyMutation.isPending) {
                        shouldAutoScrollRef.current = true
                        replyMutation.mutate(newMessage.trim())
                      }
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newMessage.trim() && !replyMutation.isPending) {
                      shouldAutoScrollRef.current = true
                      replyMutation.mutate(newMessage.trim())
                    }
                  }}
                  disabled={replyMutation.isPending || !newMessage.trim()}
                  className="absolute bottom-3 right-3 flex h-8 w-8 items-center justify-center rounded-lg bg-[#008060] text-white shadow-sm transition hover:bg-[#006E52] disabled:cursor-not-allowed disabled:bg-[#008060] disabled:opacity-50"
                  title="Send message"
                >
                  <PaperAirplaneIcon className="h-4 w-4" />
                </button>
              </div>
            </div>
        </div>
      ) : null}

      {deleteTargetMessageId !== null ? (
        <ModalBackdrop>
          <div className="w-full max-w-md rounded-xl border border-[#E1E3E5] bg-white p-4 shadow-xl">
            <h3 className="m-0 text-base font-semibold text-[#202223]">Delete message?</h3>
            <p className="m-0 mt-2 text-sm text-[#6D7175]">
              This will permanently remove this message from the conversation.
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetMessageId(null)}
                disabled={deleteMutation.isPending}
                className="inline-flex h-9 items-center justify-center rounded border border-[#C9CCCF] bg-white px-3 text-sm font-medium text-[#202223] shadow-sm transition hover:bg-[#F6F6F7] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (deleteTargetMessageId === null || deleteMutation.isPending) return
                  deleteMutation.mutate(deleteTargetMessageId)
                }}
                disabled={deleteMutation.isPending}
                className="inline-flex h-9 items-center justify-center rounded border border-[#D72C0D] bg-[#D72C0D] px-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#B0250B] disabled:cursor-not-allowed disabled:bg-[#D72C0D] disabled:opacity-50"
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </ModalBackdrop>
      ) : null}

      {isDeleteSessionModalOpen ? (
        <ModalBackdrop>
          <div className="w-full max-w-md rounded-xl border border-[#E1E3E5] bg-white p-4 shadow-xl">
            <h3 className="m-0 text-base font-semibold text-[#202223]">Delete entire session?</h3>
            <p className="m-0 mt-2 text-sm text-[#6D7175]">
              This will permanently remove the whole conversation and all messages.
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsDeleteSessionModalOpen(false)}
                disabled={deleteSessionMutation.isPending}
                className="inline-flex h-9 items-center justify-center rounded border border-[#C9CCCF] bg-white px-3 text-sm font-medium text-[#202223] shadow-sm transition hover:bg-[#F6F6F7] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (deleteSessionMutation.isPending) return
                  deleteSessionMutation.mutate()
                }}
                disabled={deleteSessionMutation.isPending}
                className="inline-flex h-9 items-center justify-center rounded border border-[#D72C0D] bg-[#D72C0D] px-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#B0250B] disabled:cursor-not-allowed disabled:bg-[#D72C0D] disabled:opacity-50"
              >
                {deleteSessionMutation.isPending ? 'Deleting...' : 'Delete session'}
              </button>
            </div>
          </div>
        </ModalBackdrop>
      ) : null}

      {modalErrorMessage ? (
        <ModalBackdrop>
          <div className="w-full max-w-md rounded-xl border border-[#E4B4B4] bg-white p-4 shadow-xl">
            <h3 className="m-0 text-base font-semibold text-[#8A1F1F]">Action failed</h3>
            <p className="m-0 mt-2 text-sm text-[#6D7175]">{modalErrorMessage}</p>
            <div className="mt-4 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setModalErrorMessage(null)}
                className="inline-flex h-9 items-center justify-center rounded border border-[#C9CCCF] bg-white px-3 text-sm font-medium text-[#202223] shadow-sm transition hover:bg-[#F6F6F7]"
              >
                Close
              </button>
            </div>
          </div>
        </ModalBackdrop>
      ) : null}
    </section>
  )
}
