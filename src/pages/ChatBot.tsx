import { useEffect, useState } from 'react'
import { api } from '../api/client'
import Layout from '../components/Layout'
import Modal from '../components/Modal'

/* v1 chat-commands/chat-schedule UX 포팅 — 목록 카드 + [수정][삭제] + 추가/수정 모달 */

const alertClass = (msg: string) => `alert ${/^[✅]/u.test(msg) ? 'ok' : 'error'}`

export default function ChatBot() {
  return (
    <Layout>
      <div className="page">
        <h1 className="page-title">채팅봇</h1>
        <p className="page-sub">봇 계정이 자동으로 응답하는 명령어와 주기 안내 채팅을 관리하세요</p>
        <div className="page-grid">
          <div className="stack">
            <CommandsCard />
          </div>
          <div className="stack">
            <SchedulesCard />
          </div>
        </div>
      </div>
    </Layout>
  )
}

/* ── 채팅 명령어 ── */

interface Command {
  id: number
  command: string
  response: string
  is_active: boolean
}

interface CommandForm {
  command: string
  response: string
  is_active: boolean
}

function CommandsCard() {
  const [commands, setCommands] = useState<Command[] | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [modal, setModal] = useState<{ id: number | null; form: CommandForm } | null>(null)

  async function reload() {
    try {
      setCommands(await api<Command[]>('/api/v2/chat-commands'))
    } catch (e) {
      setMessage(String(e))
    }
  }

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function openAdd() {
    setModal({ id: null, form: { command: '', response: '', is_active: true } })
  }

  function openEdit(c: Command) {
    setModal({ id: c.id, form: { command: c.command, response: c.response, is_active: c.is_active } })
  }

  async function save() {
    if (!modal) return
    setBusy(true)
    setMessage('')
    try {
      if (modal.id === null) {
        await api('/api/v2/chat-commands', { method: 'POST', body: JSON.stringify(modal.form) })
      } else {
        await api(`/api/v2/chat-commands/${modal.id}`, { method: 'PUT', body: JSON.stringify(modal.form) })
      }
      setModal(null)
      setMessage('✅ 저장되었습니다')
      await reload()
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function remove(c: Command) {
    if (!window.confirm(`"${c.command}" 명령어를 삭제할까요?`)) return
    try {
      await api(`/api/v2/chat-commands/${c.id}`, { method: 'DELETE' })
      await reload()
    } catch (e) {
      setMessage(String(e))
    }
  }

  return (
    <div className="card">
      <div className="card-header">
        <div className="card-icon">💬</div>
        <div style={{ flex: 1 }}>
          <h3 className="card-title">채팅 명령어</h3>
          <p className="card-desc">시청자가 명령어를 치면 봇이 즉시 응답합니다</p>
        </div>
        <button className="btn-primary" onClick={openAdd}>
          + 명령어 추가
        </button>
      </div>

      {commands === null ? (
        <div className="empty">불러오는 중...</div>
      ) : commands.length === 0 ? (
        <div className="empty">
          <span className="big">💬</span>
          등록된 명령어가 없습니다. 예) <b>!룰렛</b> → "룰렛 확률표는 공지를 확인하세요!"
        </div>
      ) : (
        commands.map((c) => (
          <div className="list-card" key={c.id} style={{ cursor: 'default' }}>
            <div style={{ minWidth: 0 }}>
              <h4>{c.command}</h4>
              <div className="meta">
                {c.response} ·{' '}
                <span className={`pill ${c.is_active ? 'on' : ''}`}>{c.is_active ? '활성' : '비활성'}</span>
              </div>
            </div>
            <div className="actions">
              <button className="btn-small" onClick={() => openEdit(c)}>
                수정
              </button>
              <button className="btn-small" onClick={() => remove(c)}>
                삭제
              </button>
            </div>
          </div>
        ))
      )}

      <p style={{ fontSize: 12, color: 'var(--color-text-dim)', marginTop: 10 }}>
        !를 붙이면 "!명령어"로, 안 붙이면 해당 단어 그대로 반응합니다
      </p>
      {message && <div className={alertClass(message)}>{message}</div>}

      <Modal
        title={modal?.id === null ? '명령어 추가' : '명령어 수정'}
        open={modal !== null}
        onClose={() => setModal(null)}
        actions={
          <>
            <button className="btn-small" onClick={() => setModal(null)}>
              취소
            </button>
            <button
              className="btn-primary"
              onClick={save}
              disabled={busy || !modal?.form.command.trim() || !modal?.form.response.trim()}
            >
              저장
            </button>
          </>
        }
      >
        {modal && (
          <>
            <div className="form-group">
              <label>명령어 ( !를 붙이면 !명령어로 동작 )</label>
              <input
                value={modal.form.command}
                maxLength={50}
                placeholder="!룰렛 또는 빈하"
                onChange={(e) => setModal({ ...modal, form: { ...modal.form, command: e.target.value } })}
              />
            </div>
            <div className="form-group">
              <label>응답 내용 ( {'{{닉네임}}'} → 채팅 친 사람 닉네임 )</label>
              <input
                value={modal.form.response}
                maxLength={100}
                placeholder="{{닉네임}}님 환영합니다!"
                onChange={(e) => setModal({ ...modal, form: { ...modal.form, response: e.target.value } })}
              />
            </div>
            <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <label style={{ margin: 0 }}>활성화</label>
              <span className="switch">
                <input
                  type="checkbox"
                  checked={modal.form.is_active}
                  onChange={(e) => setModal({ ...modal, form: { ...modal.form, is_active: e.target.checked } })}
                />
                <i />
              </span>
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}

/* ── 채팅 배치 (주기 안내 채팅) ── */

interface Schedule {
  id: number
  message: string
  interval_minutes: number
  is_active: boolean
}

interface ScheduleForm {
  message: string
  interval_minutes: number
  is_active: boolean
}

const INTERVALS = [
  { value: 0, label: '방송 시작 시 1회' },
  { value: 10, label: '10분마다' },
  { value: 30, label: '30분마다' },
  { value: 60, label: '1시간마다' },
  { value: 120, label: '2시간마다' },
]

const intervalLabel = (m: number) =>
  INTERVALS.find((i) => i.value === m)?.label ?? (m < 60 ? `${m}분마다` : `${m / 60}시간마다`)

function SchedulesCard() {
  const [schedules, setSchedules] = useState<Schedule[] | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [modal, setModal] = useState<{ id: number | null; form: ScheduleForm } | null>(null)

  async function reload() {
    try {
      setSchedules(await api<Schedule[]>('/api/v2/chat-schedules'))
    } catch (e) {
      setMessage(String(e))
    }
  }

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function openAdd() {
    setModal({ id: null, form: { message: '', interval_minutes: 30, is_active: true } })
  }

  function openEdit(s: Schedule) {
    setModal({ id: s.id, form: { message: s.message, interval_minutes: s.interval_minutes, is_active: s.is_active } })
  }

  async function save() {
    if (!modal) return
    setBusy(true)
    setMessage('')
    try {
      if (modal.id === null) {
        await api('/api/v2/chat-schedules', { method: 'POST', body: JSON.stringify(modal.form) })
      } else {
        await api(`/api/v2/chat-schedules/${modal.id}`, { method: 'PUT', body: JSON.stringify(modal.form) })
      }
      setModal(null)
      setMessage('✅ 저장되었습니다')
      await reload()
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function remove(s: Schedule) {
    if (!window.confirm('이 배치를 삭제할까요?')) return
    try {
      await api(`/api/v2/chat-schedules/${s.id}`, { method: 'DELETE' })
      await reload()
    } catch (e) {
      setMessage(String(e))
    }
  }

  return (
    <div className="card">
      <div className="card-header">
        <div className="card-icon">⏰</div>
        <div style={{ flex: 1 }}>
          <h3 className="card-title">채팅 배치</h3>
          <p className="card-desc">방송 연결 중 설정한 간격으로 봇이 자동 채팅을 보냅니다</p>
        </div>
        <button className="btn-primary" onClick={openAdd}>
          + 스케줄 추가
        </button>
      </div>

      {schedules === null ? (
        <div className="empty">불러오는 중...</div>
      ) : schedules.length === 0 ? (
        <div className="empty">
          <span className="big">⏰</span>
          등록된 배치가 없습니다. 예) "룰렛 확률표 : cafe.naver.com/…" 30분마다
        </div>
      ) : (
        schedules.map((s) => (
          <div className="list-card" key={s.id} style={{ cursor: 'default' }}>
            <div style={{ minWidth: 0 }}>
              <h4>{s.message}</h4>
              <div className="meta">
                {intervalLabel(s.interval_minutes)} ·{' '}
                <span className={`pill ${s.is_active ? 'on' : ''}`}>{s.is_active ? '활성' : '비활성'}</span>
              </div>
            </div>
            <div className="actions">
              <button className="btn-small" onClick={() => openEdit(s)}>
                수정
              </button>
              <button className="btn-small" onClick={() => remove(s)}>
                삭제
              </button>
            </div>
          </div>
        ))
      )}

      <p style={{ fontSize: 12, color: 'var(--color-text-dim)', marginTop: 10 }}>
        변경 사항은 진행 중인 방송에도 바로 반영됩니다
      </p>
      {message && <div className={alertClass(message)}>{message}</div>}

      <Modal
        title={modal?.id === null ? '스케줄 추가' : '스케줄 수정'}
        open={modal !== null}
        onClose={() => setModal(null)}
        actions={
          <>
            <button className="btn-small" onClick={() => setModal(null)}>
              취소
            </button>
            <button className="btn-primary" onClick={save} disabled={busy || !modal?.form.message.trim()}>
              저장
            </button>
          </>
        }
      >
        {modal && (
          <>
            <div className="form-group">
              <label>채팅 문구</label>
              <input
                value={modal.form.message}
                maxLength={100}
                placeholder="룰렛 확률 : https://..."
                onChange={(e) => setModal({ ...modal, form: { ...modal.form, message: e.target.value } })}
              />
            </div>
            <div className="form-group">
              <label>배치 간격</label>
              <select
                value={modal.form.interval_minutes}
                onChange={(e) =>
                  setModal({ ...modal, form: { ...modal.form, interval_minutes: Number(e.target.value) } })
                }
              >
                {INTERVALS.map((i) => (
                  <option key={i.value} value={i.value}>
                    {i.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <label style={{ margin: 0 }}>활성화</label>
              <span className="switch">
                <input
                  type="checkbox"
                  checked={modal.form.is_active}
                  onChange={(e) => setModal({ ...modal, form: { ...modal.form, is_active: e.target.checked } })}
                />
                <i />
              </span>
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}
