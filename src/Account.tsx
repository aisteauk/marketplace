import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { post, type Session, type User } from './session'

export function Account({ session, register }: { session: Session; register: boolean }) {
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
        navigate('/')
      } else {
        await post<User>(register ? 'auth/register' : 'auth/login', Object.fromEntries(fields))
        navigate('/account', { replace: true })
      }
      refresh()
    } catch (err) {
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
      {user ? <p>{user.email}</p> : <>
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
    {!user && <Link to={register ? '/account' : '/register'}>
      {register ? 'Already registered? Sign in' : 'Create account'}
    </Link>}
  </section>
}
