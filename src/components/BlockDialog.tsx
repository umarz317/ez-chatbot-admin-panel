import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ShieldExclamationIcon } from '@heroicons/react/24/outline'
import { createAdminBlock, removeAdminBlock } from '../api/client'
import type { AdminBlock } from '../types'
import { RecordDialog } from './RecordList'

const field = 'mt-1 w-full rounded-lg border border-[#C9CCCF] bg-white px-3 py-2 text-sm font-normal focus:outline-[#008060] disabled:bg-[#F6F6F7]'
const button = 'rounded-lg border border-[#C9CCCF] bg-white px-3 py-2 text-sm font-medium text-[#202223] hover:bg-[#F6F6F7] disabled:opacity-50'
const primary = 'inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#008060] px-3 py-2 text-sm font-medium text-white hover:bg-[#006E52] disabled:opacity-50'

const quickReasons = [
  { title: 'Spam', reason: 'Spam messages', label: 'marketing_spam' },
  { title: 'Sales pitch', reason: 'Unsolicited sales or supplier offer', label: 'marketing_spam' },
  { title: 'Abuse', reason: 'Abusive language or harassment', label: 'manual_block' },
  { title: 'Scam', reason: 'Suspected scam or phishing attempt', label: 'manual_block' },
  { title: 'Flooding', reason: 'Repeated messages disrupting support', label: 'manual_block' },
] as const

type BlockDraft = Pick<AdminBlock, 'type' | 'value' | 'reason' | 'label'>
export type BlockAction = { kind: 'create' | 'edit'; draft: BlockDraft } | { kind: 'remove'; block: AdminBlock }

export function BlockDialog({ apiKey, initial, onClose, onSuccess, fixedEmail = false }: {
  apiKey: string
  initial: BlockAction
  onClose: () => void
  onSuccess: (change: BlockAction) => void
  fixedEmail?: boolean
}) {
  const client = useQueryClient()
  const [action, setAction] = useState(initial)
  const mutation = useMutation({
    mutationFn: async (change: BlockAction) => {
      if (change.kind === 'remove') return removeAdminBlock(apiKey, change.block.identity_key)
      const { type, value, reason, label } = change.draft
      return createAdminBlock(apiKey, { type, value: value.trim(), reason: reason.trim(), label })
    },
    onSuccess: (_, change) => {
      onSuccess(change)
      for (const key of ['admin-blocks', 'admin-users', 'admin-conversations', 'admin-conversation-thread', 'admin-user-sessions']) {
        client.invalidateQueries({ queryKey: [key, apiKey] })
      }
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!mutation.isPending) mutation.mutate(action)
  }

  const draft = action.kind !== 'remove' ? action.draft : null
  function edit(values: Partial<BlockDraft>) {
    if (action.kind !== 'remove') setAction({ ...action, draft: { ...action.draft, ...values } })
  }

  return (
    <RecordDialog title={action.kind === 'remove' ? 'Unblock address?' : action.kind === 'edit' ? 'Edit block' : fixedEmail ? 'Block email?' : 'Block address'}
      pending={mutation.isPending} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 text-sm">
        {action.kind === 'remove' && (
          <p className="break-words">Allow access for <strong>{action.block.value}</strong>? Other restrictions and past chat labels will stay in place.</p>
        )}
        {draft && (
          <fieldset disabled={mutation.isPending} className="min-w-0 space-y-3 font-medium">
            {action.kind === 'create' && !fixedEmail && <label className="block">Type
              <select className={field} value={draft.type} onChange={e => edit({ type: e.target.value as AdminBlock['type'], value: '' })}>
                <option value="email">Email address</option><option value="ip">IP address</option>
              </select>
            </label>}
            <label className="block">{draft.type === 'email' ? 'Email address' : 'Public IP address'}
              <input required disabled={fixedEmail || action.kind === 'edit'} type={draft.type === 'email' ? 'email' : 'text'} className={field}
                value={draft.value} onChange={e => edit({ value: e.target.value })} />
            </label>
            <div role="group" aria-label="Quick reasons" className="flex flex-wrap gap-1.5">
              {quickReasons.map(({ title, reason, label }) => (
                <button key={title} type="button" aria-pressed={draft.reason === reason && draft.label === label}
                  onClick={() => edit({ reason, label })}
                  className="rounded-lg border border-[#DDE3E1] px-2.5 py-1.5 text-xs text-[#40514C] hover:bg-[#F2F7F5] aria-pressed:border-[#008060] aria-pressed:bg-[#E8F6F1] aria-pressed:text-[#006E52]">
                  {title}
                </button>
              ))}
            </div>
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
          <button type="button" disabled={mutation.isPending} className={button} onClick={onClose}>Cancel</button>
          <button disabled={mutation.isPending || !!draft && (!draft.value.trim() || !draft.reason.trim())} className={primary}>
            {action.kind === 'create' && <ShieldExclamationIcon className="h-4 w-4" />}
            {mutation.isPending ? 'Saving…' : action.kind === 'remove' ? 'Unblock' : action.kind === 'edit' ? 'Save changes' : fixedEmail ? 'Block email' : 'Block address'}
          </button>
        </div>
      </form>
    </RecordDialog>
  )
}
