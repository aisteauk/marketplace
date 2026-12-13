import { useEffect, useState } from 'react'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, BadgePercent, CheckCircle2, ChevronRight, Gamepad2, Globe, Search, Sparkles, Zap } from 'lucide-react'
import { price, useApi, type Details, type HomeData, type Product } from './api'
import { Grid, Status } from './catalog'
import { Store } from './Store'
import { Account } from './Account'
import { useSession, type Session } from './session'
import { useCart, type CartState } from './useCart'
import { Cart, Orders } from './Purchases'
import { ShoppingCart } from 'lucide-react'
import './App.css'

function Suggestions({ query }: { query: string }) {
  const { data, error, retry } = useApi<Product[]>('/api/products?q=' + encodeURIComponent(query), 240)
  return <div className="suggestions">
    {!data ? <Status error={error} retry={retry} /> : !data.length ? <p>No games found</p> :
      data.slice(0, 4).map(game => <Link key={game.slug} to={'/games/' + game.slug}>
        <img src={game.artwork} alt="" /><span>{game.title}<br/>{game.platform} · {game.region}</span><strong>{price(game.priceCents)}</strong>
      </Link>)}
  </div>
}

function Header({ session, count }: { session: Session; count: number }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [term, setTerm] = useState(params.get('q') ?? '')
  const [open, setOpen] = useState(false)
  const query = term.trim()
  return <header><div className="wrap bar">
    <Link to="/" className="brand"><Zap fill="currentColor" />Volt<span>Key</span></Link>
    <nav><NavLink to="/">Home</NavLink><NavLink to="/store">Store</NavLink></nav>
    <form role="search" onSubmit={event => {
      event.preventDefault()
      navigate('/store' + (query ? '?q=' + encodeURIComponent(query) : ''))
    }} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }} onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}>
      <Search size={19} />
      <input type="search" maxLength={80} aria-label="Search games" placeholder="Search games…" value={term}
        onFocus={() => setOpen(true)} onChange={event => { setOpen(true); setTerm(event.target.value) }} />
      {open && query && <Suggestions query={query} />}
    </form>
    <span className="currency"><Globe size={17}/> EUR</span>
    <Link to="/cart" className="cart-link" aria-label={'Cart, ' + count + ' items'}><ShoppingCart size={19} /><b aria-live="polite">{count}</b></Link>
    <Link to="/account">{session.user ? 'Account' : 'Sign in'}</Link>
  </div></header>
}

function Home({ cart }: { cart: CartState }) {
  const { data, ...status } = useApi<HomeData>('/api/home')
  if (!data) return <Status {...status} />
  const game = data.banner?.product
  return <>
    {game && <section className="hero">
      <img src={game.artwork} alt="" />
      <div className="copy">
        <small><Sparkles size={16}/> {data.banner?.label}</small>
        <h1>{game.title}</h1>
        <p>{game.description}</p>
        <Link className="cta" to={'/games/' + game.slug}>View offers <ArrowRight size={18}/></Link>
      </div>
    </section>}
    {data.featured.length > 0 && <section>
      <div className="row"><h2><Gamepad2 /> Featured games</h2><Link to="/store">View all <ChevronRight size={16}/></Link></div>
      <Grid cart={cart} games={data.featured} />
    </section>}
    {!!data.best?.length && <section>
      <h2><Sparkles /> Best sellers</h2>
      <Grid cart={cart} games={data.best} />
    </section>}
    {data.deals.length > 0 && <section>
      <h2><BadgePercent /> Current deals</h2>
      <Grid cart={cart} games={data.deals} />
    </section>}
    {!game && !data.featured.length && !data.deals.length && <Link to="/store">Browse all games</Link>}
  </>
}

function Game({ cart }: { cart: CartState }) {
  const navigate = useNavigate()
  const { slug } = useParams()
  const { data, ...status } = useApi<Details>('/api/products/' + encodeURIComponent(slug ?? ''))
  const [params, setParams] = useSearchParams()
  const selected = Number(params.get('offer'))
  if (!data) return <Status {...status} />
  const { product, offers } = data
  const choice = offers.find(offer => offer.id === selected) ?? (params.has('offer') ? undefined : offers[0])
  return <>
    <Link to="/store">← Browse games</Link>
    <section className="details">
      <img src={product.artwork} alt="" />
      <div>
        <small>{product.platform} · {product.region} · {product.edition} edition</small>
        <h1>{product.title}</h1>
        <p>{product.description}</p>
        <h2>Seller offers</h2>
        {!offers.length && <p>No offers available yet.</p>}
        {!choice && offers.length > 0 && <p role="alert">That offer is unavailable. Select another seller.</p>}
        {offers.map(offer => <label key={offer.id}>
          <input type="radio" name="seller" checked={offer.id === choice?.id} onChange={() => setParams({ offer: String(offer.id) }, { replace: true })} />
          {offer.seller} <strong>{price(offer.priceCents)}</strong>
        </label>)}
        {choice && <button className="cta" disabled={cart.full(choice.id)}
          onClick={() => { cart.add(choice.id); navigate('/cart') }}>
          {cart.quantity(choice.id) >= 5 ? 'Limit reached' : cart.full(choice.id) ? 'Cart full' : 'Add to cart'}
        </button>}
        {choice && <p className="summary" aria-live="polite"><CheckCircle2 size={17}/> Selected {choice.seller} · {price(choice.priceCents)}</p>}
      </div>
    </section>
  </>
}

function Layout() {
  const session = useSession()
  const cart = useCart()
  const { pathname, key } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return <>
    <Header count={cart.count} key={key} session={session} />
    <main className="wrap">
      <Routes>
        <Route path="/" element={<Home cart={cart} />} />
        <Route path="/store" element={<Store cart={cart} />} />
        <Route path="/games/:slug" element={<Game cart={cart} key={pathname} />} />
        <Route path="/account" element={<Account clear={cart.clear} key="account" session={session} register={false} />} />
        <Route path="/register" element={<Account clear={cart.clear} key="register" session={session} register />} />
        <Route path="/cart" element={<Cart key={cart.entries.map(entry => entry.id).join(',')} session={session} cart={cart} />} />
        <Route path="/orders/:id?" element={<Orders />} />
        <Route path="*" element={<Status error={404} />} />
      </Routes>
    </main>
    <footer className="wrap">VoltKey · Demo marketplace · Fictional game keys</footer>
  </>
}

export default function App() {
  return <BrowserRouter><Layout /></BrowserRouter>
}
