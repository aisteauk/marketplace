import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import type { CartState } from './useCart'
import { Grid, Status } from './catalog'
import { catalogQuery, useApi, type Product } from './api'
import './Store.css'

type Results = {
  items: Product[]
  count: number
  pages: number
  page: number
  platforms: string[]
  regions: string[]
  operatingSystems: string[]
}

const categories = [
  ['region', 'Region', 'regions'],
  ['os', 'Operating system', 'operatingSystems'],
  ['platform', 'Platform', 'platforms'],
] as const
const filterKeys = ['min', 'max', 'region', 'os', 'platform', 'discounted']

function chipLabel(key: string, value: string) {
  if (key === 'min') return 'From €' + value
  if (key === 'max') return 'Up to €' + value
  if (key === 'discounted') return 'Discounted only'
  return value
}

export function Store({ cart }: { cart: CartState }) {
  const [params, setParams] = useSearchParams()
  const [expanded, setExpanded] = useState(false)
  const [maxDraft, setMaxDraft] = useState<string>()
  const [priceHint, setPriceHint] = useState('')
  const q = params.get('q') ?? ''
  const search = catalogQuery(params)
  search.set('page', params.get('page') ?? '1')
  const sort = params.get('sort') || (q ? '' : 'popular')
  search.set('sort', sort)
  const { data, previous, ...status } = useApi<Results>('/api/products?' + search, 100)
  const options = data ?? previous
  const active = [...params.entries()].filter(([key, value]) => filterKeys.includes(key) && value && value !== 'false')

  function update(key: string, value: string, multiple = false) {
    const next = new URLSearchParams(params)
    if (multiple) {
      if (next.getAll(key).includes(value)) next.delete(key, value)
      else next.append(key, value)
    } else if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next)
  }

  function changePrice(key: string, raw: string) {
    const normalized = raw.replace(',', '.')
    const value = normalized === '.' ? '0.' : normalized
    if (!/^\d{0,8}(\.\d{0,2})?$/.test(value)) return
    const min = key === 'min' ? value : params.get('min')
    const max = key === 'max' ? value : params.get('max')
    if (min && max && Number(min) > Number(max)) {
      // Allow the first digit of a larger maximum, e.g. typing 20 after a minimum of 15.
      if (key === 'max') setMaxDraft(value)
      setPriceHint('Minimum price cannot exceed maximum price.')
      return
    }
    resetPriceEdit()
    update(key, value)
  }

  function resetPriceEdit() {
    setMaxDraft(undefined)
    setPriceHint('')
  }

  function clear() {
    const next = new URLSearchParams(params)
    for (const key of filterKeys) next.delete(key)
    next.delete('page')
    setParams(next)
  }

  return <div className="store">
    <div className="store-heading">
      <h1>{q ? 'Results for “' + q + '”' : 'Game store'}</h1>
      <span role="status">{data && data.count + (data.count === 1 ? ' game' : ' games')}</span>
    </div>
    <div className="store-layout">
      <div className="filter-panel">
        <div className="filter-heading">
          <h2><SlidersHorizontal size={19}/> Filters</h2>
          <button className="filter-toggle" aria-expanded={expanded} aria-controls="filters" onClick={() => setExpanded(!expanded)}>
            <SlidersHorizontal size={17}/> Filters {active.length > 0 && '(' + active.length + ')'} <ChevronDown size={16}/>
          </button>
          <button className="clear" onClick={clear} disabled={!active.length}>Clear all</button>
        </div>
        <div id="filters" className={expanded ? 'filter-groups expanded' : 'filter-groups'}>
          <details open>
            <summary>Price range <ChevronDown size={16}/></summary>
            <div className="bounds">
              {['min', 'max'].map(key => <label key={key}>
                <span>{key === 'min' ? 'Min' : 'Max'} (€)</span>
                <input inputMode="decimal" aria-label={key + ' price'} placeholder="0.00"
                  value={key === 'max' && maxDraft !== undefined ? maxDraft : params.get(key) ?? ''}
                  aria-describedby={priceHint ? 'price-hint' : undefined}
                  onBlur={resetPriceEdit}
                  onChange={event => changePrice(key, event.target.value)} />
              </label>)}
            </div>
            {priceHint && <p id="price-hint" role="alert">{priceHint}</p>}
          </details>
          {categories.map(([key, label, list]) => <details key={key} open>
            <summary>{label} <ChevronDown size={16}/></summary>
            {[...new Set([...(options?.[list] ?? []), ...params.getAll(key)])].map(value =>
              <label key={value}><input type="checkbox" name={key} value={value}
                checked={params.getAll(key).includes(value)} onChange={() => update(key, value, true)} />{value}</label>)}
            {data && !data[list].length && !params.has(key) && <p>No options for this search</p>}
          </details>)}
          <details open>
            <summary>Discounted products <ChevronDown size={16}/></summary>
            <label><input type="checkbox" name="discounted" checked={params.get('discounted') === 'true'}
              onChange={event => update('discounted', event.target.checked ? 'true' : '')} />Discounted only</label>
          </details>
        </div>
      </div>
      <div className="results">
        <div className="tools">
          <div className="chips">
            {active.map(([key, value]) => <button key={key+value} aria-label={'Remove ' + chipLabel(key, value)}
              onClick={() => update(key, value, true)}>{chipLabel(key, value)} <X size={14}/></button>)}
          </div>
          <label className="sort">Sort by
            <select aria-label="Sort" value={sort} onChange={event => update('sort', event.target.value)}>
              {q && <option value="">Relevance</option>}
              <option value="popular">Popularity</option>
              <option value="az">A–Z</option>
              <option value="za">Z–A</option>
              <option value="discount">Highest discount</option>
              <option value="asc">Price: lowest to highest</option>
              <option value="desc">Price: highest to lowest</option>
            </select>
          </label>
        </div>
        {status.error === 400 ? <p role="alert">Check the price range and filters. <Link to="/store">Reset</Link></p> :
          !data ? <Status {...status} /> : data.items.length ? <Grid cart={cart} games={data.items} /> :
            <p className="empty">No games match. <Link to="/store">Clear search and filters</Link></p>}
        {data && data.pages > 1 && <div className="pages">{Array.from({ length: data.pages }, (_, i) =>
          <button key={i} aria-current={data.page === i+1 ? 'page' : undefined}
            onClick={() => update('page', String(i+1))}>{i+1}</button>)}</div>}
      </div>
    </div>
  </div>
}
