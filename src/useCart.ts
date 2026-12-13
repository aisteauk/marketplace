import { useEffect, useState } from 'react'
import { limit, parseCart, withQuantity, type Entry } from './cart'

const storageKey = 'voltkey.cart'

function restore() {
  try { return parseCart(localStorage.getItem(storageKey)) } catch { return parseCart(null) }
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
    const next = withQuantity(entries, id, value)
    if (next !== entries) update(next)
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
