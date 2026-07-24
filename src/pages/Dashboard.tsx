import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, apiForm, clearTokens } from '../api/client'

interface Me {
  id: string
  chzzk_channel_id: string
  nickname: string
  plan: string
  is_pro: boolean
  overlay_token: string
}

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

export default function Dashboard() {
  const navigate = useNavigate()
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState('')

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

  const overlayUrl = `${window.location.origin}/overlay/${me.overlay_token}`

  return (
    <div className="center-page" style={{ padding: '2rem 1rem' }}>
      <div className="card" style={{ width: 'min(680px, 100%)' }}>
        <h2>{me.nickname || me.chzzk_channel_id} 님</h2>
        <p>
          플랜: <strong>{me.plan}</strong>
        </p>
        <p style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          오버레이 URL: <code style={{ wordBreak: 'break-all' }}>{overlayUrl}</code>
          <button
            className="btn-small"
            onClick={() => navigator.clipboard.writeText(overlayUrl)}
            title="OBS 브라우저 소스에 붙여넣으세요"
          >
            복사
          </button>
        </p>
        <p style={{ color: 'var(--color-secondary)', fontSize: 14 }}>
          OBS → 소스 추가 → 브라우저 → 위 URL 붙여넣기 (권장 크기 800×600, 배경 투명)
        </p>
        <SessionStatus />
        <p style={{ marginBottom: 0 }}>
          <Link to="/ai-bot">🤖 AI 챗봇 관리 →</Link>
        </p>
      </div>

      <RouletteSection />
      <DanceSection />
    </div>
  )
}

interface DanceItem {
  id: number
  dance_name: string
  has_song: boolean
  is_active: boolean
  sort_order: number
}

interface DanceData {
  settings: { amount: number; bonus_every: number; bonus_spins: number }
  items: DanceItem[]
  storage_configured: boolean
}

function DanceSection() {
  const [data, setData] = useState<DanceData | null>(null)
  const [message, setMessage] = useState('')
  const [newName, setNewName] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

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

  async function saveSettings() {
    if (!data) return
    setBusy(true)
    setMessage('')
    try {
      await api('/api/v2/dance/settings', { method: 'PUT', body: JSON.stringify(data.settings) })
      setMessage('✅ 저장됨')
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function addItem() {
    if (!newName.trim()) return
    setBusy(true)
    setMessage('')
    try {
      const form = new FormData()
      form.append('dance_name', newName.trim())
      const file = fileRef.current?.files?.[0]
      if (file) form.append('song', file)
      await apiForm('/api/v2/dance/items', form)
      setNewName('')
      if (fileRef.current) fileRef.current.value = ''
      await reload()
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function toggleActive(item: DanceItem) {
    const form = new FormData()
    form.append('is_active', String(!item.is_active))
    try {
      await apiForm(`/api/v2/dance/items/${item.id}`, form, 'PUT')
      await reload()
    } catch (e) {
      setMessage(String(e))
    }
  }

  async function removeItem(item: DanceItem) {
    if (!window.confirm(`"${item.dance_name}" 항목을 삭제할까요?`)) return
    try {
      await api(`/api/v2/dance/items/${item.id}`, { method: 'DELETE' })
      await reload()
    } catch (e) {
      setMessage(String(e))
    }
  }

  async function testSpin() {
    setMessage('')
    try {
      const r = await api<{ total_spins: number; overlay_connected: boolean }>('/api/v2/dance/test-spin', {
        method: 'POST',
        body: JSON.stringify({}),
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

  if (data === null) return <div className="card" style={{ width: 'min(680px, 100%)' }}>댄스룰렛 불러오는 중...</div>

  return (
    <div className="card" style={{ width: 'min(680px, 100%)' }}>
      <h3 style={{ marginTop: 0 }}>💃 댄스 룰렛</h3>
      <p style={{ fontSize: 13, color: 'var(--color-secondary)', marginTop: 0 }}>
        후원 텍스트가 <strong>"댄스룰렛"</strong>으로 시작하고 기준 금액 이상이면 발동됩니다. 당첨된 댄스의
        노래가 오버레이에서 자동 재생됩니다.
      </p>
      {!data.storage_configured && (
        <p style={{ fontSize: 13, color: 'var(--color-error)' }}>
          ⚠️ 노래 저장소(R2)가 아직 설정되지 않아 파일 업로드가 비활성입니다 (이름만 등록 가능)
        </p>
      )}

      <div className="form-row">
        <label>
          기준 금액(원)
          <input
            type="number"
            min={100}
            value={data.settings.amount}
            onChange={(e) => setData({ ...data, settings: { ...data.settings, amount: Number(e.target.value) } })}
          />
        </label>
        <label>
          보너스 조건(연차)
          <input
            type="number"
            min={0}
            value={data.settings.bonus_every}
            onChange={(e) =>
              setData({ ...data, settings: { ...data.settings, bonus_every: Number(e.target.value) } })
            }
          />
        </label>
        <label>
          보너스 스핀
          <input
            type="number"
            min={0}
            value={data.settings.bonus_spins}
            onChange={(e) =>
              setData({ ...data, settings: { ...data.settings, bonus_spins: Number(e.target.value) } })
            }
          />
        </label>
        <button className="btn-primary" onClick={saveSettings} disabled={busy} style={{ alignSelf: 'flex-end' }}>
          설정 저장
        </button>
      </div>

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
          {data.items.map((item) => (
            <tr key={item.id}>
              <td>{item.dance_name}</td>
              <td>{item.has_song ? '🎵' : '—'}</td>
              <td>
                <input type="checkbox" checked={item.is_active} onChange={() => toggleActive(item)} />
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

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 12 }}>
        <input
          placeholder="댄스 이름"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          style={{ width: 140 }}
        />
        <input type="file" accept="audio/*" ref={fileRef} disabled={!data.storage_configured} />
        <button className="btn-small" onClick={addItem} disabled={busy || !newName.trim()}>
          + 추가
        </button>
        <span style={{ flex: 1 }} />
        <button className="btn-primary" onClick={testSpin} disabled={busy || data.items.length === 0}>
          💃 테스트 스핀
        </button>
      </div>
      {message && <p style={{ marginBottom: 0 }}>{message}</p>}
    </div>
  )
}

function SessionStatus() {
  const [status, setStatus] = useState<{
    running: boolean
    connected: boolean
    subscribed: boolean
    last_error: string | null
  } | null>(null)

  async function refresh() {
    try {
      setStatus(await api('/api/v2/chzzk-session/status'))
    } catch {
      setStatus(null)
    }
  }

  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 10000)
    return () => clearInterval(t)
  }, [])

  const badge = (on: boolean, label: string) => (
    <span
      style={{
        padding: '2px 10px',
        borderRadius: 12,
        fontSize: 13,
        background: on ? 'var(--color-success)' : 'var(--color-secondary)',
        color: '#fff',
      }}
    >
      {label}
    </span>
  )

  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ fontSize: 14 }}>치지직 이벤트 세션:</span>
      {status === null ? (
        <span style={{ fontSize: 13, color: 'var(--color-secondary)' }}>확인 중...</span>
      ) : (
        <>
          {badge(status.running, status.running ? '가동' : '대기')}
          {badge(status.connected, status.connected ? '연결됨' : '연결 안 됨')}
          {badge(status.subscribed, status.subscribed ? '후원 구독' : '구독 전')}
          {status.last_error && (
            <span style={{ fontSize: 12, color: 'var(--color-error)' }}>{status.last_error}</span>
          )}
        </>
      )}
      <span style={{ fontSize: 12, color: 'var(--color-secondary)' }}>
        (오버레이가 열려 있으면 자동 연결됩니다)
      </span>
    </div>
  )
}

function RouletteSection() {
  const [roulettes, setRoulettes] = useState<Roulette[] | null>(null)
  const [message, setMessage] = useState('')

  async function reload() {
    try {
      setRoulettes(await api<Roulette[]>('/api/v2/roulettes'))
    } catch (e) {
      setMessage(`불러오기 실패: ${String(e)}`)
    }
  }

  useEffect(() => {
    reload()
  }, [])

  async function createDefault() {
    setMessage('')
    try {
      await api('/api/v2/roulettes', { method: 'POST', body: JSON.stringify(DEFAULT_ROULETTE) })
      await reload()
    } catch (e) {
      setMessage(String(e))
    }
  }

  if (roulettes === null) return <div className="card" style={{ width: 'min(680px, 100%)' }}>룰렛 불러오는 중...</div>

  return (
    <div className="card" style={{ width: 'min(680px, 100%)' }}>
      <h3 style={{ marginTop: 0 }}>금액 룰렛</h3>
      {roulettes.length === 0 ? (
        <div>
          <p>아직 룰렛이 없습니다. 기본 룰렛으로 시작해 보세요.</p>
          <button className="btn-primary" onClick={createDefault}>
            기본 룰렛 만들기 (1,000원 · 사탕/초콜릿/잭팟)
          </button>
        </div>
      ) : (
        roulettes.map((r) => <RouletteEditor key={r.id} initial={r} onChanged={reload} />)
      )}
      {message && <p style={{ color: 'var(--color-error)' }}>{message}</p>}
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
          : `큐에 ${r.total_spins}연차 등록됨 — 오버레이가 연결되면 돌아갑니다 (OBS 또는 새 탭에서 오버레이 URL을 여세요)`,
      )
    } catch (e) {
      setMessage(String(e))
    }
  }

  return (
    <div style={{ borderTop: '1px solid var(--color-secondary)', paddingTop: 16, marginTop: 8 }}>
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
        <label style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
          />
          활성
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

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
        <button
          className="btn-small"
          onClick={() =>
            setForm((f) => ({ ...f, items: [...f.items, { content: '', probability: 0, guaranteed_every: 0 }] }))
          }
        >
          + 항목 추가
        </button>
        <span style={{ fontSize: 13, color: totalProb === 100 ? 'var(--color-success)' : 'var(--color-text)' }}>
          확률 합계: {totalProb}%{totalProb !== 100 && ' (100%가 아니어도 비율대로 동작)'}
        </span>
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn-primary" onClick={save} disabled={busy}>
          저장
        </button>
        <button className="btn-small" onClick={remove} disabled={busy}>
          룰렛 삭제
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
          🎰 테스트 스핀
        </button>
      </div>

      {message && <p style={{ marginBottom: 0 }}>{message}</p>}
    </div>
  )
}
