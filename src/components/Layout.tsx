import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api, clearTokens } from '../api/client'

export interface Me {
  id: string
  chzzk_channel_id: string
  nickname: string
  plan: string
  is_pro: boolean
  overlay_token: string
  share_token: string
  is_admin: boolean
}

const MeContext = createContext<Me | null>(null)

export function useMe(): Me | null {
  return useContext(MeContext)
}

export default function Layout({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [me, setMe] = useState<Me | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    api<Me>('/api/v2/auth/me')
      .then(setMe)
      .catch(() => {
        setFailed(true)
        clearTokens()
        navigate('/', { replace: true })
      })
  }, [navigate])

  function logout() {
    clearTokens()
    navigate('/', { replace: true })
  }

  const nav = (path: string, label: string) => (
    <Link to={path} className={location.pathname === path ? 'active' : ''}>
      {label}
    </Link>
  )

  return (
    <MeContext.Provider value={me}>
      <header className="topbar">
        <Link to="/dashboard" className="topbar-logo">
          빈봇<i>.</i>
        </Link>
        <nav className="topbar-nav">
          {nav('/dashboard', '대시보드')}
          {nav('/chat-bot', '채팅봇')}
          {nav('/ai-bot', 'AI 챗봇')}
          {nav('/history', '스핀 이력')}
          {nav('/settings', '설정')}
          {me?.is_admin && nav('/admin', '관리자')}
        </nav>
        <span className="topbar-spacer" />
        <span className="topbar-user">
          {me && (
            <>
              <span className="plan-chip">{me.is_pro ? 'PRO' : 'FREE'}</span>
              {me.nickname || me.chzzk_channel_id}
            </>
          )}
          <button className="btn-small" onClick={logout}>
            로그아웃
          </button>
        </span>
      </header>
      {failed ? null : children}
    </MeContext.Provider>
  )
}
