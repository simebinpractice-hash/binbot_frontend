import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import Layout, { useMe } from '../components/Layout'
import RouletteManagerCard from '../components/RouletteManager'

const alertClass = (msg: string) => `alert ${/^[✅🎰💃]/u.test(msg) ? 'ok' : 'error'}`

export default function Dashboard() {
  return (
    <Layout>
      <DashboardBody />
    </Layout>
  )
}

function DashboardBody() {
  const me = useMe()
  if (!me) return <div className="page">불러오는 중...</div>

  return (
    <div className="page">
      <h1 className="page-title">대시보드</h1>
      <p className="page-sub">{me.nickname || me.chzzk_channel_id}님의 방송 도구를 관리하세요</p>
      <div className="page-grid">
        <div className="stack">
          <RouletteManagerCard />
        </div>
        <div className="stack">
          <BroadcastCard overlayToken={me.overlay_token} />
          <QueueRemoteCard />
          <ShareTableCard shareToken={me.share_token} />
          <AiPromoCard />
        </div>
      </div>
    </div>
  )
}

/* ── 방송 연결 (오버레이 URL + 세션 상태) ── */

function BroadcastCard({ overlayToken }: { overlayToken: string }) {
  const [status, setStatus] = useState<{
    running: boolean
    connected: boolean
    subscribed: boolean
    last_error: string | null
  } | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let stop = false
    async function refresh() {
      try {
        const s = await api<typeof status>('/api/v2/chzzk-session/status')
        if (!stop) setStatus(s)
      } catch {
        if (!stop) setStatus(null)
      }
    }
    refresh()
    const t = setInterval(refresh, 10000)
    return () => {
      stop = true
      clearInterval(t)
    }
  }, [])

  const overlayUrl = `${window.location.origin}/overlay/${overlayToken}`

  function copy() {
    navigator.clipboard.writeText(overlayUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="card">
      <div className="card-header">
        <div className="card-icon">📡</div>
        <div>
          <h3 className="card-title">방송 연결</h3>
          <p className="card-desc">OBS에 오버레이를 추가하면 모든 기능이 켜집니다</p>
        </div>
      </div>

      <div className="copy-field">
        <code>{overlayUrl}</code>
        <button className="btn-small" onClick={copy}>
          {copied ? '✓ 복사됨' : '복사'}
        </button>
      </div>
      <p style={{ fontSize: 12, color: 'var(--color-text-dim)', margin: '8px 0 14px' }}>
        OBS → 소스 추가 → 브라우저 → 위 URL 붙여넣기 (800×600 권장)
      </p>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {status === null ? (
          <span className="pill">상태 확인 중</span>
        ) : (
          <>
            <span className={`pill ${status.running ? 'on' : ''}`}>
              세션 {status.running ? '가동' : '대기'}
            </span>
            <span className={`pill ${status.connected ? 'on' : ''}`}>
              치지직 {status.connected ? '연결됨' : '연결 안 됨'}
            </span>
            <span className={`pill ${status.subscribed ? 'on' : ''}`}>
              후원 {status.subscribed ? '구독 중' : '구독 전'}
            </span>
          </>
        )}
      </div>
      {status?.last_error && <div className="alert error">{status.last_error}</div>}
    </div>
  )
}

/* ── 확률표 공유 ── */

function ShareTableCard({ shareToken }: { shareToken: string }) {
  const [copied, setCopied] = useState(false)
  const tableUrl = `${window.location.origin}/table/${shareToken}`

  function copy() {
    navigator.clipboard.writeText(tableUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="card">
      <div className="card-header">
        <div className="card-icon">📊</div>
        <div>
          <h3 className="card-title">확률표 공유</h3>
          <p className="card-desc">시청자용 공개 확률표 — 카페·공지에 붙여넣으세요</p>
        </div>
      </div>
      <div className="copy-field">
        <code>{tableUrl}</code>
        <button className="btn-small" onClick={copy}>
          {copied ? '✓ 복사됨' : '복사'}
        </button>
      </div>
      <p style={{ fontSize: 12, color: 'var(--color-text-dim)', margin: '8px 0 0' }}>
        룰렛 설정을 바꾸면 확률표에도 실시간 반영됩니다 ·{' '}
        <a href={tableUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--color-accent)' }}>
          미리보기 ↗
        </a>
      </p>
    </div>
  )
}

/* ── 큐 리모컨 ── */

interface QueueStatus {
  queue_length: number
  is_spinning: boolean
  is_replaying: boolean
  overlay_connected: boolean
  current_spin: {
    type: string
    donator: string
    result: string
    spin_index: number
    total_spins: number
  } | null
  last_dance: { dance_name: string; donator: string } | null
}

function QueueRemoteCard() {
  const [status, setStatus] = useState<QueueStatus | null>(null)
  const [message, setMessage] = useState('')

  async function refresh() {
    try {
      setStatus(await api<QueueStatus>('/api/v2/roulettes/queue'))
    } catch {
      /* 폴링 실패는 조용히 무시 */
    }
  }

  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 3000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function skip() {
    setMessage('')
    try {
      const r = await api<{ skipped: boolean }>('/api/v2/roulettes/queue/skip', { method: 'POST' })
      setMessage(r.skipped ? '✅ 현재 스핀을 건너뛰었습니다' : '진행 중인 스핀이 없습니다')
      refresh()
    } catch (e) {
      setMessage(String(e))
    }
  }

  async function replay() {
    setMessage('')
    try {
      const r = await api<{ dance_name: string }>('/api/v2/roulettes/queue/replay-dance', { method: 'POST' })
      setMessage(`💃 "${r.dance_name}" 다시 재생 중`)
      refresh()
    } catch (e) {
      setMessage(String(e))
    }
  }

  async function clearAll() {
    if (!window.confirm('대기 중인 룰렛을 전부 비울까요? 되돌릴 수 없습니다.')) return
    setMessage('')
    try {
      await api('/api/v2/roulettes/queue/clear', { method: 'POST' })
      setMessage('✅ 큐를 비웠습니다')
      refresh()
    } catch (e) {
      setMessage(String(e))
    }
  }

  const cur = status?.current_spin
  return (
    <div className="card">
      <div className="card-header">
        <div className="card-icon">🕹️</div>
        <div>
          <h3 className="card-title">큐 리모컨</h3>
          <p className="card-desc">방송 중 룰렛 진행을 즉석에서 제어합니다</p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        <span className={`pill ${status && status.queue_length > 0 ? 'on' : ''}`}>
          대기 {status?.queue_length ?? 0}개
        </span>
        {status?.is_replaying ? (
          <span className="pill on">다시 재생 중</span>
        ) : cur ? (
          <span className="pill on">
            {cur.donator} · {cur.result} ({cur.spin_index + 1}/{cur.total_spins})
          </span>
        ) : (
          <span className="pill">진행 중인 스핀 없음</span>
        )}
      </div>
      {status?.last_dance && (
        <p style={{ fontSize: 12, color: 'var(--color-text-dim)', margin: '0 0 10px' }}>
          마지막 댄스: {status.last_dance.dance_name} ({status.last_dance.donator}님)
        </p>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn-small" onClick={skip} disabled={!status?.is_spinning && !status?.is_replaying}>
          ⏭ 현재 스킵
        </button>
        <button className="btn-small" onClick={replay} disabled={!status?.last_dance}>
          🔁 댄스 다시 재생
        </button>
        <button className="btn-small" onClick={clearAll} disabled={!status || status.queue_length === 0}>
          🗑 큐 비우기
        </button>
      </div>
      {message && <div className={alertClass(message)}>{message}</div>}
    </div>
  )
}

function AiPromoCard() {
  return (
    <div className="card">
      <div className="card-header">
        <div className="card-icon">🤖</div>
        <div>
          <h3 className="card-title">AI 챗봇</h3>
          <p className="card-desc">방송을 알아듣고 채팅을 쳐주는 AI 마스코트</p>
        </div>
      </div>
      <p style={{ fontSize: 13, color: 'var(--color-text-dim)', margin: '0 0 12px' }}>
        음성 인식, 페르소나, 트리거 설정은 전용 페이지에서 관리합니다.
      </p>
      <Link to="/ai-bot">
        <button className="btn-primary" style={{ width: '100%' }}>
          AI 챗봇 관리 →
        </button>
      </Link>
    </div>
  )
}
