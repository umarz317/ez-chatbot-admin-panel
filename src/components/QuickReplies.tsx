import { useRef, useState } from 'react'
import { BoltIcon, PencilSquareIcon, PlusIcon, XMarkIcon } from '@heroicons/react/24/outline'

const key = 'ezx-quick-replies'
const defaults = [
  { title: 'Order number', text: 'Could you share your order number so I can check the status for you?' },
  { title: 'Design file', text: 'Could you upload the original design and let me know which colors and sizes you need?' },
  { title: 'Checking details', text: 'Thanks for your patience. I’m checking the details for you now.' },
]
const field = 'w-full rounded-lg border border-[#C9CCCF] p-2 text-sm focus:outline-[#008060]'

export function QuickReplies({ onInsert, disabled }: { onInsert: (text: string) => void; disabled: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [replies, setReplies] = useState<typeof defaults>(() => JSON.parse(localStorage.getItem(key) || 'null') ?? defaults)
  const [editing, setEditing] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')

  function edit(index: number) {
    setEditing(index)
    setTitle(replies[index]?.title ?? '')
    setText(replies[index]?.text ?? '')
  }

  function save(next: typeof replies) {
    localStorage.setItem(key, JSON.stringify(next))
    setReplies(next)
    setEditing(null)
  }

  return (
    <>
      <button type="button" disabled={disabled} onClick={() => dialog.current?.showModal()}
        className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-[#006E52] hover:bg-[#E8F6F1] disabled:opacity-50">
        <BoltIcon className="h-4 w-4" /> Quick replies
      </button>
      <dialog ref={dialog} aria-label="Quick replies" onClose={() => setEditing(null)}
        className="m-auto max-h-[85dvh] w-[92%] max-w-md rounded-xl bg-white p-4 shadow-xl backdrop:bg-black/40">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">{editing === null ? 'Quick replies' : replies[editing] ? 'Edit reply' : 'New reply'}</h2>
          <button aria-label="Close quick replies" onClick={() => dialog.current?.close()} className="rounded p-1 hover:bg-[#F6F6F7]"><XMarkIcon className="h-5 w-5" /></button>
        </div>
        {editing === null ? (
          <>
            {replies.map((reply, index) => (
              <div key={index} className="flex items-center border-t border-[#E1E3E5]">
                <button className="min-w-0 flex-1 rounded-lg p-2 text-left text-sm hover:bg-[#F2F7F5]"
                  onClick={() => { dialog.current?.close(); onInsert(reply.text) }}>
                  <span className="block truncate font-medium">{reply.title}</span>
                  <span className="line-clamp-2 break-words text-xs text-[#52645E]">{reply.text}</span>
                </button>
                <button aria-label={'Edit ' + reply.title} onClick={() => edit(index)} className="rounded-lg p-2 text-[#52645E] hover:bg-[#F2F7F5]"><PencilSquareIcon className="h-5 w-5" /></button>
              </div>
            ))}
            <button onClick={() => edit(replies.length)} className="mt-2 flex items-center gap-1 rounded-lg p-2 text-sm font-medium text-[#006E52] hover:bg-[#E8F6F1]">
              <PlusIcon className="h-4 w-4" /> New reply
            </button>
          </>
        ) : (
          <form className="space-y-3" onSubmit={event => {
            event.preventDefault()
            const next = [...replies]
            next[editing] = { title: title.trim(), text: text.trim() }
            save(next)
          }}>
            <input aria-label="Reply title" placeholder="Title" className={field} value={title} onChange={e => setTitle(e.target.value)} />
            <textarea aria-label="Reply text" placeholder="Reply" className={field} rows={5} value={text} onChange={e => setText(e.target.value)} />
            <div className="flex items-center gap-3 text-sm">
              {replies[editing] && <button type="button" className="text-[#A0151A]" onClick={() => {
                if (window.confirm('Delete this quick reply?')) save(replies.filter((_, i) => i !== editing))
              }}>Delete</button>}
              <button type="button" className="ml-auto" onClick={() => setEditing(null)}>Cancel</button>
              <button disabled={!title.trim() || !text.trim()} className="rounded-lg bg-[#008060] px-4 py-2 text-white disabled:opacity-50">Save</button>
            </div>
          </form>
        )}
      </dialog>
    </>
  )
}
