import { apiUrl } from '../api/client'

export default function Login() {
  async function loginWithChzzk() {
    const resp = await fetch(apiUrl('/api/v2/auth/chzzk'))
    const data = await resp.json()
    window.location.href = data.auth_url
  }

  return (
    <div className="center-page">
      <div className="card" style={{ textAlign: 'center' }}>
        <h1>Chzzk Roulette Pro</h1>
        <p>치지직 후원 룰렛 + AI 챗봇</p>
        <button className="btn-primary" onClick={loginWithChzzk}>
          치지직으로 로그인
        </button>
      </div>
    </div>
  )
}
