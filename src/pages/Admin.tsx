import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'
import Layout, { useMe } from '../components/Layout'

/* ── 관리자 페이지 — 전체 유저 사용 현황 / 스핀·AI 로그 / 서버 로그 ── */

interface AdminUser {
  id: string
  nickname: string
  channel_id: string
  plan: string
  created_at: string | null
  counts: {
    amount_roulettes: number
    dance_roulettes: number
    commands: number
    schedules: number
    spins_total: number
    spins_24h: number
    ai_calls_month: number
  }
  live: {
    session_running: boolean
    session_connected: boolean
    overlay_count: number
    queue_length: number
  }
}

interface Overview {
  totals: {
    users: number
    spins_total: number
    spins_24h: number
    ai_calls_month: number
    sessions_running: number
    overlays_connected: number
  }
  users: AdminUser[]
}

export default function Admin() {
  return (
    <Layout>
      <AdminBody />
    </Layout>
  )
}

function AdminBody() {
  const me = useMe()
  if (!me) return <div className="page">불러오는 중...</div>
  if (!me.is_admin) {
    return (
      <div className="page">
        <div className="card">
          <div className="empty">
            <span className="big">🔒</span>
            관리자 전용 페이지입니다
          </div>
        </div>
      </div>
    )
  }
  return (
    <div className="page" style={{ maxWidth: 1100 }}>
      <h1 className="page-title">관리자</h1>
      <p className="page-sub">전체 유저 사용 현황과 로그를 확인합니다 · 30초마다 자동 갱신</p>
      <OverviewSection />
      <LogsSection />
    </div>
  )
}

function OverviewSection() {
  const [data, setData] = useState<Overview | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let stop = false
    async function load() {
      try {
        const d = await api<Overview>('/api/v2/admin/overview')
        if (!stop) {
          setData(d)
          setError('')
        }
      } catch (e) {
        if (!stop) setError(String(e))
      }
    }
    load()
    const t = setInterval(load, 30000)
    return () => {
      stop = true
      clearInterval(t)
    }
  }, [])

  if (error) return <div className="alert error">{error}</div>
  if (!data) return <div className="card"><div className="empty">불러오는 중...</div></div>

  const t = data.totals
  const stats = [
    { label: '가입 유저', value: t.users, icon: '👥' },
    { label: '가동 중 세션', value: t.sessions_running, icon: '📡' },
    { label: '연결된 오버레이', value: t.overlays_connected, icon: '🖥️' },
    { label: '스핀 (24시간)', value: t.spins_24h, icon: '🎰' },
    { label: '스핀 (누적)', value: t.spins_total, icon: '📜' },
    { label: 'AI 호출 (이번 달)', value: t.ai_calls_month, icon: '🤖' },
  ]

  return (
    <>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: 10,
          marginBottom: 16,
        }}
      >
        {stats.map((s) => (
          <div className="card" key={s.label} style={{ padding: '14px 16px' }}>
            <div style={{ fontSize: 12, color: 'var(--color-text-dim)' }}>
              {s.icon} {s.label}
            </div>
            <div style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{s.value.toLocaleString()}</div>
          </div>
        ))}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-header">
          <div className="card-icon">👥</div>
          <div>
            <h3 className="card-title">유저별 사용 현황</h3>
            <p className="card-desc">계정별 설정 규모와 실시간 상태</p>
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="items-table" style={{ minWidth: 860 }}>
            <thead>
              <tr>
                <th>유저</th>
                <th>플랜</th>
                <th>가입일</th>
                <th>룰렛</th>
                <th>댄스</th>
                <th>명령어</th>
                <th>배치</th>
                <th>스핀(24h/누적)</th>
                <th>AI(월)</th>
                <th>상태</th>
              </tr>
            </thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <b>{u.nickname || '(닉네임 없음)'}</b>
                    <div style={{ fontSize: 10, color: 'var(--color-text-dim)' }}>{u.channel_id}</div>
                  </td>
                  <td>
                    <span className={`pill ${u.plan === 'pro' ? 'on' : ''}`}>{u.plan.toUpperCase()}</span>
                  </td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 12, color: 'var(--color-text-dim)' }}>
                    {u.created_at ? new Date(u.created_at).toLocaleDateString('ko-KR') : '-'}
                  </td>
                  <td>{u.counts.amount_roulettes}</td>
                  <td>{u.counts.dance_roulettes}</td>
                  <td>{u.counts.commands}</td>
                  <td>{u.counts.schedules}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {u.counts.spins_24h} / {u.counts.spins_total}
                  </td>
                  <td>{u.counts.ai_calls_month}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {u.live.session_connected ? (
                      <span className="pill on">방송 중</span>
                    ) : u.live.session_running ? (
                      <span className="pill on">연결 중</span>
                    ) : (
                      <span className="pill">오프라인</span>
                    )}{' '}
                    {u.live.overlay_count > 0 && <span className="pill">OBS {u.live.overlay_count}</span>}
                    {u.live.queue_length > 0 && <span className="pill on">큐 {u.live.queue_length}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}

/* ── 로그 (스핀 / AI / 서버) ── */

interface AdminSpin {
  id: number
  streamer: string
  roulette_type: string
  donator_nickname: string | null
  donation_amount: number | null
  result_content: string | null
  is_bonus: boolean
  created_at: string | null
}

interface AdminAiLog {
  id: number
  streamer: string
  trigger_type: string
  response: string | null
  was_sent: boolean
  created_at: string | null
}

interface ServerLog {
  ts: string
  level: string
  logger: string
  message: string
}

type LogTab = 'spins' | 'ai' | 'server'

function LogsSection() {
  const [tab, setTab] = useState<LogTab>('spins')
  const [spins, setSpins] = useState<AdminSpin[]>([])
  const [aiLogs, setAiLogs] = useState<AdminAiLog[]>([])
  const [serverLogs, setServerLogs] = useState<ServerLog[]>([])
  const [error, setError] = useState('')

  const load = useCallback(async (which: LogTab) => {
    try {
      if (which === 'spins') setSpins(await api<AdminSpin[]>('/api/v2/admin/spins?limit=50'))
      else if (which === 'ai') setAiLogs(await api<AdminAiLog[]>('/api/v2/admin/ai-logs?limit=50'))
      else setServerLogs(await api<ServerLog[]>('/api/v2/admin/logs?limit=300'))
      setError('')
    } catch (e) {
      setError(String(e))
    }
  }, [])

  useEffect(() => {
    load(tab)
    const t = setInterval(() => load(tab), 10000)
    return () => clearInterval(t)
  }, [tab, load])

  const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('ko-KR') : '-')

  return (
    <div className="card">
      <div className="tabs">
        <button className={`tab ${tab === 'spins' ? 'active' : ''}`} onClick={() => setTab('spins')}>
          🎰 최근 스핀
        </button>
        <button className={`tab ${tab === 'ai' ? 'active' : ''}`} onClick={() => setTab('ai')}>
          🤖 AI 발화
        </button>
        <button className={`tab ${tab === 'server' ? 'active' : ''}`} onClick={() => setTab('server')}>
          🖥 서버 로그
        </button>
      </div>
      {error && <div className="alert error">{error}</div>}

      {tab === 'spins' &&
        (spins.length === 0 ? (
          <div className="empty">스핀 기록이 없습니다</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="items-table" style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th>시간</th>
                  <th>스트리머</th>
                  <th>유형</th>
                  <th>후원자</th>
                  <th>금액</th>
                  <th>결과</th>
                </tr>
              </thead>
              <tbody>
                {spins.map((s) => (
                  <tr key={s.id}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 12, color: 'var(--color-text-dim)' }}>
                      {time(s.created_at)}
                    </td>
                    <td>{s.streamer}</td>
                    <td>{s.roulette_type === 'amount' ? '🎰' : '💃'}</td>
                    <td>{s.donator_nickname || '-'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {s.donation_amount ? `${s.donation_amount.toLocaleString()}원` : '-'}
                    </td>
                    <td style={{ fontWeight: 600 }}>
                      {s.result_content}
                      {s.is_bonus && <span className="pill on" style={{ marginLeft: 6 }}>B</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {tab === 'ai' &&
        (aiLogs.length === 0 ? (
          <div className="empty">AI 발화 기록이 없습니다</div>
        ) : (
          <div>
            {aiLogs.map((l) => (
              <div className="log-row" key={l.id}>
                <div className="log-meta">
                  {time(l.created_at)} · {l.streamer} · <span className="log-tag">{l.trigger_type}</span>
                  {!l.was_sent && (
                    <span className="log-tag" style={{ marginLeft: 4 }}>
                      미전송
                    </span>
                  )}
                </div>
                <div>{l.response || '(SKIP)'}</div>
              </div>
            ))}
          </div>
        ))}

      {tab === 'server' &&
        (serverLogs.length === 0 ? (
          <div className="empty">서버 로그가 없습니다 (재시작 후 비어 있을 수 있어요)</div>
        ) : (
          <div
            style={{
              fontFamily: 'ui-monospace, Consolas, monospace',
              fontSize: 11.5,
              lineHeight: 1.7,
              maxHeight: 420,
              overflowY: 'auto',
              background: 'var(--color-input-bg)',
              borderRadius: 10,
              padding: 12,
            }}
          >
            {[...serverLogs].reverse().map((l, i) => (
              <div key={i} style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
                <span style={{ color: 'var(--color-text-dim)' }}>
                  {new Date(l.ts).toLocaleTimeString('ko-KR')}
                </span>{' '}
                <span
                  style={{
                    color:
                      l.level === 'ERROR' || l.level === 'CRITICAL'
                        ? '#e94560'
                        : l.level === 'WARNING'
                          ? '#e9a045'
                          : 'var(--color-accent)',
                  }}
                >
                  {l.level}
                </span>{' '}
                <span style={{ color: 'var(--color-text-dim)' }}>{l.logger}</span> {l.message}
              </div>
            ))}
          </div>
        ))}
    </div>
  )
}
