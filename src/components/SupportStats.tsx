import { useRef } from 'react'
import { ChartBarIcon, XMarkIcon } from '@heroicons/react/24/outline'
import type { AdminStats } from '../types'

function duration(seconds: number | null) {
  if (seconds === null) return '—'
  if (seconds < 60) return seconds + 's'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return minutes + 'm ' + seconds % 60 + 's'
  return Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm'
}

export function SupportStats({ stats }: { stats: AdminStats }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const support = stats.support_7d
  return (
    <>
      <button title="Support activity" aria-label="Support activity" onClick={() => dialog.current?.showModal()}
        className="rounded-lg p-2 text-[#475451] hover:bg-[#EDF3F1]">
        <ChartBarIcon className="h-5 w-5" />
      </button>
      <dialog ref={dialog} aria-label="Support activity" className="m-auto w-[92%] max-w-md rounded-xl bg-white p-5 shadow-xl backdrop:bg-black/40">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Support activity</h2>
          <button aria-label="Close activity" onClick={() => dialog.current?.close()} className="rounded-lg p-1 hover:bg-[#F6F6F7]"><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <h3 className="mb-2 mt-4 text-sm font-medium text-[#006E52]">Last 7 days</h3>
        {support ? (
          <dl className="divide-y divide-[#E1E3E5] text-sm">
            {[
              ['Median first reply', duration(support.median_first_reply_seconds)],
              ['Handoffs answered', support.answered + ' of ' + support.handoffs],
              ['AI failure handoffs', support.ai_failures],
              ['Customer-requested handoffs', support.handoffs - support.ai_failures],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3 py-2.5">
                <dt>{label}</dt>
                <dd className="shrink-0 font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        ) : <p className="py-2 text-sm text-[#626D6A]">Handoff metrics unavailable</p>}
        <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-[#F2F7F5] p-4">
          {[['Customers', stats.total_users], ['Chats', stats.total_sessions], ['Messages', stats.total_messages], ['Sent today', stats.messages_today]].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-[#52645E]">{label}</dt>
              <dd className="text-lg font-semibold tabular-nums">{value.toLocaleString()}</dd>
            </div>
          ))}
        </dl>
      </dialog>
    </>
  )
}
