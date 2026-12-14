import { useEffect, useState } from 'react'

export type Offer = { id: number; seller: string; priceCents: number; previousCents: number | null }

export type Product = {
  offers: Offer[]
  slug: string
  title: string
  description: string
  edition: string
  operatingSystems: string[]
  platform: string
  region: string
  artwork: string
  priceCents: number
  previousCents: number | null
}

export type HomeData = {
  banner: { label: string; product: Product } | null
  best: Product[]
  featured: Product[]
  deals: Product[]
}

export type Details = {
  product: Omit<Product, "offers">
  offers: Offer[]
}

const euro = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' })
export const price = (cents: number) => euro.format(cents / 100)

type Result<T> = { url: string; data?: T; error?: number }

export function useApi<T>(url: string, delay = 0) {
  const [result, setResult] = useState<Result<T>>({ url })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(url, { signal: controller.signal })
        if (controller.signal.aborted) return
        if (!response.ok) {
          setResult({ url, error: response.status })
          return
        }
        const data: T = await response.json()
        if (!controller.signal.aborted) setResult({ url, data })
      } catch {
        if (!controller.signal.aborted) setResult({ url, error: 503 })
      }
    }, delay)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [url, delay, attempt])

  return {
    previous: result.data,
    ...(result.url === url ? result : { url }),
    retry() {
      setResult({ url })
      setAttempt(n => n + 1)
    },
  }
}

export function catalogQuery(params: URLSearchParams) {
  const search = new URLSearchParams(params)
  search.delete('page')
  for (const key of ['min', 'max']) {
    const value = search.get(key)
    search.delete(key)
    if (value) search.set(key + 'Cents', String(Math.round(Number(value) * 100)))
  }
  return search
}
