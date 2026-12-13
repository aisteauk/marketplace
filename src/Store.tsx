import type { CartState } from './useCart'
import { Link, useSearchParams } from 'react-router-dom'
import { Grid, Status } from './catalog'
import { useApi, type Product } from './api'

export function Store({ cart }: { cart: CartState }) {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const { data, ...status } = useApi<Product[]>('/api/products?q=' + encodeURIComponent(q))
  if (!data) return <Status {...status} />

  function change(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    next.delete('page')
    setParams(next)
  }

  const sort = params.get('sort')
  const games = data.filter(game =>
    (!params.get('platform') || params.get('platform') === game.platform) &&
    (!params.get('region') || params.get('region') === game.region) &&
    (!params.get('min') || game.priceCents >= Math.round(Number(params.get('min')) * 100)) &&
    (!params.get('max') || game.priceCents <= Math.round(Number(params.get('max')) * 100)))
  if (sort === 'asc' || sort === 'desc') games.sort((a,b) => (a.priceCents - b.priceCents) * (sort === 'asc' ? 1 : -1))
  const pages = Math.ceil(games.length / 6)
  const page = Math.max(1, Math.min(pages, parseInt(params.get('page') ?? '') || 1))
  return <>
    <h1>{q ? 'Results for "' + q + '"' : 'Game store'}</h1>
    <div className="filters">
      {(['platform', 'region'] as const).map(key => <select key={key} aria-label={key} value={params.get(key) ?? ''} onChange={e => change(key, e.target.value)}>
        <option value="">All {key}s</option>
        {[...new Set(data.map(item => item[key]))].map(value => <option key={value}>{value}</option>)}
      </select>)}
      {['min', 'max'].map(key => <input type="number" key={key} aria-label={key + ' price'} min="0" step="0.01"
        placeholder={key + ' €'} value={params.get(key) ?? ''} onChange={e => change(key, e.target.value)} />)}
      <select aria-label="Sort" value={sort ?? ''} onChange={e => change('sort', e.target.value)}>
        <option value="">{q ? 'Relevance' : 'Title A-Z'}</option><option value="asc">Price low to high</option><option value="desc">Price high to low</option>
      </select>
      <Link to="/store">Reset</Link>
    </div>
    {games.length ? <Grid cart={cart} games={games.slice((page-1)*6, page*6)} /> : <p>No games match. <Link to="/store">Clear search and filters</Link></p>}
    {pages > 1 && <div className="pages">{Array.from({ length: pages }, (_,i) =>
      <button key={i} aria-current={page === i+1 ? 'page' : undefined} onClick={() => {
        params.set('page', String(i+1))
        setParams(params)
      }}>{i+1}</button>)}</div>}
  </>
}
