import { apiUrl } from '../api/client'

export default function Login() {
  async function loginWithChzzk() {
    const resp = await fetch(apiUrl('/api/v2/auth/chzzk'))
    const data = await resp.json()
    window.location.href = data.auth_url
  }

  return (
    <div>
      <section className="hero">
        <div className="hero-logo">BINBOT</div>
        <h1>
          치지직 방송을 위한
          <br />
          올인원 <i>봇 매니저</i>
        </h1>
        <p>
          후원 룰렛부터 댄스 룰렛, 방송을 알아듣는 AI 챗봇까지 — 로그인 한 번이면 봇 계정이 내 채널의
          매니저가 됩니다.
        </p>
        <button className="btn-primary" onClick={loginWithChzzk}>
          치지직으로 시작하기
        </button>
        <div className="hero-note">봇 설치·프로그램 실행 없음 · OBS 오버레이 URL 하나로 연동</div>
      </section>

      <section className="features">
        <div className="feature">
          <span className="emoji">🎰</span>
          <h3>후원 룰렛</h3>
          <p>
            후원 금액에 맞춰 자동으로 룰렛이 돌아갑니다. 확률·천장·보너스 연차까지, 결과는 봇이 채팅으로
            정리해드려요.
          </p>
        </div>
        <div className="feature">
          <span className="emoji">💃</span>
          <h3>댄스 룰렛</h3>
          <p>
            "댄스룰렛" 후원이 오면 랜덤 댄스가 당첨되고, 등록해둔 노래가 방송 화면에서 자동으로
            재생됩니다.
          </p>
        </div>
        <div className="feature">
          <span className="emoji">🤖</span>
          <h3>AI 챗봇</h3>
          <p>
            방송 음성을 알아듣고 맥락에 맞는 채팅을 쳐주는 AI 마스코트. 후원 리액션, 침묵 깨기, 호명
            응답까지.
          </p>
        </div>
      </section>
    </div>
  )
}
