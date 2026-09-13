import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ShieldExclamationIcon } from '@heroicons/react/24/outline'
import { createAdminBlock, fetchAdminBlocks, removeAdminBlock } from '../api/client'
import { ModerationLabel } from '../components/ModerationLabel'
import { formatLocalDateTime } from '../utils/datetime'

const field = 'w-full rounded border border-[#C9CCCF] bg-white px-3 py-2 text-sm text-[#202223] focus:border-[#008060] focus:outline-none focus:ring-1 focus:ring-[#008060]'
const button = 'rounded border border-[#C9CCCF] bg-white px-3 py-2 text-sm font-medium text-[#202223] hover:bg-[#F6F6F7] disabled:opacity-50'

export function BlocksPage({ apiKey }: { apiKey: string }) {
  const [params] = useSearchParams()
  const [search, setSearch] = useState(params.get('q') || '')
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [type, setType] = useState<'email' | 'ip'>('email')
  const [value, setValue] = useState(params.get('email') || '')
  const [reason, setReason] = useState('')
  const [label, setLabel] = useState('manual_block')
  const [notice, setNotice] = useState('')
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['admin-blocks', apiKey, search, filter, page],
    queryFn: () => fetchAdminBlocks(apiKey, { q: search, type: filter, page }),
  })
  const refresh = async () => {
    await Promise.all(['admin-blocks', 'admin-users', 'admin-conversations', 'admin-conversation-thread'].map(key => queryClient.invalidateQueries({ queryKey: [key] })))
  }
  const create = useMutation({
    mutationFn: () => createAdminBlock(apiKey, { type, value, reason, label }),
    onSuccess: async () => {
      setNotice(`Blocked ${value.trim()}.`)
      setValue(''); setReason(''); setSearch(''); setFilter('all'); setPage(1)
      await refresh()
    },
  })
  const unblock = useMutation({
    mutationFn: (key: string) => removeAdminBlock(apiKey, key),
    onSuccess: async (_result, key) => {
      setNotice(`Unblocked ${key.slice(key.indexOf(':') + 1)}.`)
      if (query.data?.items.length === 1 && page > 1) setPage(page - 1)
      await refresh()
    },
  })
  function submit(event: FormEvent) {
    event.preventDefault(); setNotice(''); unblock.reset(); create.mutate()
  }
  const error = create.error || unblock.error

  return <div className="space-y-5">
    <div className="flex items-start gap-3">
      <ShieldExclamationIcon className="mt-1 h-7 w-7 shrink-0 text-[#004C3F]" />
      <div><h1 className="m-0 text-2xl font-semibold">Blocked access</h1>
        <p className="mb-0 mt-1 text-sm text-[#6D7175]">Review blocked emails and IP addresses, or add a restriction manually.</p>
      </div>
    </div>
    {notice && <p role="status" className="rounded border border-[#B7DDB0] bg-[#F2F7F5] p-3 text-sm text-[#005B3E]">{notice}</p>}
    {error && <p role="alert" className="rounded bg-[#FFF1F0] p-3 text-sm text-[#A0151A]">{error.message}</p>}
    <section className="rounded-lg border border-[#D2D5D8] bg-white p-4 shadow-sm">
      <h2 className="m-0 text-base font-semibold">Block an email or IP</h2>
      <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-sm">Type<select className={field} value={type} onChange={event => { setType(event.target.value as 'email' | 'ip'); setValue('') }}><option value="email">Email address</option><option value="ip">IP address</option></select></label>
        <label className="space-y-1 text-sm">{type === 'email' ? 'Email address' : 'Public IP address'}<input required type={type === 'email' ? 'email' : 'text'} className={field} value={value} onChange={event => setValue(event.target.value)} placeholder={type === 'email' ? 'sender@example.com' : 'IPv4 or IPv6 address'} /></label>
        <label className="space-y-1 text-sm">Label<select className={field} value={label} onChange={event => setLabel(event.target.value)}><option value="manual_block">Manually flagged</option><option value="marketing_spam">Marketing / spam</option></select></label>
        <label className="space-y-1 text-sm">Reason<input required maxLength={1000} className={field} value={reason} onChange={event => setReason(event.target.value)} placeholder="Why are you blocking this address?" /></label>
        <div className="sm:col-span-2 lg:col-span-4"><button disabled={create.isPending} className="rounded bg-[#008060] px-4 py-2 text-sm font-semibold text-white hover:bg-[#006E52] disabled:opacity-50">{create.isPending ? 'Blocking…' : 'Block address'}</button></div>
      </form>
    </section>
    <section className="overflow-hidden rounded-lg border border-[#D2D5D8] bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-[#E1E3E5] p-4 sm:flex-row sm:items-center">
        <h2 className="m-0 shrink-0 text-base font-semibold">Active blocks {query.data ? `(${query.data.total})` : ''}</h2>
        <input aria-label="Search blocked addresses or reasons" className={`${field} sm:ml-auto sm:max-w-sm`} placeholder="Search address or reason" value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} />
        <select aria-label="Filter block type" className={`${field} sm:w-36`} value={filter} onChange={event => { setFilter(event.target.value); setPage(1) }}><option value="all">All types</option><option value="email">Emails</option><option value="ip">IP addresses</option></select>
      </div>
      <p className="m-0 border-b border-[#E1E3E5] bg-[#FAFBFB] px-4 py-3 text-xs text-[#6D7175]">Unblock emails and IPs separately. Removing a restriction keeps the chat label; new spam can be blocked again.</p>
      {query.isPending ? <p className="p-4 text-sm">Loading blocked addresses…</p> : query.isError ? <div role="alert" className="p-4 text-sm text-[#A0151A]">{query.error.message} <button className={button} onClick={() => query.refetch()}>Retry</button></div> : query.data.items.length === 0 ? <div className="px-4 py-12 text-center"><h3 className="m-0 text-base font-medium">{search || filter !== 'all' ? 'No matching blocks' : 'No blocked addresses'}</h3><p className="mb-0 mt-2 text-sm text-[#6D7175]">{search || filter !== 'all' ? 'Try another search or filter.' : 'Automatic and manual restrictions will appear here.'}</p></div> : <ul className="m-0 list-none divide-y divide-[#E1E3E5] p-0">
        {query.data.items.map(block => <li key={block.identity_key} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="rounded bg-[#F1F2F3] px-2 py-0.5 text-xs font-medium uppercase text-[#6D7175]">{block.type}</span><span className="break-all text-sm font-semibold">{block.value}</span><ModerationLabel label={block.label} /></div>
            <p className="mb-0 mt-2 break-words text-sm">{block.reason}</p><p className="mb-0 mt-1 text-xs text-[#6D7175]">Blocked {formatLocalDateTime(block.created_at)}</p>
            {block.evidence && <details className="mt-2 text-sm text-[#6D7175]"><summary className="cursor-pointer">View original message</summary><p className="whitespace-pre-wrap break-words rounded bg-[#F6F6F7] p-3">{block.evidence}</p></details>}
          </div><button aria-label={`Unblock ${block.value}`} className={`${button} shrink-0`} disabled={unblock.isPending} onClick={() => { setNotice(''); create.reset(); unblock.mutate(block.identity_key) }}>{unblock.isPending && unblock.variables === block.identity_key ? 'Unblocking…' : 'Unblock'}</button>
        </li>)}
      </ul>}
      {query.data && query.data.total_pages > 1 && <div className="flex items-center justify-between border-t border-[#E1E3E5] p-4 text-sm"><button className={button} disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {query.data.total_pages}</span><button className={button} disabled={page >= query.data.total_pages} onClick={() => setPage(page + 1)}>Next</button></div>}
    </section>
  </div>
}
