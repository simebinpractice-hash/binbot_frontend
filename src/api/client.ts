const ACCESS_KEY = 'crp_access'
const REFRESH_KEY = 'crp_refresh'

// 프로덕션(Cloudflare Pages)에선 Railway 백엔드 절대 URL을 주입.
// 로컬 dev는 빈 값 → 상대경로로 vite proxy(→ localhost:8000)가 처리.
const API_BASE = (import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '')

/** 상대 API 경로에 백엔드 베이스를 붙인다. */
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`
}

/** WebSocket용 절대 URL. API_BASE의 http(s)를 ws(s)로 치환. */
export function wsUrl(path: string): string {
  const base = API_BASE || window.location.origin
  return `${base.replace(/^http/, 'ws')}${path}`
}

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
  const resp = await fetch(apiUrl('/api/v2/auth/refresh'), {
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

/** multipart 업로드용 — Content-Type을 지정하지 않아 브라우저가 boundary를 붙이게 한다. */
export async function apiForm<T>(path: string, form: FormData, method = 'POST', retried = false): Promise<T> {
  const access = localStorage.getItem(ACCESS_KEY)
  const resp = await fetch(apiUrl(path), {
    method,
    headers: access ? { Authorization: `Bearer ${access}` } : {},
    body: form,
  })
  if (resp.status === 401 && !retried && (await tryRefresh())) {
    return apiForm<T>(path, form, method, true)
  }
  if (!resp.ok) throw new Error(`${resp.status} ${await resp.text()}`)
  return resp.json()
}

export async function api<T>(path: string, options: RequestInit = {}, retried = false): Promise<T> {
  const access = localStorage.getItem(ACCESS_KEY)
  const resp = await fetch(apiUrl(path), {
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
