import { useEffect, useState } from 'react'

type Entry = { id: number; quantity: number }
type Basket = { entries: Entry[]; requestId: string }
const storageKey = 'voltkey.cart'
export const limit = 5

function restore(): Basket {
  const empty = { entries: [], requestId: crypto.randomUUID() }
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    // Old carts contained a plain list of offer IDs.
    const entries = Array.isArray(saved) ? saved.map(id => ({ id, quantity: 1 })) : saved?.entries
    if (!Array.isArray(entries)) return empty
    const unique = new Map<number, Entry>()
    for (const entry of entries) {
      if (Number.isSafeInteger(entry?.id) && entry.id > 0 && Number.isInteger(entry.quantity)
        && entry.quantity >= 1 && entry.quantity <= limit) unique.set(entry.id, entry)
    }
    return {
      entries: [...unique.values()].slice(0, 20),
      requestId: typeof saved.requestId === 'string' ? saved.requestId : empty.requestId,
    }
  } catch { return empty }
}

export function useCart() {
  const [basket, setBasket] = useState(restore)
  const { entries, requestId } = basket

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === storageKey) setBasket(restore())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  // Keep the same checkout ID across retries, refreshes and sign-in.
  function update(next: Entry[]) {
    const value = { entries: next, requestId: crypto.randomUUID() }
    setBasket(value)
    try { localStorage.setItem(storageKey, JSON.stringify(value)) } catch { /* Memory only. */ }
  }

  function quantity(id: number) {
    return entries.find(entry => entry.id === id)?.quantity ?? 0
  }

  function setQuantity(id: number, value: number) {
    if (!Number.isInteger(value) || value < 1 || value > limit) return
    if (quantity(id)) update(entries.map(item => item.id === id ? { id, quantity: value } : item))
    else if (entries.length < 20) update([...entries, { id, quantity: value }])
  }

  return {
    entries, requestId, quantity, setQuantity,
    count: entries.reduce((sum, item) => sum + item.quantity, 0),
    clear: () => update([]),
    remove: (id: number) => update(entries.filter(item => item.id !== id)),
    add: (id: number) => setQuantity(id, quantity(id) + 1),
    full: (id: number) => quantity(id) >= limit || (!quantity(id) && entries.length >= 20),
  }
}

export type CartState = ReturnType<typeof useCart>
