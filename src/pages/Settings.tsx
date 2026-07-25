import { useEffect, useRef, useState } from 'react'
import { api, apiForm } from '../api/client'
import Layout from '../components/Layout'

const alertClass = (msg: string) => `alert ${/^[✅]/u.test(msg) ? 'ok' : 'error'}`

export default function Settings() {
  return (
    <Layout>
      <div className="page">
        <h1 className="page-title">설정</h1>
        <p className="page-sub">룰렛 사용 여부, 오버레이 연출, 시스템 채팅 기능을 관리하세요</p>
        <div className="page-grid">
          <div className="stack">
            <RouletteToggleCard />
            <SpinGifCard />
          </div>
          <div className="stack">
            <ChatFeaturesCard />
          </div>
        </div>
      </div>
    </Layout>
  )
}

/* ── 룰렛 사용 설정 ── */

function RouletteToggleCard() {
  const [configs, setConfigs] = useState<{ amount: boolean; dance: boolean } | null>(null)
  const [message, setMessage] = useState('')

  useEffect(() => {
    api<{ amount: boolean; dance: boolean }>('/api/v2/roulette-configs')
      .then(setConfigs)
      .catch((e) => setMessage(String(e)))
  }, [])

  async function toggle(type: 'amount' | 'dance') {
    if (!configs) return
    const next = !configs[type]
    setConfigs({ ...configs, [type]: next })
    try {
      await api(`/api/v2/roulette-configs/${type}`, {
        method: 'PUT',
        body: JSON.stringify({ is_enabled: next }),
      })
    } catch (e) {
      setConfigs({ ...configs, [type]: !next })
      setMessage(String(e))
    }
  }

  return (
    <div className="card">
      <div className="card-header">
        <div className="card-icon">🎛️</div>
        <div>
          <h3 className="card-title">룰렛 사용 설정</h3>
          <p className="card-desc">끄면 해당 유형의 후원이 와도 룰렛이 돌아가지 않습니다</p>
        </div>
      </div>
      {configs === null ? (
        <div className="empty">불러오는 중...</div>
      ) : (
        <>
          <div className="stat-row">
            <span>🎰 금액 룰렛</span>
            <span className="switch">
              <input type="checkbox" checked={configs.amount} onChange={() => toggle('amount')} />
              <i />
            </span>
          </div>
          <div className="stat-row">
            <span>💃 댄스 룰렛</span>
            <span className="switch">
              <input type="checkbox" checked={configs.dance} onChange={() => toggle('dance')} />
              <i />
            </span>
          </div>
        </>
      )}
      {message && <div className={alertClass(message)}>{message}</div>}
    </div>
  )
}

/* ── 스핀 GIF ── */

function SpinGifCard() {
  const [url, setUrl] = useState<string | null>(null)
  const [storageOk, setStorageOk] = useState(true)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function reload() {
    try {
      const d = await api<{ url: string | null; storage_configured: boolean }>('/api/v2/spin-gif')
      setUrl(d.url)
      setStorageOk(d.storage_configured)
    } catch (e) {
      setMessage(String(e))
    }
  }

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function upload() {
    const file = fileRef.current?.files?.[0]
    if (!file) {
      setMessage('파일을 먼저 선택하세요')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      const form = new FormData()
      form.append('gif', file)
      const d = await apiForm<{ url: string | null }>('/api/v2/spin-gif', form)
      setUrl(d.url)
      if (fileRef.current) fileRef.current.value = ''
      setMessage('✅ 움짤이 등록되었습니다')
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm('스핀 움짤을 삭제할까요?')) return
    setBusy(true)
    try {
      await api('/api/v2/spin-gif', { method: 'DELETE' })
      setUrl(null)
      setMessage('')
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card">
      <div className="card-header">
        <div className="card-icon">🎞️</div>
        <div>
          <h3 className="card-title">스핀 움짤 (GIF)</h3>
          <p className="card-desc">룰렛이 돌아가는 동안 오버레이 위에 표시됩니다</p>
        </div>
      </div>

      {!storageOk && (
        <div className="alert error" style={{ marginTop: 0, marginBottom: 12 }}>
          파일 저장소(R2)가 설정되지 않아 업로드가 비활성입니다
        </div>
      )}

      {url && (
        <div style={{ marginBottom: 12 }}>
          <img
            src={url}
            alt="스핀 움짤 미리보기"
            style={{ maxHeight: 120, borderRadius: 10, background: 'var(--color-input-bg)', padding: 8 }}
          />
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <input type="file" accept=".gif,.webp,.png,.apng" ref={fileRef} disabled={!storageOk} />
        <button className="btn-primary" onClick={upload} disabled={busy || !storageOk}>
          업로드
        </button>
        {url && (
          <button className="btn-small" onClick={remove} disabled={busy}>
            삭제
          </button>
        )}
      </div>
      <p style={{ fontSize: 12, color: 'var(--color-text-dim)', marginTop: 8 }}>
        gif · webp · png · apng, 최대 10MB
      </p>
      {message && <div className={alertClass(message)}>{message}</div>}
    </div>
  )
}

/* ── 시스템 채팅 기능 (출첵 / 카운터 — 여러 개 등록 가능) ── */

interface ChatFeature {
  id: number
  feature_key: string
  is_enabled: boolean
  trigger_text: string
  response_template: string
  extra_config: Record<string, unknown>
}

const FEATURE_META: Record<string, { icon: string; name: string; desc: string; hint: string }> = {
  attendance: {
    icon: '📅',
    name: '출석 체크',
    desc: '시청자가 트리거를 치면 1일 1회 출석을 세어줍니다',
    hint: '{{닉네임}} → 시청자 닉네임, {{횟수}} → 누적 출석 수',
  },
  hook_counter: {
    icon: '🔢',
    name: '카운터',
    desc: '스트리머가 트리거를 치면 +1, 시청자는 현재 값 조회',
    hint: '{{스트리머}} → 내 닉네임, {{카운트}} → 현재 값',
  },
}

const NEW_FEATURE_DEFAULTS: Record<string, { trigger: string; template: string }> = {
  attendance: { trigger: '!출첵', template: '{{닉네임}}님 {{횟수}}번째 출첵 완료!' },
  hook_counter: { trigger: '!카운트', template: '{{스트리머}}의 카운트 : {{카운트}}' },
}

function ChatFeaturesCard() {
  const [features, setFeatures] = useState<ChatFeature[] | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [newKey, setNewKey] = useState<'attendance' | 'hook_counter'>('hook_counter')

  async function reload() {
    try {
      setFeatures(await api<ChatFeature[]>('/api/v2/chat-features'))
    } catch (e) {
      setMessage(String(e))
    }
  }

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function patch(id: number, p: Partial<ChatFeature>) {
    setFeatures((fs) => (fs ? fs.map((f) => (f.id === id ? { ...f, ...p } : f)) : fs))
  }

  async function save(f: ChatFeature) {
    setBusy(true)
    setMessage('')
    try {
      await api(`/api/v2/chat-features/${f.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          is_enabled: f.is_enabled,
          trigger_text: f.trigger_text,
          response_template: f.response_template,
        }),
      })
      setMessage('✅ 저장되었습니다')
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function add() {
    setBusy(true)
    setMessage('')
    const d = NEW_FEATURE_DEFAULTS[newKey]
    try {
      await api('/api/v2/chat-features', {
        method: 'POST',
        body: JSON.stringify({
          feature_key: newKey,
          trigger_text: d.trigger,
          response_template: d.template,
          is_enabled: true,
        }),
      })
      await reload()
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function remove(f: ChatFeature) {
    const name = FEATURE_META[f.feature_key]?.name ?? f.feature_key
    if (!window.confirm(`${name} "${f.trigger_text}" 기능을 삭제할까요? 누적 기록도 함께 사라집니다.`)) return
    try {
      await api(`/api/v2/chat-features/${f.id}`, { method: 'DELETE' })
      await reload()
    } catch (e) {
      setMessage(String(e))
    }
  }

  return (
    <div className="card">
      <div className="card-header">
        <div className="card-icon">🧩</div>
        <div>
          <h3 className="card-title">시스템 채팅 기능</h3>
          <p className="card-desc">출석 체크·카운터를 트리거별로 여러 개 운영할 수 있습니다</p>
        </div>
      </div>

      {features === null ? (
        <div className="empty">불러오는 중...</div>
      ) : (
        features.map((f) => {
          const meta = FEATURE_META[f.feature_key] ?? { icon: '⚙️', name: f.feature_key, desc: '', hint: '' }
          const count = f.feature_key === 'hook_counter' ? Number(f.extra_config?.count ?? 0) : null
          return (
            <div
              key={f.id}
              style={{ borderTop: '1px solid var(--color-border)', paddingTop: 14, marginTop: 14 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <b>
                  {meta.icon} {meta.name}
                </b>
                {count !== null && (
                  <span className="pill" style={{ fontSize: 11 }}>
                    현재 {count}
                  </span>
                )}
                <span style={{ flex: 1 }} />
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={f.is_enabled}
                    onChange={(e) => patch(f.id, { is_enabled: e.target.checked })}
                  />
                  <i />
                </span>
                <button className="btn-small" onClick={() => remove(f)}>
                  ✕
                </button>
              </div>
              <p style={{ fontSize: 12, color: 'var(--color-text-dim)', margin: '0 0 10px' }}>{meta.desc}</p>
              <div className="form-row">
                <label>
                  트리거 (이 채팅에 반응)
                  <input
                    value={f.trigger_text}
                    maxLength={50}
                    onChange={(e) => patch(f.id, { trigger_text: e.target.value })}
                  />
                </label>
                <label>
                  응답 문구
                  <input
                    value={f.response_template}
                    maxLength={100}
                    onChange={(e) => patch(f.id, { response_template: e.target.value })}
                  />
                </label>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
                <button className="btn-small" onClick={() => save(f)} disabled={busy}>
                  저장
                </button>
                <span style={{ fontSize: 11, color: 'var(--color-text-dim)' }}>{meta.hint}</span>
              </div>
            </div>
          )
        })
      )}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 16, flexWrap: 'wrap' }}>
        <select value={newKey} onChange={(e) => setNewKey(e.target.value as 'attendance' | 'hook_counter')}>
          <option value="hook_counter">🔢 카운터</option>
          <option value="attendance">📅 출석 체크</option>
        </select>
        <button className="btn-primary" onClick={add} disabled={busy}>
          + 기능 추가
        </button>
        <span style={{ fontSize: 12, color: 'var(--color-text-dim)' }}>
          추가 후 트리거·문구를 바꿔서 저장하세요
        </span>
      </div>
      {message && <div className={alertClass(message)}>{message}</div>}
    </div>
  )
}
