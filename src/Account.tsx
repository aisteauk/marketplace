import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError, post, type Session, type User } from './session'

export function Account({ session, register, clear }: { clear: () => void; session: Session; register: boolean }) {
  const [params] = useSearchParams()
  const back = params.get('return') === 'cart' ? '?return=cart' : ''
  const navigate = useNavigate()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const { user, refresh, loading, error } = session
  const heading = register ? 'Create account' : 'Sign in'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setMessage('')
    try {
      if (user) {
        await post('auth/logout', {})
        clear()
        navigate('/')
      } else {
        await post<User>(register ? 'auth/register' : 'auth/login', Object.fromEntries(fields))
        navigate(back ? '/cart' : '/account', { replace: true })
      }
      refresh()
    } catch (err) {
      if (user && err instanceof ApiError && err.status === 401) {
        clear()
        refresh()
        setMessage('Your session expired. Sign in again.')
        return
      }
      setMessage(err instanceof Error ? err.message : 'Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <p role="status">Checking session…</p>
  if (error && error !== 401) return <p>Account unavailable. <button onClick={refresh}>Retry</button></p>

  return <section className="account">
    <small>VoltKey</small>
    <h1>{user ? 'My account' : heading}</h1>
    <form onSubmit={submit}>
      {user ? <><p>{user.email}</p><Link to="/orders">Order history</Link></> : <>
        <label>Email address
          <input type="email" name="email" required autoComplete="email" maxLength={254} />
        </label>
        <label>Password
          <input type="password" name="password" required minLength={12}
            autoComplete={register ? 'new-password' : 'current-password'} />
        </label>
        {register && <p>Use at least 12 characters. Choose a password just for this demo.</p>}
      </>}
      {message && <p role="alert">{message}</p>}
      <button className="cta" disabled={busy}>{user ? 'Sign out' : heading}</button>
    </form>
    {!user && <Link to={(register ? '/account' : '/register') + back}>
      {register ? 'Already registered? Sign in' : 'Create account'}
    </Link>}
  </section>
}
