import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, apiForm } from '../api/client'
import Layout, { useMe } from '../components/Layout'

interface RouletteItem {
  id?: number
  content: string
  probability: number
  guaranteed_every: number
}

interface Roulette {
  id: number
  title: string
  amount: number
  bonus_every: number
  bonus_spins: number
  is_active: boolean
  items: RouletteItem[]
}

const DEFAULT_ROULETTE = {
  title: '기본 룰렛',
  amount: 1000,
  bonus_every: 0,
  bonus_spins: 0,
  is_active: true,
  items: [
    { content: '사탕', probability: 70, guaranteed_every: 0 },
    { content: '초콜릿', probability: 25, guaranteed_every: 0 },
    { content: '잭팟', probability: 5, guaranteed_every: 10 },
  ],
}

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

/* ── 금액 룰렛 ── */

/* ── 룰렛 관리 카드 (탭: 후원 룰렛 / 댄스룰렛) ── */

function RouletteManagerCard() {
  const [tab, setTab] = useState<'amount' | 'dance'>('amount')

  return (
    <div className="card">
      <div className="tabs">
        <button className={`tab ${tab === 'amount' ? 'active' : ''}`} onClick={() => setTab('amount')}>
          🎰 후원 룰렛
        </button>
        <button className={`tab ${tab === 'dance' ? 'active' : ''}`} onClick={() => setTab('dance')}>
          💃 댄스룰렛
        </button>
      </div>
      <div style={{ display: tab === 'amount' ? 'block' : 'none' }}>
        <AmountTab />
      </div>
      <div style={{ display: tab === 'dance' ? 'block' : 'none' }}>
        <DanceTab />
      </div>
    </div>
  )
}

function AmountTab() {
  const [roulettes, setRoulettes] = useState<Roulette[] | null>(null)
  const [message, setMessage] = useState('')
  const [openId, setOpenId] = useState<number | null>(null)

  async function reload() {
    try {
      setRoulettes(await api<Roulette[]>('/api/v2/roulettes'))
    } catch (e) {
      setMessage(`불러오기 실패: ${String(e)}`)
    }
  }

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function createDefault() {
    setMessage('')
    // 이미 쓰는 금액과 겹치지 않는 기준 금액으로 생성 (금액은 유저당 유니크)
    const used = new Set((roulettes ?? []).map((r) => r.amount))
    let amount = DEFAULT_ROULETTE.amount
    while (used.has(amount)) amount += 1000
    try {
      await api('/api/v2/roulettes', {
        method: 'POST',
        body: JSON.stringify({
          ...DEFAULT_ROULETTE,
          amount,
          title: used.size === 0 ? DEFAULT_ROULETTE.title : `${amount.toLocaleString()}원 룰렛`,
        }),
      })
      await reload()
    } catch (e) {
      setMessage(String(e))
    }
  }

  return (
    <div>
      <p className="card-desc" style={{ margin: '0 0 4px' }}>
        후원 금액 ÷ 기준 금액만큼 연속으로 돌아갑니다 · 룰렛을 누르면 수정할 수 있어요
      </p>
      {roulettes === null ? (
        <div className="empty">불러오는 중...</div>
      ) : roulettes.length === 0 ? (
        <div className="empty">
          <span className="big">🎰</span>
          아직 룰렛이 없습니다. 기본 구성으로 시작해 보세요.
          <div style={{ marginTop: 14 }}>
            <button className="btn-primary" onClick={createDefault}>
              기본 룰렛 만들기
            </button>
          </div>
        </div>
      ) : (
        <>
          {roulettes.map((r) => {
            const open = openId === r.id
            return (
              <div key={r.id} className={`acc ${open ? 'open' : ''}`}>
                <div className="acc-head" onClick={() => setOpenId(open ? null : r.id)}>
                  <span className="acc-emoji">🎰</span>
                  <span className="acc-title">{r.title}</span>
                  <span className="acc-meta">
                    {r.amount.toLocaleString()}원 · 항목 {r.items.length}개
                  </span>
                  <span style={{ flex: 1 }} />
                  <span className={`pill ${r.is_active ? 'on' : ''}`}>{r.is_active ? '활성' : '꺼짐'}</span>
                  <span className="chev">{open ? '▾' : '▸'}</span>
                </div>
                {open && (
                  <div className="acc-body">
                    <RouletteEditor initial={r} onChanged={reload} />
                  </div>
                )}
              </div>
            )
          })}
          <div style={{ marginTop: 14 }}>
            <button className="btn-small" onClick={createDefault}>
              + 새 룰렛 추가
            </button>
          </div>
        </>
      )}
      {message && <div className={alertClass(message)}>{message}</div>}
    </div>
  )
}

function RouletteEditor({ initial, onChanged }: { initial: Roulette; onChanged: () => void }) {
  const [form, setForm] = useState<Roulette>(initial)
  const [message, setMessage] = useState('')
  const [testAmount, setTestAmount] = useState(initial.amount)
  const [busy, setBusy] = useState(false)

  const totalProb = form.items.reduce((s, it) => s + (Number(it.probability) || 0), 0)

  function setItem(idx: number, patch: Partial<RouletteItem>) {
    setForm((f) => ({
      ...f,
      items: f.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }))
  }

  async function save() {
    setBusy(true)
    setMessage('')
    try {
      await api(`/api/v2/roulettes/${form.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: form.title,
          amount: form.amount,
          bonus_every: form.bonus_every,
          bonus_spins: form.bonus_spins,
          is_active: form.is_active,
          items: form.items.map((it) => ({
            content: it.content,
            probability: Number(it.probability) || 0,
            guaranteed_every: Number(it.guaranteed_every) || 0,
          })),
        }),
      })
      setMessage('✅ 저장됨')
      onChanged()
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm(`"${form.title}" 룰렛을 삭제할까요?`)) return
    setBusy(true)
    try {
      await api(`/api/v2/roulettes/${form.id}`, { method: 'DELETE' })
      onChanged()
    } catch (e) {
      setMessage(String(e))
      setBusy(false)
    }
  }

  async function testSpin() {
    setMessage('')
    try {
      const r = await api<{ total_spins: number; overlay_connected: boolean }>(
        '/api/v2/roulettes/test-spin',
        { method: 'POST', body: JSON.stringify({ amount: testAmount }) },
      )
      setMessage(
        r.overlay_connected
          ? `🎰 ${r.total_spins}연차 스핀 시작 — 오버레이를 확인하세요!`
          : `큐에 ${r.total_spins}연차 등록됨 — 오버레이가 연결되면 돌아갑니다`,
      )
    } catch (e) {
      setMessage(String(e))
    }
  }

  return (
    <div>
      <div className="form-row">
        <label>
          이름
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </label>
        <label>
          기준 금액(원)
          <input
            type="number"
            min={100}
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
          />
        </label>
        <label>
          보너스 조건(연차)
          <input
            type="number"
            min={0}
            value={form.bonus_every}
            onChange={(e) => setForm({ ...form, bonus_every: Number(e.target.value) })}
          />
        </label>
        <label>
          보너스 스핀
          <input
            type="number"
            min={0}
            value={form.bonus_spins}
            onChange={(e) => setForm({ ...form, bonus_spins: Number(e.target.value) })}
          />
        </label>
        <label style={{ justifyContent: 'flex-end' }}>
          활성
          <span className="switch">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            <i />
          </span>
        </label>
      </div>

      <table className="items-table">
        <thead>
          <tr>
            <th>항목</th>
            <th>확률(%)</th>
            <th title="N연차 안에 안 나오면 확정 당첨 (0 = 없음, 2연차 이상 후원에만 적용)">천장</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {form.items.map((it, idx) => (
            <tr key={idx}>
              <td>
                <input value={it.content} onChange={(e) => setItem(idx, { content: e.target.value })} />
              </td>
              <td>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={it.probability}
                  onChange={(e) => setItem(idx, { probability: Number(e.target.value) })}
                />
              </td>
              <td>
                <input
                  type="number"
                  min={0}
                  value={it.guaranteed_every}
                  onChange={(e) => setItem(idx, { guaranteed_every: Number(e.target.value) })}
                />
              </td>
              <td>
                <button
                  className="btn-small"
                  disabled={form.items.length <= 2}
                  onClick={() => setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }))}
                >
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 10 }}>
        <button
          className="btn-small"
          onClick={() =>
            setForm((f) => ({ ...f, items: [...f.items, { content: '', probability: 0, guaranteed_every: 0 }] }))
          }
        >
          + 항목 추가
        </button>
        <span style={{ fontSize: 12, color: totalProb === 100 ? 'var(--color-accent)' : 'var(--color-text-dim)' }}>
          확률 합계 {totalProb}%{totalProb !== 100 && ' · 100%가 아니어도 비율대로 동작'}
        </span>
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn-primary" onClick={save} disabled={busy}>
          저장
        </button>
        <button className="btn-small" onClick={remove} disabled={busy}>
          삭제
        </button>
        <span style={{ flex: 1 }} />
        <input
          type="number"
          min={100}
          step={100}
          value={testAmount}
          onChange={(e) => setTestAmount(Number(e.target.value))}
          style={{ width: 110 }}
        />
        <button className="btn-primary" onClick={testSpin} disabled={busy}>
          테스트 스핀
        </button>
      </div>

      {message && <div className={alertClass(message)}>{message}</div>}
    </div>
  )
}

/* ── 댄스 룰렛 (다중) ── */

interface DanceItem {
  id: number
  dance_name: string
  has_song: boolean
  is_active: boolean
  sort_order: number
}

interface DanceRoulette {
  id: number
  title: string
  trigger_text: string
  amount: number
  bonus_every: number
  bonus_spins: number
  is_active: boolean
  items: DanceItem[]
}

interface DanceData {
  roulettes: DanceRoulette[]
  storage_configured: boolean
}

function DanceTab() {
  const [data, setData] = useState<DanceData | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [openId, setOpenId] = useState<number | null>(null)

  async function reload() {
    try {
      setData(await api<DanceData>('/api/v2/dance'))
    } catch (e) {
      setMessage(String(e))
    }
  }

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function addRoulette() {
    setBusy(true)
    setMessage('')
    try {
      const n = (data?.roulettes.length ?? 0) + 1
      await api('/api/v2/dance/roulettes', {
        method: 'POST',
        body: JSON.stringify({
          title: n === 1 ? '댄스룰렛' : `댄스룰렛 ${n}`,
          trigger_text: n === 1 ? '댄스룰렛' : `댄스룰렛${n}`,
          amount: 10000,
          bonus_every: 0,
          bonus_spins: 0,
          is_active: true,
        }),
      })
      await reload()
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <p className="card-desc" style={{ margin: '0 0 4px' }}>
        트리거 문구로 시작하는 후원이 오면 발동 · 룰렛을 누르면 수정할 수 있어요
      </p>
      {data === null ? (
        <div className="empty">불러오는 중...</div>
      ) : (
        <>
          {!data.storage_configured && (
            <div className="alert error" style={{ marginTop: 8, marginBottom: 12 }}>
              노래 저장소(R2)가 설정되지 않아 파일 업로드가 비활성입니다
            </div>
          )}

          {data.roulettes.length === 0 ? (
            <div className="empty">
              <span className="big">💃</span>
              아직 댄스룰렛이 없습니다. 트리거 문구별로 여러 개 만들 수 있어요.
              <div style={{ marginTop: 14 }}>
                <button className="btn-primary" onClick={addRoulette} disabled={busy}>
                  댄스룰렛 만들기
                </button>
              </div>
            </div>
          ) : (
            <>
              {data.roulettes.map((r) => {
                const open = openId === r.id
                return (
                  <div key={r.id} className={`acc ${open ? 'open' : ''}`}>
                    <div className="acc-head" onClick={() => setOpenId(open ? null : r.id)}>
                      <span className="acc-emoji">💃</span>
                      <span className="acc-title">{r.title}</span>
                      <span className="acc-meta">
                        "{r.trigger_text}" · {r.amount.toLocaleString()}원 · 노래 {r.items.length}곡
                      </span>
                      <span style={{ flex: 1 }} />
                      <span className={`pill ${r.is_active ? 'on' : ''}`}>{r.is_active ? '활성' : '꺼짐'}</span>
                      <span className="chev">{open ? '▾' : '▸'}</span>
                    </div>
                    {open && (
                      <div className="acc-body">
                        <DanceRouletteEditor
                          initial={r}
                          storageOk={data.storage_configured}
                          onChanged={reload}
                        />
                      </div>
                    )}
                  </div>
                )
              })}
              <div style={{ marginTop: 14 }}>
                <button className="btn-small" onClick={addRoulette} disabled={busy}>
                  + 댄스룰렛 추가
                </button>
              </div>
            </>
          )}
          {message && <div className={alertClass(message)}>{message}</div>}
        </>
      )}
    </div>
  )
}

function DanceRouletteEditor({
  initial,
  storageOk,
  onChanged,
}: {
  initial: DanceRoulette
  storageOk: boolean
  onChanged: () => void
}) {
  const [form, setForm] = useState<DanceRoulette>(initial)
  const [message, setMessage] = useState('')
  const [newName, setNewName] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  // 상위 reload로 서버 상태가 갱신되면(노래 추가/삭제 등) 폼도 동기화
  useEffect(() => {
    setForm(initial)
  }, [initial])

  async function save() {
    setBusy(true)
    setMessage('')
    try {
      await api(`/api/v2/dance/roulettes/${form.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: form.title,
          trigger_text: form.trigger_text,
          amount: form.amount,
          bonus_every: form.bonus_every,
          bonus_spins: form.bonus_spins,
          is_active: form.is_active,
        }),
      })
      setMessage('✅ 저장됨')
      onChanged()
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function removeRoulette() {
    if (!window.confirm(`"${form.title}" 댄스룰렛과 등록된 노래를 모두 삭제할까요?`)) return
    setBusy(true)
    try {
      await api(`/api/v2/dance/roulettes/${form.id}`, { method: 'DELETE' })
      onChanged()
    } catch (e) {
      setMessage(String(e))
      setBusy(false)
    }
  }

  async function addItem() {
    if (!newName.trim()) return
    setBusy(true)
    setMessage('')
    try {
      const fd = new FormData()
      fd.append('dance_name', newName.trim())
      const file = fileRef.current?.files?.[0]
      if (file) fd.append('song', file)
      await apiForm(`/api/v2/dance/roulettes/${form.id}/items`, fd)
      setNewName('')
      if (fileRef.current) fileRef.current.value = ''
      onChanged()
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function toggleItem(item: DanceItem) {
    const fd = new FormData()
    fd.append('is_active', String(!item.is_active))
    try {
      await apiForm(`/api/v2/dance/items/${item.id}`, fd, 'PUT')
      onChanged()
    } catch (e) {
      setMessage(String(e))
    }
  }

  async function removeItem(item: DanceItem) {
    if (!window.confirm(`"${item.dance_name}" 항목을 삭제할까요?`)) return
    try {
      await api(`/api/v2/dance/items/${item.id}`, { method: 'DELETE' })
      onChanged()
    } catch (e) {
      setMessage(String(e))
    }
  }

  async function testSpin() {
    setMessage('')
    try {
      const r = await api<{ total_spins: number; overlay_connected: boolean }>('/api/v2/dance/test-spin', {
        method: 'POST',
        body: JSON.stringify({ roulette_id: form.id }),
      })
      setMessage(
        r.overlay_connected
          ? `💃 ${r.total_spins}연차 댄스 스핀 시작 — 오버레이를 확인하세요!`
          : `큐에 등록됨 — 오버레이가 연결되면 돌아갑니다`,
      )
    } catch (e) {
      setMessage(String(e))
    }
  }

  return (
    <div>
      <div className="form-row">
        <label>
          이름
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </label>
        <label>
          트리거 문구
          <input
            value={form.trigger_text}
            maxLength={50}
            onChange={(e) => setForm({ ...form, trigger_text: e.target.value })}
          />
        </label>
        <label>
          기준 금액(원)
          <input
            type="number"
            min={100}
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
          />
        </label>
        <label>
          보너스 조건(연차)
          <input
            type="number"
            min={0}
            value={form.bonus_every}
            onChange={(e) => setForm({ ...form, bonus_every: Number(e.target.value) })}
          />
        </label>
        <label>
          보너스 스핀
          <input
            type="number"
            min={0}
            value={form.bonus_spins}
            onChange={(e) => setForm({ ...form, bonus_spins: Number(e.target.value) })}
          />
        </label>
        <label style={{ justifyContent: 'flex-end' }}>
          활성
          <span className="switch">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            <i />
          </span>
        </label>
      </div>
      <p style={{ fontSize: 12, color: 'var(--color-text-dim)', margin: '4px 0 10px' }}>
        후원 메시지가 <b style={{ color: 'var(--color-accent)' }}>"{form.trigger_text}"</b>로 시작하고{' '}
        {form.amount.toLocaleString()}원 이상이면 발동합니다
      </p>

      {form.items.length > 0 && (
        <table className="items-table">
          <thead>
            <tr>
              <th>댄스</th>
              <th>노래</th>
              <th>활성</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {form.items.map((item) => (
              <tr key={item.id}>
                <td>{item.dance_name}</td>
                <td>{item.has_song ? '🎵' : '—'}</td>
                <td>
                  <span className="switch">
                    <input type="checkbox" checked={item.is_active} onChange={() => toggleItem(item)} />
                    <i />
                  </span>
                </td>
                <td>
                  <button className="btn-small" onClick={() => removeItem(item)}>
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 12 }}>
        <input
          placeholder="댄스 이름"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          style={{ width: 130 }}
        />
        <input type="file" accept="audio/*" ref={fileRef} disabled={!storageOk} />
        <button className="btn-small" onClick={addItem} disabled={busy || !newName.trim()}>
          + 노래 추가
        </button>
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <button className="btn-primary" onClick={save} disabled={busy}>
          저장
        </button>
        <button className="btn-small" onClick={removeRoulette} disabled={busy}>
          삭제
        </button>
        <span style={{ flex: 1 }} />
        <button className="btn-primary" onClick={testSpin} disabled={busy || form.items.length === 0}>
          테스트 스핀
        </button>
      </div>
      {message && <div className={alertClass(message)}>{message}</div>}
    </div>
  )
}
