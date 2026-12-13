import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { price, type Product } from './api'

export function Status({ error, retry }: { error?: number; retry?: () => void }) {
  if (error === 404) return <div className="notice">Page not found. <Link to="/store">Browse games</Link></div>
  return <div className="notice" role="status">{error ? <>Couldn’t load games. <button onClick={retry}>Retry</button></> : 'Loading games…'}</div>
}

export function Grid({ games }: { games: Product[] }) {
  return <div className="grid">{games.map(game => {
    const previous = game.previousCents
    const sale = previous && previous > game.priceCents
    return <Link key={game.slug} className="card" to={'/games/' + game.slug}>
      <img src={game.artwork} alt="" />
      {sale && <span className="sale">−{Math.round(100 * (1 - game.priceCents / previous))}%</span>}
      <div className="body">
        <h3>{game.title}</h3>
        <p>{game.platform} · {game.region}</p>
        <div className="cost">From {sale && <s>{price(previous)}</s>} <strong>{price(game.priceCents)}</strong><ArrowUpRight size={18}/></div>
      </div>
    </Link>
  })}</div>
}
