import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { price, useApi } from './api'
import { ApiError, post, type Session } from './session'
import type { CartState } from './useCart'
import { Status } from './catalog'

type Line = {
  id: number
  title: string
  seller: string
  platform: string
  edition: string
  region: string
  priceCents: number
  key?: string
}
type Quote = { items: Line[]; totalCents: number }
type Order = { id: number; totalCents: number; paidAt: string }

function Item({ item }: { item: Line }) {
  return <div className="purchase-line">
    <div><h3>{item.title}</h3>
      <p>{item.platform} · {item.region} · {item.edition}</p>
      <p>Sold by {item.seller}</p>
      {item.key && <code>{item.key}</code>}
    </div>
    <strong>{price(item.priceCents)}</strong>
  </div>
}

export function Cart({ cart, session }: { cart: CartState; session: Session }) {
  const navigate = useNavigate()
  const [quote, setQuote] = useState<Quote>()
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  const [paying, setPaying] = useState(false)
  const [decline, setDecline] = useState(false)
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const { ids } = cart

  useEffect(() => {
    if (!ids.length) return
    let current = true
    post<Quote>('cart/quote', { ids })
      .then(data => { if (current) setQuote(data) })
      .catch(() => { if (current) setError('Could not load prices.') })
    return () => { current = false }
  }, [ids, attempt])

  async function pay() {
    if (!quote || paying) return
    setPaying(true)
    setError('')
    const retryKey = 'voltkey.payment.' + session.user?.id + '.' + ids.join('-')
    try {
      let attemptId: string = requestId
      try {
        attemptId = sessionStorage.getItem(retryKey) ?? requestId
        sessionStorage.setItem(retryKey, attemptId)
      } catch { /* Reuse the in-memory ID if browser storage is disabled. */ }
      const result = await post<{ id: number }>('checkout', {
        ids: quote.items.map(item => item.id),
        prices: quote.items.map(item => item.priceCents),
        requestId: attemptId,
        decline,
      })
      try { sessionStorage.removeItem(retryKey) } catch { /* Storage unavailable. */ }
      cart.clear()
      navigate('/orders/' + result.id, { replace: true })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Payment unavailable.'
      setError(message)
      if (err instanceof ApiError && err.status === 409) {
        try { sessionStorage.removeItem(retryKey) } catch { /* Storage unavailable. */ }
        setQuote(undefined)
        setRequestId(crypto.randomUUID())
        retry(n => n + 1)
      }
      if (err instanceof ApiError && err.status === 401) session.refresh()
    } finally {
      setPaying(false)
    }
  }

  const missing = ids.filter(id => !quote?.items.some(item => item.id === id))
  return <section className="purchases">
    <h1>Your cart</h1>
    {!ids.length ? <p>Your cart is empty. <Link to="/store">Browse games</Link></p> : <>
      {error && <p role="alert">{error}</p>}
      {!quote ? error ? <button onClick={() => { setError(''); retry(n => n+1) }}>Retry</button> : <p>Checking prices…</p> : <>
        {quote.items.map(item => <article key={item.id}>
          <Item item={item} />
          <button disabled={paying} onClick={() => { setError(''); cart.remove(item.id) }}>Remove</button>
        </article>)}
        {missing.map(id => <article key={id}>Offer unavailable. <button onClick={() => cart.remove(id)}>Remove</button></article>)}
        <h2>Total {price(quote.totalCents)}</h2>
        <p>One demo key per offer. No real payment or redeemable keys.</p>
        {session.user ? <>
          <label><input type="checkbox" checked={decline} disabled={paying}
            onChange={e => setDecline(e.target.checked)} /> Simulate a declined payment</label>
          <button className="cta" disabled={paying || !!missing.length} onClick={pay}>
            {paying ? 'Processing…' : 'Simulate payment'}
          </button>
        </> : !session.loading && <Link className="cta" to="/account?return=cart">Sign in to checkout</Link>}
      </>}
    </>}
  </section>
}

export function Orders() {
  const { id } = useParams()
  if (id) return <Receipt id={id} />
  return <History />
}

function History() {
  const { data, ...status } = useApi<Order[]>('/api/orders')
  if (status.error === 401) return <Link to="/account">Sign in to view orders</Link>
  if (!data) return <Status {...status} />
  return <section className="purchases">
    <h1>Order history</h1>
    {!data.length && <p>No purchases yet. <Link to="/store">Browse games</Link></p>}
    {data.map(order => <Link key={order.id} className="purchase-line" to={'/orders/' + order.id}>
      <div>Order #{order.id}<p>{new Date(order.paidAt).toLocaleString()}</p></div>
      <strong>{price(order.totalCents)}</strong>
    </Link>)}
  </section>
}

function Receipt({ id }: { id: string }) {
  const { data, ...status } = useApi<{ order: Order; items: Line[] }>('/api/orders/' + encodeURIComponent(id))
  if (status.error === 401) return <Link to="/account">Sign in to view orders</Link>
  if (!data) return <Status {...status} />
  return <section className="purchases">
    <Link to="/orders">Order history</Link>
    <h1>Order #{data.order.id}</h1>
    <p>Simulated payment complete. These demo keys cannot be redeemed.</p>
    {data.items.map(item => <Item key={item.id} item={item} />)}
    <h2>Total {price(data.order.totalCents)}</h2>
  </section>
}
