import { useApi } from './api'

export type User = { id: number; email: string }

export async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error ?? 'Request failed.')
  return data
}

export function useSession() {
  const { data: user, error, retry } = useApi<User>('/api/auth/me')
  return { user, error, refresh: retry, loading: !user && !error }
}

export type Session = ReturnType<typeof useSession>
