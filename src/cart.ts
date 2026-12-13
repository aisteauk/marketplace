export type Entry = { id: number; quantity: number }
type Basket = { entries: Entry[]; requestId: string }
export const limit = 5

export function parseCart(raw: string | null): Basket {
  const empty = { entries: [], requestId: crypto.randomUUID() }
  try {
    const saved = JSON.parse(raw ?? 'null')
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
      requestId: typeof saved.requestId === 'string' &&
        /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(saved.requestId) ? saved.requestId : empty.requestId,
    }
  } catch { return empty }
}

export function withQuantity(entries: Entry[], id: number, quantity: number): Entry[] {
  if (!Number.isSafeInteger(id) || id < 1 || !Number.isInteger(quantity) || quantity < 1 || quantity > limit) return entries
  if (entries.some(item => item.id === id)) {
    return entries.map(item => item.id === id ? { id, quantity } : item)
  }
  return entries.length < 20 ? [...entries, { id, quantity }] : entries
}
