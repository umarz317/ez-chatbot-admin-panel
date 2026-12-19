import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

export function useListNavigation(selection?: 'ticket' | 'user') {
  const [params, setParams] = useSearchParams()
  const search = params.get('q') || ''
  const [queryText, setQueryText] = useState(search.trim())
  useEffect(() => {
    const timer = window.setTimeout(() => setQueryText(search.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [search])

  const page = Math.max(1, Number.parseInt(params.get('page') || '', 10) || 1)
  const id = Number(selection && params.get(selection))
  const selectedId = Number.isSafeInteger(id) && id > 0 ? id : null

  function update(values: Record<string, string>, replace = true) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace })
  }

  function select(value: number | null) {
    if (selection) update({ [selection]: value ? String(value) : '' }, Boolean(selectedId))
  }

  function filter(values: Record<string, string>) {
    update({ page: '', ...(selection ? { [selection]: '' } : {}), ...values })
  }

  function setPage(value: number) {
    filter({ page: value > 1 ? String(value) : '' })
  }

  return { params, page, selectedId, select, filter, setPage, search, queryText }
}
