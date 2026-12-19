import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EnvelopeIcon, GlobeAltIcon, PencilSquareIcon, PlusIcon, ShieldExclamationIcon } from '@heroicons/react/24/outline'

import { createAdminBlock, fetchAdminBlocks, removeAdminBlock } from '../api/client'
import { ModerationLabel } from '../components/ModerationLabel'
import { ListSearch, ListState, Pagination, RecordDialog } from '../components/RecordList'
import type { AdminBlock } from '../types'
import { useListNavigation } from '../useListNavigation'
import { formatLocalDateTime, parseApiDate } from '../utils/datetime'

const field = 'mt-1 w-full rounded-lg border border-[#C9CCCF] bg-white px-3 py-2 text-sm font-normal focus:outline-[#008060] disabled:bg-[#F6F6F7]'
const button = 'rounded-lg border border-[#C9CCCF] bg-white px-3 py-2 text-sm font-medium text-[#202223] hover:bg-[#F6F6F7] disabled:opacity-50'
const primary = 'inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#008060] px-3 py-2 text-sm font-medium text-white hover:bg-[#006E52] disabled:opacity-50'
const types = [['all', 'All'], ['email', 'Emails'], ['ip', 'IP addresses']] as const

type BlockDraft = Pick<AdminBlock, 'type' | 'value' | 'reason' | 'label'>
type Action = { kind: 'create' | 'edit'; draft: BlockDraft } | { kind: 'remove'; block: AdminBlock }

const PAGE_SIZE = 50

// The API writes the email and IP in sequence, with separate creation timestamps.
function groupBlocks(blocks: AdminBlock[]) {
  const groups: AdminBlock[][] = []
  for (const block of blocks) {
    const group = groups.at(-1)
    const previous = group?.[0]
    const time = parseApiDate(block.created_at)?.getTime()
    const priorTime = parseApiDate(previous?.created_at)?.getTime()
    if (group?.length === 1 && previous && previous.type !== block.type &&
        block.evidence && previous.evidence === block.evidence &&
        previous.label === block.label && previous.reason === block.reason &&
        time && priorTime && Math.abs(priorTime - time) <= 2000) {
      if (block.type === 'email') group.unshift(block)
      else group.push(block)
    } else {
      groups.push([block])
    }
  }
  return groups
}

export function BlocksPage({ apiKey }: { apiKey: string }) {
  const { params, page: requestedPage, search, queryText, filter, setPage } = useListNavigation()
  const type = types.find(([key]) => key === params.get('type'))?.[0] || 'all'
  const [action, setAction] = useState<Action | null>(null)
  const [picker, setPicker] = useState<{ kind: 'edit' | 'remove'; group: AdminBlock[] } | null>(null)
  const [notice, setNotice] = useState('')
  const client = useQueryClient()
  const query = useQuery({
    queryKey: ['admin-blocks', apiKey],
    queryFn: async () => {
      // Pair before searching or paginating so a match keeps its other address.
      const blocks: AdminBlock[] = []
      for (let current = 1; ; current++) {
        const result = await fetchAdminBlocks(apiKey, { q: '', type: 'all', page: current })
        blocks.push(...result.items)
        if (current >= result.total_pages) return groupBlocks(blocks)
      }
    },
  })
  const term = queryText.toLowerCase()
  const groups = (query.data || []).filter(group => group.some(block =>
    (type === 'all' || type === block.type) &&
    (block.value.toLowerCase().includes(term) || block.reason.toLowerCase().includes(term))
  ))
  const pages = Math.max(1, Math.ceil(groups.length / PAGE_SIZE))
  const page = Math.min(requestedPage, pages)
  const items = groups.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const mutation = useMutation({
    mutationFn: async (change: Action) => {
      if (change.kind === 'remove') return removeAdminBlock(apiKey, change.block.identity_key)
      const { type, value, reason, label } = change.draft
      return createAdminBlock(apiKey, { type, value: value.trim(), reason: reason.trim(), label })
    },
    onSuccess: (_, change) => {
      setAction(null)
      if (change.kind === 'remove') {
        setNotice(`Unblocked ${change.block.value}.`)
      } else {
        setNotice(`${change.kind === 'edit' ? 'Updated' : 'Blocked'} ${change.draft.value.trim()}.`)
        if (change.kind === 'create') filter({ q: '', type: '', email: '' })
      }
      for (const key of ['admin-blocks', 'admin-users', 'admin-conversations', 'admin-conversation-thread', 'admin-user-sessions']) {
        client.invalidateQueries({ queryKey: [key, apiKey] })
      }
    },
  })

  function open(change: Action) {
    setNotice('')
    mutation.reset()
    setAction(change)
  }

  function choose(kind: 'edit' | 'remove', group: AdminBlock[]) {
    if (group.length > 1) return setPicker({ kind, group })
    setPicker(null)
    open(kind === 'edit' ? { kind, draft: group[0] } : { kind, block: group[0] })
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (action && !mutation.isPending) mutation.mutate(action)
  }

  const draft = action && action.kind !== 'remove' ? action.draft : null
  function edit(values: Partial<BlockDraft>) {
    if (action && action.kind !== 'remove') setAction({ ...action, draft: { ...action.draft, ...values } })
  }

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden bg-white md:rounded-xl md:border md:border-[#DDE3E1] md:shadow-sm">
      <header className="shrink-0 space-y-4 border-b border-[#DDE3E1] p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">Blocked access</h1>
            <span className="text-sm tabular-nums text-[#626D6A]">{query.data && groups.length}</span>
          </div>
          <button className={primary} onClick={() => open({ kind: 'create', draft: {
            type: type === 'ip' ? 'ip' : 'email', value: params.get('email') || '', label: 'manual_block', reason: '',
          } })}><PlusIcon className="h-4 w-4" /> Block<span className="hidden sm:inline">address</span></button>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex w-fit gap-1 rounded-lg bg-[#F0F3F2] p-1">
            {types.map(([key, label]) => (
              <button key={key} aria-pressed={type === key}
                className="rounded-md px-3 py-1.5 text-sm font-medium text-[#52645E] hover:text-[#006E52] aria-pressed:bg-white aria-pressed:text-[#006E52] aria-pressed:shadow-sm"
                onClick={() => { setNotice(''); filter({ type: key === 'all' ? '' : key, email: '' }) }}>{label}</button>
            ))}
          </div>
          <div className="w-full sm:max-w-sm">
            <ListSearch label="Search address or reason" value={search} onChange={q => { setNotice(''); filter({ q, email: '' }) }} />
          </div>
        </div>
      </header>
      {notice && <p role="status" className="break-all bg-[#E8F6F1] px-5 py-3 text-sm text-[#005B3E]">{notice}</p>}
      <div key={page + type + queryText} className="min-h-0 flex-1 overflow-y-auto">
        <ListState query={query} empty={!items.length ? search || type !== 'all' ? 'No matching blocks' : 'No blocked addresses' : undefined} />
        {items.length > 0 && (
          <ul className="divide-y divide-[#E1E3E5]">
            {items.map(group => {
              const [block] = group
              const addresses = group.map(item => item.value).join(' / ')
              return (
                <li key={block.identity_key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_auto] md:gap-5 md:px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_12rem_auto]">
                  <div className="col-span-full min-w-0 space-y-1.5 md:col-auto">
                    {group.map(item => (
                      <div key={item.identity_key} className="flex items-start gap-2 text-sm font-medium">
                        {item.type === 'email' ? (
                          <>
                            <EnvelopeIcon className="h-5 w-5 shrink-0 text-[#52645E]" aria-label="Email" />
                            <Link className="break-all text-[#006E52] hover:underline" to={'/users?' + new URLSearchParams({ q: item.value })}>{item.value}</Link>
                          </>
                        ) : (
                          <>
                            <GlobeAltIcon className="h-5 w-5 shrink-0 text-[#52645E]" aria-label="IP address" />
                            <span className="break-all font-mono">{item.value}</span>
                          </>
                        )}
                      </div>
                    ))}
                    <div className="pl-7"><ModerationLabel label={block.label} /></div>
                    <time className="hidden pl-7 text-xs text-[#626D6A] md:block lg:hidden">{formatLocalDateTime(block.created_at)}</time>
                  </div>
                  <div className="col-span-full min-w-0 text-sm md:col-auto">
                    <p className="whitespace-pre-wrap break-words">{block.reason}</p>
                    {block.evidence && <details className="mt-1.5">
                      <summary className="cursor-pointer text-xs font-medium text-[#006E52]">Original message</summary>
                      <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-[#F6F8F7] p-3 text-[#52645E]">{block.evidence}</p>
                    </details>}
                  </div>
                  <time className="text-xs text-[#626D6A] md:hidden lg:block">{formatLocalDateTime(block.created_at)}</time>
                  <div className="flex items-center gap-2">
                    <button aria-label={'Edit block for ' + addresses} title="Edit block" className="rounded-lg p-2 text-[#52645E] hover:bg-[#F0F3F2]"
                      onClick={() => choose('edit', group)}><PencilSquareIcon className="h-5 w-5" /></button>
                    <button className={button} aria-label={'Unblock ' + addresses} onClick={() => choose('remove', group)}>Unblock</button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <Pagination page={page} pages={pages} onChange={setPage} />

      {picker && (
        <RecordDialog title={picker.kind === 'edit' ? 'Edit which address?' : 'Unblock which address?'}
          pending={false} onClose={() => setPicker(null)}>
          <div className="grid gap-2">
            {picker.group.map(item => (
              <button key={item.identity_key} className={button + ' break-all text-left'} onClick={() => choose(picker.kind, [item])}>
                {item.value}
              </button>
            ))}
          </div>
        </RecordDialog>
      )}
      {action && (
        <RecordDialog title={action.kind === 'remove' ? 'Unblock address?' : action.kind === 'edit' ? 'Edit block' : 'Block address'}
          pending={mutation.isPending} onClose={() => setAction(null)}>
          <form onSubmit={submit} className="space-y-4 text-sm">
            {action.kind === 'remove' && (
              <p className="break-words">Allow access for <strong>{action.block.value}</strong>? Other restrictions and past chat labels will stay in place.</p>
            )}
            {draft && (
              <fieldset disabled={mutation.isPending} className="min-w-0 space-y-3 font-medium">
                {action.kind === 'create' && <label className="block">Type
                  <select className={field} value={draft.type} onChange={e => edit({ type: e.target.value as AdminBlock['type'], value: '' })}>
                    <option value="email">Email address</option><option value="ip">IP address</option>
                  </select>
                </label>}
                <label className="block">{draft.type === 'email' ? 'Email address' : 'Public IP address'}
                  <input required disabled={action.kind === 'edit'} type={draft.type === 'email' ? 'email' : 'text'} className={field}
                    value={draft.value} onChange={e => edit({ value: e.target.value })} />
                </label>
                <label className="block">Label
                  <select className={field} value={draft.label} onChange={e => edit({ label: e.target.value as AdminBlock['label'] })}>
                    <option value="manual_block">Manually flagged</option><option value="marketing_spam">Marketing / spam</option>
                  </select>
                </label>
                <label className="block">Reason
                  <textarea required maxLength={1000} rows={3} className={field} value={draft.reason} onChange={e => edit({ reason: e.target.value })} />
                </label>
              </fieldset>
            )}
            {mutation.error && <p role="alert" className="text-[#A0151A]">{mutation.error.message}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={mutation.isPending} className={button} onClick={() => setAction(null)}>Cancel</button>
              <button disabled={mutation.isPending || !!draft && (!draft.value.trim() || !draft.reason.trim())} className={primary}>
                {action.kind === 'create' && <ShieldExclamationIcon className="h-4 w-4" />}
                {mutation.isPending ? 'Saving…' : action.kind === 'remove' ? 'Unblock' : action.kind === 'edit' ? 'Save changes' : 'Block address'}
              </button>
            </div>
          </form>
        </RecordDialog>
      )}
    </section>
  )
}
