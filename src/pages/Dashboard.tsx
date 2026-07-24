import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, clearTokens } from '../api/client'

interface Me {
  id: string
  chzzk_channel_id: string
  nickname: string
  plan: string
  is_pro: boolean
  overlay_token: string
}

export default function Dashboard() {
  const navigate = useNavigate()
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState('')
  const [m0Result, setM0Result] = useState('')

  async function sendM0Test() {
    setM0Result('전송 중...')
    try {
      await api('/api/v2/auth/m0-chat-test', {
        method: 'POST',
        body: JSON.stringify({ message: '[M0 테스트] 전송 명의 확인' }),
      })
      setM0Result('✅ 전송 성공 — 치지직 채팅창에서 어느 닉네임으로 표시되는지 확인하세요!')
    } catch (e) {
      setM0Result(`❌ ${String(e)}`)
    }
  }

  useEffect(() => {
    api<Me>('/api/v2/auth/me')
      .then(setMe)
      .catch(() => {
        clearTokens()
        navigate('/', { replace: true })
      })
      .catch((e) => setError(String(e)))
  }, [navigate])

  if (error) return <div className="center-page">{error}</div>
  if (!me) return <div className="center-page">불러오는 중...</div>

  return (
    <div className="center-page">
      <div className="card">
        <h2>{me.nickname || me.chzzk_channel_id} 님</h2>
        <p>
          플랜: <strong>{me.plan}</strong>
        </p>
        <p>
          오버레이 URL: <code>/overlay/{me.overlay_token}</code>
        </p>
        <div style={{ marginTop: 16 }}>
          <button className="btn-primary" onClick={sendM0Test}>
            M0 테스트 채팅 전송
          </button>
          {m0Result && <p style={{ marginTop: 8 }}>{m0Result}</p>}
        </div>
        <p style={{ color: 'var(--color-secondary)' }}>
          룰렛/댄스/채팅/AI 챗봇 관리 페이지는 다음 마일스톤에서 추가됩니다.
        </p>
      </div>
    </div>
  )
}
