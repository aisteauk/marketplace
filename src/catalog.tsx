import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ShoppingCart } from 'lucide-react'
import { price, type Product } from './api'
import { limit } from './cart'
import type { CartState } from './useCart'

export function Status({ error, retry }: { error?: number; retry?: () => void }) {
  if (error === 404) return <div className="notice">Page not found. <Link to="/store">Browse games</Link></div>
  return <div className="notice" role="status">{error ? <>Couldn't load games. <button onClick={retry}>Retry</button></> : 'Loading games…'}</div>
}

type Props = { games: Product[]; cart: CartState }

export function Grid({ games, cart }: Props) {
  return <div className="grid">{games.filter(game => game.offers?.length).map(game => <Card game={game} cart={cart} key={game.slug} />)}</div>
}

function Card({ game, cart }: { game: Product; cart: CartState }) {
  const [selected, setSelected] = useState<number>()
  const offer = game.offers.find(item => item.id === selected) ?? game.offers[0]
  const previous = offer.previousCents
  const sale = previous && previous > offer.priceCents
  const count = cart.quantity(offer.id)
  return <article className="card">
    <Link to={'/games/' + game.slug + '?offer=' + offer.id} className="card-link">
      <img src={game.artwork} alt="" />
      {sale && <span className="sale">−{Math.round(100 * (1 - offer.priceCents / previous))}%</span>}
      <h3>{game.title}</h3>
      <p>{game.platform} · {game.region}</p>
    </Link>
    <div className="body">
      <select aria-label={'Seller for ' + game.title} value={offer.id} onChange={event => setSelected(Number(event.target.value))}>
        {game.offers.map(item => <option value={item.id} key={item.id}>{item.seller} · {price(item.priceCents)}</option>)}
      </select>
      <div className="cost"><strong>{price(offer.priceCents)}</strong>{sale && <s>{price(previous)}</s>}
        {count > 0 && <Link to="/cart" aria-live="polite">{count} in cart</Link>}
      </div>
      <button className="cta" disabled={cart.full(offer.id)} onClick={() => cart.add(offer.id)}>
        <ShoppingCart size={17} />{count === limit ? 'Limit reached' : cart.full(offer.id) ? 'Cart full' : 'Add to cart'}
      </button>
    </div>
  </article>
}
