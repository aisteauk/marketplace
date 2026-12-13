import { useEffect, useState } from 'react'
import { Check, CheckCircle2, Copy, Minus, Plus, Trash2 } from 'lucide-react'
import { limit } from './useCart'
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
  artwork: string
  quantity: number
  keys?: string[]
}
type Quote = { items: Line[]; totalCents: number }
type Order = { id: number; totalCents: number; paidAt: string }

function ProductInfo({ item }: { item: Line }) {
  return <div className="item-info">
    <img src={item.artwork} alt="" />
    <div><h3>{item.title}</h3>
      <p>{item.platform} · {item.region} · {item.edition}</p>
      <p>Sold by {item.seller}</p>
      <span>{price(item.priceCents)} each</span>
    </div>
  </div>
}

function DigitalKey({ value }: { value: string }) {
  const [message, setMessage] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setMessage('Copied')
    } catch {
      setMessage('Select key to copy')
    }
  }
  return <div className="key">
    <code>{value}</code>
    <button onClick={copy} aria-live="polite">
      {message === 'Copied' ? <Check size={16}/> : <Copy size={16}/>} {message || 'Copy key'}
    </button>
  </div>
}

export function Cart({ cart, session }: { cart: CartState; session: Session }) {
  const navigate = useNavigate()
  const [quote, setQuote] = useState<Quote>()
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  const [paying, setPaying] = useState(false)
  const [decline, setDecline] = useState(false)
  const [busy, checking] = useState(false)
  const { entries } = cart

  useEffect(() => {
    if (!entries.length) return
    let current = true
    post<Quote>('cart/quote', {
      ids: entries.map(entry => entry.id),
      quantities: entries.map(entry => entry.quantity),
    }).then(data => {
      if (current) setQuote(data)
    }).catch(() => {
      if (current) {
        setQuote(undefined)
        setError('Could not load prices.')
      }
    }).finally(() => { if (current) checking(false) })
    return () => { current = false }
  }, [entries, attempt])

  function adjust(id: number, quantity: number) {
    setError('')
    checking(true)
    cart.setQuantity(id, quantity)
  }

  async function pay() {
    if (!quote || paying || busy) return
    setPaying(true)
    setError('')
    try {
      const result = await post<{ id: number }>('checkout', {
        ids: quote.items.map(item => item.id),
        prices: quote.items.map(item => item.priceCents),
        quantities: quote.items.map(item => item.quantity),
        requestId: cart.requestId,
        decline,
      })
      cart.clear()
      navigate('/orders/' + result.id, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment unavailable.')
      if (err instanceof ApiError && err.status === 409) {
        setQuote(undefined)
        retry(n => n + 1)
      }
      if (err instanceof ApiError && err.status === 401) session.refresh()
    } finally {
      setPaying(false)
    }
  }

  const missing = entries.filter(entry => !quote?.items.some(item => item.id === entry.id))
  const total = quote?.items.reduce((sum, item) => sum + cart.quantity(item.id) * item.priceCents, 0) ?? 0
  const stale = busy || quote?.items.some(item => cart.quantity(item.id) !== item.quantity)
  return <>
    <h1>Your cart <span className="muted">({cart.count})</span></h1>
    {!entries.length ? <p>Your cart is empty. <Link to="/store">Browse games</Link></p> : <>
      {error && <p role="alert">{error}</p>}
      {!quote ? error ? <button onClick={() => { setError(''); retry(n => n+1) }}>Retry</button> : <p>Checking prices…</p> :
        <div className="checkout">
          <div>
            {quote.items.map(item => {
              const qty = cart.quantity(item.id)
              return <article className="basket-line" key={item.id}>
                <ProductInfo item={item} />
                <div className="line-actions">
                  <div className="stepper">
                    <button aria-label="Decrease quantity" disabled={paying || qty <= 1} onClick={() => adjust(item.id, qty-1)}><Minus size={16}/></button>
                    <output>{qty}</output>
                    <button aria-label="Increase quantity" disabled={paying || qty >= limit} onClick={() => adjust(item.id, qty+1)}><Plus size={16}/></button>
                  </div>
                  <strong>{price(item.priceCents * qty)}</strong>
                  <button disabled={paying} className="remove" onClick={() => cart.remove(item.id)}><Trash2 size={16}/> Remove</button>
                </div>
              </article>
            })}
            {missing.map(entry => <article className="basket-line" key={entry.id}>Offer #{entry.id} unavailable. <button onClick={() => cart.remove(entry.id)}>Remove</button></article>)}
            <Link to="/store">← Continue shopping</Link>
          </div>
          <aside>
            <h2>Order summary</h2>
            <p>{cart.count} digital {cart.count === 1 ? 'key' : 'keys'}</p>
            <div className="row" aria-live="polite">Total <strong>{price(total)}</strong></div>
            {missing.length ? <p>Remove unavailable offers before checkout.</p> : session.user ? <>
              <label><input type="checkbox" checked={decline} disabled={paying}
                onChange={e => setDecline(e.target.checked)} /> Simulate a declined payment</label>
              <button className="cta" disabled={paying || stale} onClick={pay}>
                {paying ? 'Processing…' : 'Simulate payment'}
              </button>
            </> : !session.loading && <Link className="cta" to="/account?return=cart">Sign in to checkout</Link>}
            <p>Demo only. No charges or redeemable keys.</p>
          </aside>
        </div>}
    </>}
  </>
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
    <h1>Order confirmed</h1>
    <div className="payment">
      <small><CheckCircle2 size={18}/> Payment successful</small>
      <h2>Order #{data.order.id}</h2>
      <p>{new Date(data.order.paidAt).toLocaleString()}</p>
      <div className="row">Simulated payment · EUR <strong>{price(data.order.totalCents)}</strong></div>
      <p>No money was charged. Demo keys cannot be redeemed.</p>
    </div>
    {data.items.map(item => <article className="receipt" key={item.id}>
      <ProductInfo item={item} />
      <div className="row">Quantity {item.quantity} <strong>{price(item.priceCents * item.quantity)}</strong></div>
      {item.keys?.map(key => <DigitalKey value={key} key={key} />)}
    </article>)}
    <Link to="/store">Continue shopping</Link>
  </section>
}
