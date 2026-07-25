import { useEffect, useState } from 'react'
import { api } from '../api/client'
import Layout from '../components/Layout'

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

function CommandsCard() {
  const [commands, setCommands] = useState<Command[] | null>(null)
  const [message, setMessage] = useState('')
  const [newCmd, setNewCmd] = useState('')
  const [newResp, setNewResp] = useState('')
  const [busy, setBusy] = useState(false)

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

  async function add() {
    if (!newCmd.trim() || !newResp.trim()) return
    setBusy(true)
    setMessage('')
    try {
      await api('/api/v2/chat-commands', {
        method: 'POST',
        body: JSON.stringify({ command: newCmd.trim(), response: newResp.trim(), is_active: true }),
      })
      setNewCmd('')
      setNewResp('')
      setMessage('✅ 명령어가 등록되었습니다')
      await reload()
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function toggle(c: Command) {
    try {
      await api(`/api/v2/chat-commands/${c.id}`, {
        method: 'PUT',
        body: JSON.stringify({ command: c.command, response: c.response, is_active: !c.is_active }),
      })
      await reload()
    } catch (e) {
      setMessage(String(e))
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
        <div>
          <h3 className="card-title">채팅 명령어</h3>
          <p className="card-desc">시청자가 명령어를 치면 봇이 즉시 응답합니다 · {'{{닉네임}}'} → 시청자 닉네임</p>
        </div>
      </div>

      {commands === null ? (
        <div className="empty">불러오는 중...</div>
      ) : commands.length === 0 ? (
        <div className="empty">
          <span className="big">💬</span>
          등록된 명령어가 없습니다. 예) <b>!룰렛</b> → "룰렛 확률표는 공지를 확인하세요!"
        </div>
      ) : (
        <table className="items-table">
          <thead>
            <tr>
              <th>명령어</th>
              <th>응답</th>
              <th>활성</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {commands.map((c) => (
              <tr key={c.id}>
                <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{c.command}</td>
                <td style={{ color: 'var(--color-text-dim)' }}>{c.response}</td>
                <td>
                  <span className="switch">
                    <input type="checkbox" checked={c.is_active} onChange={() => toggle(c)} />
                    <i />
                  </span>
                </td>
                <td>
                  <button className="btn-small" onClick={() => remove(c)}>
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
          placeholder="!명령어"
          value={newCmd}
          onChange={(e) => setNewCmd(e.target.value)}
          style={{ width: 110 }}
          maxLength={50}
        />
        <input
          placeholder="응답 내용 ({{닉네임}} 치환 가능)"
          value={newResp}
          onChange={(e) => setNewResp(e.target.value)}
          style={{ flex: 1, minWidth: 180 }}
          maxLength={100}
        />
        <button className="btn-primary" onClick={add} disabled={busy || !newCmd.trim() || !newResp.trim()}>
          + 추가
        </button>
      </div>
      <p style={{ fontSize: 12, color: 'var(--color-text-dim)', marginTop: 8 }}>
        !를 붙이면 "!명령어"로, 안 붙이면 해당 단어 그대로 반응합니다
      </p>
      {message && <div className={alertClass(message)}>{message}</div>}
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
  const [newMsg, setNewMsg] = useState('')
  const [newInterval, setNewInterval] = useState(30)
  const [busy, setBusy] = useState(false)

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

  async function add() {
    if (!newMsg.trim()) return
    setBusy(true)
    setMessage('')
    try {
      await api('/api/v2/chat-schedules', {
        method: 'POST',
        body: JSON.stringify({ message: newMsg.trim(), interval_minutes: newInterval, is_active: true }),
      })
      setNewMsg('')
      setMessage('✅ 배치가 등록되었습니다')
      await reload()
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function toggle(s: Schedule) {
    try {
      await api(`/api/v2/chat-schedules/${s.id}`, {
        method: 'PUT',
        body: JSON.stringify({ message: s.message, interval_minutes: s.interval_minutes, is_active: !s.is_active }),
      })
      await reload()
    } catch (e) {
      setMessage(String(e))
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
        <div>
          <h3 className="card-title">채팅 배치</h3>
          <p className="card-desc">방송 연결 중 설정한 간격으로 봇이 자동 채팅을 보냅니다</p>
        </div>
      </div>

      {schedules === null ? (
        <div className="empty">불러오는 중...</div>
      ) : schedules.length === 0 ? (
        <div className="empty">
          <span className="big">⏰</span>
          등록된 배치가 없습니다. 예) "룰렛 확률표 : cafe.naver.com/…" 30분마다
        </div>
      ) : (
        <table className="items-table">
          <thead>
            <tr>
              <th>문구</th>
              <th>간격</th>
              <th>활성</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {schedules.map((s) => (
              <tr key={s.id}>
                <td style={{ color: 'var(--color-text-dim)' }}>{s.message}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{intervalLabel(s.interval_minutes)}</td>
                <td>
                  <span className="switch">
                    <input type="checkbox" checked={s.is_active} onChange={() => toggle(s)} />
                    <i />
                  </span>
                </td>
                <td>
                  <button className="btn-small" onClick={() => remove(s)}>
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
          placeholder="자동으로 보낼 채팅 문구"
          value={newMsg}
          onChange={(e) => setNewMsg(e.target.value)}
          style={{ flex: 1, minWidth: 180 }}
          maxLength={100}
        />
        <select value={newInterval} onChange={(e) => setNewInterval(Number(e.target.value))}>
          {INTERVALS.map((i) => (
            <option key={i.value} value={i.value}>
              {i.label}
            </option>
          ))}
        </select>
        <button className="btn-primary" onClick={add} disabled={busy || !newMsg.trim()}>
          + 추가
        </button>
      </div>
      <p style={{ fontSize: 12, color: 'var(--color-text-dim)', marginTop: 8 }}>
        변경 사항은 진행 중인 방송에도 바로 반영됩니다
      </p>
      {message && <div className={alertClass(message)}>{message}</div>}
    </div>
  )
}
