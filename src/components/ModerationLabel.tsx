export function ModerationLabel({ label }: { label?: string | null }) {
  if (!label) return null
  return <span className="inline-flex rounded-full bg-[#FFF1F0] px-2 py-0.5 text-xs font-medium text-[#A0151A]">
    {label === 'marketing_spam' ? 'Marketing / spam' : label === 'manual_block' ? 'Manually flagged' : label}
  </span>
}
