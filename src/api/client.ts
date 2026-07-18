const ACCESS_KEY = 'crp_access'
const REFRESH_KEY = 'crp_refresh'

export function saveTokens(access: string, refresh: string) {
  localStorage.setItem(ACCESS_KEY, access)
  localStorage.setItem(REFRESH_KEY, refresh)
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_KEY)
  localStorage.removeItem(REFRESH_KEY)
}

async function tryRefresh(): Promise<boolean> {
  const refresh = localStorage.getItem(REFRESH_KEY)
  if (!refresh) return false
  const resp = await fetch('/api/v2/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refresh }),
  })
  if (!resp.ok) {
    clearTokens()
    return false
  }
  const data = await resp.json()
  saveTokens(data.access_token, data.refresh_token)
  return true
}

export async function api<T>(path: string, options: RequestInit = {}, retried = false): Promise<T> {
  const access = localStorage.getItem(ACCESS_KEY)
  const resp = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(access ? { Authorization: `Bearer ${access}` } : {}),
      ...options.headers,
    },
  })
  if (resp.status === 401 && !retried && (await tryRefresh())) {
    return api<T>(path, options, true)
  }
  if (!resp.ok) throw new Error(`${resp.status} ${await resp.text()}`)
  return resp.json()
}
