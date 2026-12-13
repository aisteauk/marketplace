import { useState } from 'react'

const storageKey = 'voltkey.cart'
export function useCart() {
  const [ids, setIds] = useState<number[]>(() => {
    try {
      const items: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
      if (Array.isArray(items)) return [...new Set<number>(items.filter(id => Number.isSafeInteger(id) && id > 0))].slice(0, 20)
    } catch { /* Use memory when storage is disabled. */ }
    return []
  })

  function update(next: number[]) {
    setIds(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* Memory only. */ }
  }

  return {
    ids,
    clear: () => update([]),
    remove: (id: number) => update(ids.filter(item => item !== id)),
    add: (id: number) => {
      if (!ids.includes(id) && ids.length < 20) update([...ids, id])
    },
  }
}

export type CartState = ReturnType<typeof useCart>
