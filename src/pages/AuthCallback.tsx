import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { saveTokens } from '../api/client'

export default function AuthCallback() {
  const navigate = useNavigate()

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1))
    const access = params.get('access')
    const refresh = params.get('refresh')
    if (access && refresh) {
      saveTokens(access, refresh)
      window.location.hash = ''
      navigate('/dashboard', { replace: true })
    } else {
      navigate('/', { replace: true })
    }
  }, [navigate])

  return <div className="center-page">로그인 처리 중...</div>
}
