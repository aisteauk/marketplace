import type { CartState } from './useCart'
import { Link, useSearchParams } from 'react-router-dom'
import { Grid, Status } from './catalog'
import { useApi, type Product } from './api'

type Results = { items: Product[]; count: number; pages: number; page: number; platforms: string[]; regions: string[] }

export function Store({ cart }: { cart: CartState }) {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const search = new URLSearchParams(params)
  search.set('page', params.get('page') ?? '1')
  for (const key of ['min', 'max']) {
    const value = params.get(key)
    search.delete(key)
    if (value) search.set(key + 'Cents', String(Math.round(Number(value) * 100)))
  }
  const { data, previous, ...status } = useApi<Results>('/api/products?' + search)
  const { pages = 0, page = 1 } = data ?? {}

  function change(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    next.delete('page')
    setParams(next)
  }

  const sort = params.get('sort')
  return <>
    <h1>{q ? 'Results for "' + q + '"' : 'Game store'}</h1>
    <details className="catalog-filters" open>
      <summary>Filters and sorting</summary>
    <div className="filters">
      {(['platform', 'region'] as const).map(key => <select key={key} aria-label={key} value={params.get(key) ?? ''} onChange={e => change(key, e.target.value)}>
        <option value="">All {key}s</option>
        {((data ?? previous)?.[key === 'platform' ? 'platforms' : 'regions'] ?? []).map(value => <option key={value}>{value}</option>)}
      </select>)}
      {['min', 'max'].map(key => <input type="number" key={key} aria-label={key + ' price'} min="0" step="0.01"
        placeholder={key + ' €'} value={params.get(key) ?? ''} onChange={e => change(key, e.target.value)} />)}
      <select aria-label="Sort" value={sort ?? ''} onChange={e => change('sort', e.target.value)}>
        <option value="">{q ? 'Relevance' : 'Title A-Z'}</option><option value="asc">Price low to high</option><option value="desc">Price high to low</option>
      </select>
      <Link to="/store">Reset</Link>
    </div>
    </details>
    {status.error === 400 ? <p role="alert">Check the price range and filters. <Link to="/store">Reset</Link></p> :
      !data ? <Status {...status} /> : data.items.length ? <Grid cart={cart} games={data.items} /> : <p>No games match. <Link to="/store">Clear search and filters</Link></p>}
    {pages > 1 && <div className="pages">{Array.from({ length: pages }, (_,i) =>
      <button key={i} aria-current={page === i+1 ? 'page' : undefined} onClick={() => {
        params.set('page', String(i+1))
        setParams(params)
      }}>{i+1}</button>)}</div>}
  </>
}
