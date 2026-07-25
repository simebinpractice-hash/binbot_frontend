import { useEffect, useRef, useState } from 'react'
import { api, apiForm } from '../api/client'
import Modal from './Modal'

/* v1 admin UX 포팅 — 목록 카드(클릭 선택) → 상세 패널(확률 바 + 아이템 테이블) → 모달로 추가/수정 */

const alertClass = (msg: string) => `alert ${/^[✅🎰💃]/u.test(msg) ? 'ok' : 'error'}`
const BAR_COLORS = ['#00de9b', '#7c5cbf', '#e9a045', '#45a0e9', '#e94560', '#45e9d5', '#e945d5', '#a3e945']

export default function RouletteManagerCard() {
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

/* ══════════ 금액 룰렛 ══════════ */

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

interface RouletteForm {
  title: string
  amount: number
  bonus_every: number
  bonus_spins: number
  is_active: boolean
}

interface ItemForm {
  content: string
  probability: number
  guaranteed_every: number
}

function AmountTab() {
  const [roulettes, setRoulettes] = useState<Roulette[] | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [testAmount, setTestAmount] = useState(1000)

  // 모달 상태
  const [rModal, setRModal] = useState<{ mode: 'create' | 'edit'; form: RouletteForm } | null>(null)
  const [iModal, setIModal] = useState<{ index: number | null; form: ItemForm } | null>(null)
  const [busy, setBusy] = useState(false)

  const selected = roulettes?.find((r) => r.id === selectedId) ?? null

  async function reload() {
    try {
      setRoulettes(await api<Roulette[]>('/api/v2/roulettes'))
    } catch (e) {
      setMessage(String(e))
    }
  }

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (selected) setTestAmount(selected.amount)
  }, [selectedId]) // eslint-disable-line react-hooks/exhaustive-deps

  const putBody = (r: Roulette, form?: RouletteForm, items?: RouletteItem[]) => ({
    title: form?.title ?? r.title,
    amount: form?.amount ?? r.amount,
    bonus_every: form?.bonus_every ?? r.bonus_every,
    bonus_spins: form?.bonus_spins ?? r.bonus_spins,
    is_active: form?.is_active ?? r.is_active,
    items: (items ?? r.items).map((it) => ({
      content: it.content,
      probability: Number(it.probability) || 0,
      guaranteed_every: Number(it.guaranteed_every) || 0,
    })),
  })

  async function saveRouletteModal() {
    if (!rModal) return
    setBusy(true)
    setMessage('')
    try {
      if (rModal.mode === 'create') {
        const created = await api<Roulette>('/api/v2/roulettes', {
          method: 'POST',
          body: JSON.stringify({ ...rModal.form, items: [] }),
        })
        setSelectedId(created.id)
      } else if (selected) {
        await api(`/api/v2/roulettes/${selected.id}`, {
          method: 'PUT',
          body: JSON.stringify(putBody(selected, rModal.form)),
        })
      }
      setRModal(null)
      await reload()
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function removeRoulette() {
    if (!selected) return
    if (!window.confirm(`"${selected.title}" 룰렛을 삭제할까요?`)) return
    try {
      await api(`/api/v2/roulettes/${selected.id}`, { method: 'DELETE' })
      setSelectedId(null)
      await reload()
    } catch (e) {
      setMessage(String(e))
    }
  }

  async function saveItemModal() {
    if (!iModal || !selected) return
    setBusy(true)
    setMessage('')
    const items = [...selected.items]
    if (iModal.index === null) items.push(iModal.form)
    else items[iModal.index] = { ...items[iModal.index], ...iModal.form }
    try {
      await api(`/api/v2/roulettes/${selected.id}`, {
        method: 'PUT',
        body: JSON.stringify(putBody(selected, undefined, items)),
      })
      setIModal(null)
      await reload()
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function removeItem(index: number) {
    if (!selected) return
    if (!window.confirm(`"${selected.items[index].content}" 아이템을 삭제할까요?`)) return
    try {
      await api(`/api/v2/roulettes/${selected.id}`, {
        method: 'PUT',
        body: JSON.stringify(putBody(selected, undefined, selected.items.filter((_, i) => i !== index))),
      })
      await reload()
    } catch (e) {
      setMessage(String(e))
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

  const totalProb = selected ? selected.items.reduce((s, i) => s + (Number(i.probability) || 0), 0) : 0

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
        <p className="card-desc" style={{ margin: 0, flex: 1 }}>
          후원 금액 ÷ 기준 금액만큼 연속으로 돌아갑니다
        </p>
        <button
          className="btn-primary"
          onClick={() =>
            setRModal({
              mode: 'create',
              form: { title: '', amount: 1000, bonus_every: 0, bonus_spins: 0, is_active: true },
            })
          }
        >
          + 새 룰렛
        </button>
      </div>

      {roulettes === null ? (
        <div className="empty">불러오는 중...</div>
      ) : roulettes.length === 0 ? (
        <div className="empty">
          <span className="big">🎰</span>
          등록된 룰렛이 없습니다. "+ 새 룰렛"으로 시작하세요.
        </div>
      ) : (
        roulettes.map((r) => (
          <div
            key={r.id}
            className={`list-card ${r.id === selectedId ? 'selected' : ''}`}
            onClick={() => setSelectedId(r.id === selectedId ? null : r.id)}
          >
            <div>
              <h4>🎰 {r.title}</h4>
              <div className="meta">
                {r.amount.toLocaleString()}원 · 아이템 {r.items.length}개
                {r.bonus_every > 0 && ` · 보너스 ${r.bonus_every}+${r.bonus_spins}`}
              </div>
            </div>
            <span className={`pill ${r.is_active ? 'on' : ''}`}>{r.is_active ? '활성' : '비활성'}</span>
          </div>
        ))
      )}

      {/* ── 상세 패널 ── */}
      {selected && (
        <div style={{ border: '1px solid var(--color-accent)', borderRadius: 12, padding: 16, marginTop: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <b style={{ fontSize: 15 }}>{selected.title}</b>
            <span style={{ flex: 1 }} />
            <button
              className="btn-small"
              onClick={() =>
                setRModal({
                  mode: 'edit',
                  form: {
                    title: selected.title,
                    amount: selected.amount,
                    bonus_every: selected.bonus_every,
                    bonus_spins: selected.bonus_spins,
                    is_active: selected.is_active,
                  },
                })
              }
            >
              수정
            </button>
            <button className="btn-small" onClick={removeRoulette}>
              삭제
            </button>
          </div>
          <div className="detail-info">
            금액 <b>{selected.amount.toLocaleString()}원</b> · 보너스{' '}
            <b>{selected.bonus_every > 0 ? `${selected.bonus_every}+${selected.bonus_spins}` : '없음'}</b> ·
            <span className={`pill ${selected.is_active ? 'on' : ''}`}>
              {selected.is_active ? '활성' : '비활성'}
            </span>
          </div>

          {selected.items.length > 0 && (
            <div className="prob-bar">
              {selected.items.map((it, i) => (
                <div
                  key={i}
                  className="seg"
                  title={`${it.content}: ${it.probability}%`}
                  style={{
                    width: `${totalProb > 0 ? (it.probability / totalProb) * 100 : 0}%`,
                    background: BAR_COLORS[i % BAR_COLORS.length],
                  }}
                >
                  {it.probability}%
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', margin: '10px 0 4px' }}>
            <b style={{ fontSize: 13 }}>아이템 목록</b>
            <span style={{ flex: 1 }} />
            <button
              className="btn-small"
              onClick={() => setIModal({ index: null, form: { content: '', probability: 0, guaranteed_every: 0 } })}
            >
              + 아이템 추가
            </button>
          </div>

          {selected.items.length === 0 ? (
            <div className="empty">아이템이 없습니다. 아이템을 추가하세요.</div>
          ) : (
            <table className="items-table">
              <thead>
                <tr>
                  <th>내용</th>
                  <th>확률 (%)</th>
                  <th>천장</th>
                  <th>작업</th>
                </tr>
              </thead>
              <tbody>
                {selected.items.map((it, idx) => (
                  <tr key={idx}>
                    <td>{it.content}</td>
                    <td>{it.probability}%</td>
                    <td>{it.guaranteed_every > 0 ? `${it.guaranteed_every}연차` : '-'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button
                        className="btn-small"
                        onClick={() => setIModal({ index: idx, form: { ...it } })}
                      >
                        수정
                      </button>{' '}
                      <button className="btn-small" onClick={() => removeItem(idx)}>
                        삭제
                      </button>
                    </td>
                  </tr>
                ))}
                <tr style={{ fontWeight: 700 }}>
                  <td>합계</td>
                  <td style={{ color: Math.abs(totalProb - 100) < 0.001 ? 'var(--color-accent)' : '#e94560' }}>
                    {totalProb.toFixed(2)}%
                  </td>
                  <td colSpan={2} />
                </tr>
              </tbody>
            </table>
          )}

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }}>
            <span style={{ flex: 1, fontSize: 12, color: 'var(--color-text-dim)' }}>
              {totalProb !== 100 && selected.items.length > 0 && '합계가 100%가 아니어도 비율대로 동작합니다'}
            </span>
            <input
              type="number"
              min={100}
              step={100}
              value={testAmount}
              onChange={(e) => setTestAmount(Number(e.target.value))}
              style={{ width: 110 }}
            />
            <button className="btn-primary" onClick={testSpin} disabled={selected.items.length === 0}>
              테스트 스핀
            </button>
          </div>
        </div>
      )}

      {message && <div className={alertClass(message)}>{message}</div>}

      {/* ── 룰렛 생성/수정 모달 ── */}
      <Modal
        title={rModal?.mode === 'create' ? '새 금액 룰렛' : '룰렛 수정'}
        open={rModal !== null}
        onClose={() => setRModal(null)}
        actions={
          <>
            <button className="btn-small" onClick={() => setRModal(null)}>
              취소
            </button>
            <button className="btn-primary" onClick={saveRouletteModal} disabled={busy || !rModal?.form.title}>
              {rModal?.mode === 'create' ? '생성' : '저장'}
            </button>
          </>
        }
      >
        {rModal && (
          <>
            <div className="form-group">
              <label>제목</label>
              <input
                value={rModal.form.title}
                placeholder="예: 1000원 룰렛"
                onChange={(e) => setRModal({ ...rModal, form: { ...rModal.form, title: e.target.value } })}
              />
            </div>
            <div className="form-group">
              <label>기준 금액 (원)</label>
              <input
                type="number"
                min={100}
                value={rModal.form.amount}
                onChange={(e) =>
                  setRModal({ ...rModal, form: { ...rModal.form, amount: Number(e.target.value) } })
                }
              />
            </div>
            <div className="form-group">
              <label>보너스 기준 연차 (0 = 사용 안 함)</label>
              <input
                type="number"
                min={0}
                value={rModal.form.bonus_every}
                onChange={(e) =>
                  setRModal({ ...rModal, form: { ...rModal.form, bonus_every: Number(e.target.value) } })
                }
              />
            </div>
            <div className="form-group">
              <label>보너스 스핀 수</label>
              <input
                type="number"
                min={0}
                value={rModal.form.bonus_spins}
                onChange={(e) =>
                  setRModal({ ...rModal, form: { ...rModal.form, bonus_spins: Number(e.target.value) } })
                }
              />
            </div>
            <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <label style={{ margin: 0 }}>활성화</label>
              <span className="switch">
                <input
                  type="checkbox"
                  checked={rModal.form.is_active}
                  onChange={(e) =>
                    setRModal({ ...rModal, form: { ...rModal.form, is_active: e.target.checked } })
                  }
                />
                <i />
              </span>
            </div>
          </>
        )}
      </Modal>

      {/* ── 아이템 추가/수정 모달 ── */}
      <Modal
        title={iModal?.index === null ? '아이템 추가' : '아이템 수정'}
        open={iModal !== null}
        onClose={() => setIModal(null)}
        actions={
          <>
            <button className="btn-small" onClick={() => setIModal(null)}>
              취소
            </button>
            <button className="btn-primary" onClick={saveItemModal} disabled={busy || !iModal?.form.content}>
              저장
            </button>
          </>
        }
      >
        {iModal && (
          <>
            <div className="form-group">
              <label>내용</label>
              <input
                value={iModal.form.content}
                placeholder="룰렛에 표시될 내용"
                onChange={(e) => setIModal({ ...iModal, form: { ...iModal.form, content: e.target.value } })}
              />
            </div>
            <div className="form-group">
              <label>확률 (%)</label>
              <input
                type="number"
                min={0}
                step={0.01}
                value={iModal.form.probability}
                onChange={(e) =>
                  setIModal({ ...iModal, form: { ...iModal.form, probability: Number(e.target.value) } })
                }
              />
            </div>
            <div className="form-group">
              <label>N연차 확정 (0 = 사용 안 함 · 2연차 이상 후원에만 적용)</label>
              <input
                type="number"
                min={0}
                value={iModal.form.guaranteed_every}
                onChange={(e) =>
                  setIModal({ ...iModal, form: { ...iModal.form, guaranteed_every: Number(e.target.value) } })
                }
              />
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}

/* ══════════ 댄스룰렛 ══════════ */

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

interface DanceForm {
  title: string
  trigger_text: string
  amount: number
  bonus_every: number
  bonus_spins: number
  is_active: boolean
}

function DanceTab() {
  const [data, setData] = useState<DanceData | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const [dModal, setDModal] = useState<{ mode: 'create' | 'edit'; form: DanceForm } | null>(null)
  const [songModal, setSongModal] = useState(false)
  const [songName, setSongName] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const selected = data?.roulettes.find((r) => r.id === selectedId) ?? null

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

  async function saveDanceModal() {
    if (!dModal) return
    setBusy(true)
    setMessage('')
    try {
      if (dModal.mode === 'create') {
        const created = await api<DanceRoulette>('/api/v2/dance/roulettes', {
          method: 'POST',
          body: JSON.stringify(dModal.form),
        })
        setSelectedId(created.id)
      } else if (selected) {
        await api(`/api/v2/dance/roulettes/${selected.id}`, {
          method: 'PUT',
          body: JSON.stringify(dModal.form),
        })
      }
      setDModal(null)
      await reload()
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function removeRoulette() {
    if (!selected) return
    if (!window.confirm(`"${selected.title}" 댄스룰렛과 등록된 노래를 모두 삭제할까요?`)) return
    try {
      await api(`/api/v2/dance/roulettes/${selected.id}`, { method: 'DELETE' })
      setSelectedId(null)
      await reload()
    } catch (e) {
      setMessage(String(e))
    }
  }

  async function saveSong() {
    if (!selected || !songName.trim()) return
    setBusy(true)
    setMessage('')
    try {
      const fd = new FormData()
      fd.append('dance_name', songName.trim())
      const file = fileRef.current?.files?.[0]
      if (file) fd.append('song', file)
      await apiForm(`/api/v2/dance/roulettes/${selected.id}/items`, fd)
      setSongModal(false)
      setSongName('')
      if (fileRef.current) fileRef.current.value = ''
      await reload()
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
    if (!selected) return
    setMessage('')
    try {
      const r = await api<{ total_spins: number; overlay_connected: boolean }>('/api/v2/dance/test-spin', {
        method: 'POST',
        body: JSON.stringify({ roulette_id: selected.id }),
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
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
        <p className="card-desc" style={{ margin: 0, flex: 1 }}>
          트리거 문구로 시작하는 후원이 오면 발동 · 당첨곡 자동 재생
        </p>
        <button
          className="btn-primary"
          onClick={() =>
            setDModal({
              mode: 'create',
              form: {
                title: '댄스룰렛',
                trigger_text: '댄스룰렛',
                amount: 10000,
                bonus_every: 0,
                bonus_spins: 0,
                is_active: true,
              },
            })
          }
        >
          + 새 댄스룰렛
        </button>
      </div>

      {data === null ? (
        <div className="empty">불러오는 중...</div>
      ) : (
        <>
          {!data.storage_configured && (
            <div className="alert error" style={{ marginTop: 8, marginBottom: 8 }}>
              노래 저장소(R2)가 설정되지 않아 파일 업로드가 비활성입니다
            </div>
          )}

          {data.roulettes.length === 0 ? (
            <div className="empty">
              <span className="big">💃</span>
              등록된 댄스룰렛이 없습니다. 트리거 문구별로 여러 개 만들 수 있어요.
            </div>
          ) : (
            data.roulettes.map((r) => (
              <div
                key={r.id}
                className={`list-card ${r.id === selectedId ? 'selected' : ''}`}
                onClick={() => setSelectedId(r.id === selectedId ? null : r.id)}
              >
                <div>
                  <h4>💃 {r.title}</h4>
                  <div className="meta">
                    "{r.trigger_text}" · {r.amount.toLocaleString()}원 · 노래 {r.items.length}곡
                    {r.bonus_every > 0 && ` · 보너스 ${r.bonus_every}+${r.bonus_spins}`}
                  </div>
                </div>
                <span className={`pill ${r.is_active ? 'on' : ''}`}>{r.is_active ? '활성' : '비활성'}</span>
              </div>
            ))
          )}

          {/* ── 상세 패널 ── */}
          {selected && (
            <div
              style={{ border: '1px solid var(--color-accent)', borderRadius: 12, padding: 16, marginTop: 14 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <b style={{ fontSize: 15 }}>{selected.title}</b>
                <span style={{ flex: 1 }} />
                <button
                  className="btn-small"
                  onClick={() =>
                    setDModal({
                      mode: 'edit',
                      form: {
                        title: selected.title,
                        trigger_text: selected.trigger_text,
                        amount: selected.amount,
                        bonus_every: selected.bonus_every,
                        bonus_spins: selected.bonus_spins,
                        is_active: selected.is_active,
                      },
                    })
                  }
                >
                  수정
                </button>
                <button className="btn-small" onClick={removeRoulette}>
                  삭제
                </button>
              </div>
              <div className="detail-info">
                트리거 <b style={{ color: 'var(--color-accent)' }}>"{selected.trigger_text}"</b> · 금액{' '}
                <b>{selected.amount.toLocaleString()}원</b> · 보너스{' '}
                <b>{selected.bonus_every > 0 ? `${selected.bonus_every}+${selected.bonus_spins}` : '없음'}</b> ·
                <span className={`pill ${selected.is_active ? 'on' : ''}`}>
                  {selected.is_active ? '활성' : '비활성'}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', margin: '12px 0 4px' }}>
                <b style={{ fontSize: 13 }}>노래 목록 · 균등 확률 (1/{selected.items.length || 1})</b>
                <span style={{ flex: 1 }} />
                <button className="btn-small" onClick={() => setSongModal(true)}>
                  + 노래 추가
                </button>
              </div>

              {selected.items.length === 0 ? (
                <div className="empty">등록된 노래가 없습니다.</div>
              ) : (
                <table className="items-table">
                  <thead>
                    <tr>
                      <th>댄스</th>
                      <th>노래</th>
                      <th>활성</th>
                      <th>작업</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.items.map((item) => (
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
                            삭제
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                <button className="btn-primary" onClick={testSpin} disabled={selected.items.length === 0}>
                  테스트 스핀
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {message && <div className={alertClass(message)}>{message}</div>}

      {/* ── 댄스룰렛 생성/수정 모달 ── */}
      <Modal
        title={dModal?.mode === 'create' ? '새 댄스룰렛' : '댄스룰렛 수정'}
        open={dModal !== null}
        onClose={() => setDModal(null)}
        actions={
          <>
            <button className="btn-small" onClick={() => setDModal(null)}>
              취소
            </button>
            <button
              className="btn-primary"
              onClick={saveDanceModal}
              disabled={busy || !dModal?.form.title || !dModal?.form.trigger_text}
            >
              {dModal?.mode === 'create' ? '생성' : '저장'}
            </button>
          </>
        }
      >
        {dModal && (
          <>
            <div className="form-group">
              <label>이름</label>
              <input
                value={dModal.form.title}
                onChange={(e) => setDModal({ ...dModal, form: { ...dModal.form, title: e.target.value } })}
              />
            </div>
            <div className="form-group">
              <label>트리거 문구 (후원 메시지가 이 문구로 시작하면 발동)</label>
              <input
                value={dModal.form.trigger_text}
                maxLength={50}
                onChange={(e) =>
                  setDModal({ ...dModal, form: { ...dModal.form, trigger_text: e.target.value } })
                }
              />
            </div>
            <div className="form-group">
              <label>기준 금액 (원)</label>
              <input
                type="number"
                min={100}
                value={dModal.form.amount}
                onChange={(e) =>
                  setDModal({ ...dModal, form: { ...dModal.form, amount: Number(e.target.value) } })
                }
              />
            </div>
            <div className="form-group">
              <label>보너스 기준 연차 (0 = 사용 안 함)</label>
              <input
                type="number"
                min={0}
                value={dModal.form.bonus_every}
                onChange={(e) =>
                  setDModal({ ...dModal, form: { ...dModal.form, bonus_every: Number(e.target.value) } })
                }
              />
            </div>
            <div className="form-group">
              <label>보너스 스핀 수</label>
              <input
                type="number"
                min={0}
                value={dModal.form.bonus_spins}
                onChange={(e) =>
                  setDModal({ ...dModal, form: { ...dModal.form, bonus_spins: Number(e.target.value) } })
                }
              />
            </div>
            <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <label style={{ margin: 0 }}>활성화</label>
              <span className="switch">
                <input
                  type="checkbox"
                  checked={dModal.form.is_active}
                  onChange={(e) =>
                    setDModal({ ...dModal, form: { ...dModal.form, is_active: e.target.checked } })
                  }
                />
                <i />
              </span>
            </div>
          </>
        )}
      </Modal>

      {/* ── 노래 추가 모달 ── */}
      <Modal
        title="노래 추가"
        open={songModal}
        onClose={() => setSongModal(false)}
        actions={
          <>
            <button className="btn-small" onClick={() => setSongModal(false)}>
              취소
            </button>
            <button className="btn-primary" onClick={saveSong} disabled={busy || !songName.trim()}>
              추가
            </button>
          </>
        }
      >
        <div className="form-group">
          <label>댄스 이름</label>
          <input value={songName} onChange={(e) => setSongName(e.target.value)} placeholder="예: 러블리즈 - Ah-Choo" />
        </div>
        <div className="form-group">
          <label>노래 파일 (mp3 · m4a · ogg · wav · aac, 20MB 이하 — 생략 가능)</label>
          <input type="file" accept="audio/*" ref={fileRef} disabled={!data?.storage_configured} />
        </div>
      </Modal>
    </div>
  )
}
