import { useEffect, useRef, useState } from 'react'
import { api, wsUrl } from '../api/client'
import Layout from '../components/Layout'

// AI 챗봇 대시보드 (스펙 §4 M1 + §8)
// - 브라우저 STT(Web Speech API)로 스트리머 발화를 텍스트화 → WS로 서버 버퍼에 적재
// - Web Speech는 수십 초마다 세션이 끊기므로 onend에서 재시작하는 루프가 필수
// - 방송 중 이 탭을 열어둬야 함 (백그라운드 스로틀링 주의 → 별도 창 권장)

interface AiSettings {
  is_enabled: boolean
  bot_name: string
  persona: string
  use_prefix: boolean
  min_interval_sec: number
  silence_threshold_min: number
  periodic_interval_min: number
  max_per_hour: number
  banned_words: string
}

interface Usage {
  period: string
  call_count: number
  limit: number
  remaining: number
}

interface EngineStatus {
  running: boolean
  transcript_count: number
  chat_count: number
  sent_this_hour: number
  last_response: string | null
  last_error: string | null
  last_transcript: string | null
}

interface LogRow {
  id: number
  trigger_type: string
  response: string | null
  was_sent: boolean
  created_at: string
}

const alertClass = (msg: string) => `alert ${/^[✅💬🎰💃]/u.test(msg) ? 'ok' : 'error'}`

export default function AiBot() {
  return (
    <Layout>
      <AiBotBody />
    </Layout>
  )
}

function AiBotBody() {
  const [settings, setSettings] = useState<AiSettings | null>(null)
  const [usage, setUsage] = useState<Usage | null>(null)
  const [engineStatus, setEngineStatus] = useState<EngineStatus | null>(null)
  const [logs, setLogs] = useState<LogRow[]>([])
  const [message, setMessage] = useState('')
  const [testResult, setTestResult] = useState('')

  const [sttOn, setSttOn] = useState(false)
  const [sttState, setSttState] = useState<'꺼짐' | '듣는 중' | '재시작 중' | '오류'>('꺼짐')
  const [wsConnected, setWsConnected] = useState(false)
  const [transcripts, setTranscripts] = useState<string[]>([])
  const [interim, setInterim] = useState('')

  const sttOnRef = useRef(false)
  const recognitionRef = useRef<{ start: () => void; stop: () => void } | null>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const unmountedRef = useRef(false)

  async function reload() {
    try {
      setSettings(await api<AiSettings>('/api/v2/ai-bot/settings'))
      setUsage(await api<Usage>('/api/v2/ai-bot/usage'))
      setEngineStatus(await api<EngineStatus>('/api/v2/ai-bot/status'))
      setLogs(await api<LogRow[]>('/api/v2/ai-bot/logs?limit=15'))
    } catch (e) {
      setMessage(String(e))
    }
  }

  // ── 대시보드 WebSocket (transcript 전송 통로) ──
  useEffect(() => {
    unmountedRef.current = false
    let retry = 0

    function connect() {
      if (unmountedRef.current) return
      const token = localStorage.getItem('crp_access')
      if (!token) return
      const ws = new WebSocket(wsUrl(`/ws/dashboard?token=${encodeURIComponent(token)}`))
      wsRef.current = ws
      ws.onopen = () => {
        retry = 0
        setWsConnected(true)
        ws.send(JSON.stringify({ type: 'ai:status:get' }))
      }
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data)
          if (msg.type === 'ai:status') setEngineStatus(msg as EngineStatus)
        } catch {
          /* ignore */
        }
      }
      ws.onclose = () => {
        setWsConnected(false)
        if (!unmountedRef.current) {
          retry++
          setTimeout(connect, Math.min(1000 * retry, 5000))
        }
      }
      ws.onerror = () => ws.close()
    }
    connect()
    reload()

    return () => {
      unmountedRef.current = true
      wsRef.current?.close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── STT (Web Speech API) ──
  function startStt() {
    const SR =
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition ||
      (window as unknown as Record<string, unknown>).SpeechRecognition
    if (!SR) {
      setMessage('이 브라우저는 음성 인식을 지원하지 않습니다 (Chrome 사용 권장)')
      return
    }
    sttOnRef.current = true
    setSttOn(true)
    runRecognition(SR as new () => Record<string, unknown>)
  }

  function runRecognition(SR: new () => Record<string, unknown>) {
    const rec = new SR() as unknown as {
      lang: string
      continuous: boolean
      interimResults: boolean
      onresult: (ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void
      onend: () => void
      onerror: (ev: { error?: string }) => void
      start: () => void
      stop: () => void
    }
    rec.lang = 'ko-KR'
    rec.continuous = true
    rec.interimResults = true

    rec.onresult = (ev) => {
      let interimText = ''
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const result = ev.results[i]
        const text = result[0].transcript.trim()
        if (result.isFinal && text) {
          setTranscripts((prev) => [...prev.slice(-14), text])
          wsRef.current?.readyState === WebSocket.OPEN &&
            wsRef.current.send(JSON.stringify({ type: 'ai:transcript', text, ts: Date.now() }))
        } else {
          interimText += text
        }
      }
      setInterim(interimText)
    }
    rec.onend = () => {
      // Web Speech는 수십 초마다 끊김 → 켜져 있는 동안 즉시 재시작 (스펙 §4)
      if (sttOnRef.current) {
        setSttState('재시작 중')
        setTimeout(() => {
          if (sttOnRef.current) {
            try {
              rec.start()
              setSttState('듣는 중')
            } catch {
              runRecognition(SR)
            }
          }
        }, 250)
      } else {
        setSttState('꺼짐')
      }
    }
    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed') {
        sttOnRef.current = false
        setSttOn(false)
        setSttState('오류')
        setMessage('마이크 권한이 거부되었습니다')
      }
    }

    recognitionRef.current = rec
    try {
      rec.start()
      setSttState('듣는 중')
    } catch {
      setSttState('오류')
    }
  }

  function stopStt() {
    sttOnRef.current = false
    setSttOn(false)
    recognitionRef.current?.stop()
    setSttState('꺼짐')
    setInterim('')
  }

  useEffect(() => () => stopStt(), [])

  // ── 액션 ──
  async function toggleBot() {
    try {
      const r = await api<{ is_enabled: boolean }>('/api/v2/ai-bot/toggle', { method: 'POST' })
      setSettings((s) => (s ? { ...s, is_enabled: r.is_enabled } : s))
    } catch (e) {
      setMessage(String(e))
    }
  }

  async function saveSettings() {
    if (!settings) return
    try {
      setSettings(await api<AiSettings>('/api/v2/ai-bot/settings', { method: 'PUT', body: JSON.stringify(settings) }))
      setMessage('✅ 저장됨')
    } catch (e) {
      setMessage(String(e))
    }
  }

  async function runTest() {
    setTestResult('생성 중...')
    try {
      const r = await api<{ response?: string; would_send?: boolean; error?: string }>('/api/v2/ai-bot/test', {
        method: 'POST',
      })
      setTestResult(r.error ? `${r.error}` : `💬 ${r.response}${r.would_send ? '' : ' (SKIP/필터 — 전송 안 됨)'}`)
      reload()
    } catch (e) {
      setTestResult(String(e))
    }
  }

  if (!settings)
    return (
      <div className="page">
        {message ? <div className="alert error">{message}</div> : '불러오는 중...'}
      </div>
    )

  const usagePct = usage ? Math.min(100, Math.round((usage.call_count / usage.limit) * 100)) : 0

  return (
    <div className="page">
      <h1 className="page-title">AI 챗봇 · {settings.bot_name}</h1>
      <p className="page-sub">방송 음성을 알아듣고 맥락에 맞는 채팅을 쳐주는 AI 마스코트</p>

      <div className="page-grid">
        <div className="stack">
          {/* 마이크 */}
          <div className="card">
            <div className="card-header">
              <div className="card-icon">🎙️</div>
              <div>
                <h3 className="card-title">마이크 (음성 → 텍스트)</h3>
                <p className="card-desc">방송 중 이 탭을 켜두세요 · 백그라운드로 두면 끊길 수 있어 별도 창 권장</p>
              </div>
              <span className="spacer" />
              <span className={`pill ${sttState === '듣는 중' ? 'on' : ''}`}>{sttState}</span>
            </div>
            <button className="btn-primary" onClick={sttOn ? stopStt : startStt}>
              {sttOn ? '음성 인식 중지' : '음성 인식 시작'}
            </button>
            <div style={{ marginTop: 14, fontSize: 14, lineHeight: 1.7 }}>
              {transcripts.length === 0 && !interim && (
                <div className="empty" style={{ padding: '18px 0' }}>
                  인식된 발화가 여기에 표시됩니다
                </div>
              )}
              {transcripts.map((t, i) => (
                <div key={i}>· {t}</div>
              ))}
              {interim && <div style={{ opacity: 0.45 }}>· {interim}…</div>}
            </div>
          </div>

          {/* 설정 */}
          <div className="card">
            <div className="card-header">
              <div className="card-icon">⚙️</div>
              <div>
                <h3 className="card-title">봇 설정</h3>
                <p className="card-desc">페르소나와 반응 빈도를 조절하세요</p>
              </div>
            </div>
            <div className="form-row">
              <label>
                봇 이름 (호명용)
                <input value={settings.bot_name} onChange={(e) => setSettings({ ...settings, bot_name: e.target.value })} />
              </label>
              <label>
                [{settings.bot_name}] 프리픽스
                <span className="switch" style={{ marginTop: 6 }}>
                  <input
                    type="checkbox"
                    checked={settings.use_prefix}
                    onChange={(e) => setSettings({ ...settings, use_prefix: e.target.checked })}
                  />
                  <i />
                </span>
              </label>
            </div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: 'var(--color-text-dim)' }}>
              페르소나
              <textarea
                value={settings.persona}
                onChange={(e) => setSettings({ ...settings, persona: e.target.value })}
                rows={4}
                style={{ width: '100%', marginTop: 6 }}
                placeholder="예: 시메빈 방송의 마스코트. 장난기 많고 게임을 좋아함. 반말 채팅체를 쓴다."
              />
            </label>
            <div className="form-row" style={{ marginTop: 10 }}>
              <label>
                최소 쿨다운(초)
                <input
                  type="number"
                  min={10}
                  value={settings.min_interval_sec}
                  onChange={(e) => setSettings({ ...settings, min_interval_sec: Number(e.target.value) })}
                />
              </label>
              <label>
                침묵 기준(분)
                <input
                  type="number"
                  min={1}
                  value={settings.silence_threshold_min}
                  onChange={(e) => setSettings({ ...settings, silence_threshold_min: Number(e.target.value) })}
                />
              </label>
              <label>
                주기 리액션(분)
                <input
                  type="number"
                  min={1}
                  value={settings.periodic_interval_min}
                  onChange={(e) => setSettings({ ...settings, periodic_interval_min: Number(e.target.value) })}
                />
              </label>
              <label>
                시간당 상한
                <input
                  type="number"
                  min={1}
                  value={settings.max_per_hour}
                  onChange={(e) => setSettings({ ...settings, max_per_hour: Number(e.target.value) })}
                />
              </label>
            </div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: 'var(--color-text-dim)', marginTop: 8 }}>
              금칙어 (콤마 구분)
              <input
                value={settings.banned_words}
                onChange={(e) => setSettings({ ...settings, banned_words: e.target.value })}
                style={{ width: '100%', marginTop: 6 }}
              />
            </label>
            <div style={{ display: 'flex', gap: 8, marginTop: 14, alignItems: 'center' }}>
              <button className="btn-primary" onClick={saveSettings}>
                저장
              </button>
            </div>
            {message && <div className={alertClass(message)}>{message}</div>}
          </div>
        </div>

        <div className="stack">
          {/* 상태 */}
          <div className="card">
            <div className="card-header">
              <div className="card-icon">🤖</div>
              <div>
                <h3 className="card-title">봇 상태</h3>
                <p className="card-desc">엔진은 오버레이(OBS)가 열려 있을 때 가동됩니다</p>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
              <span className={`pill ${settings.is_enabled ? 'on' : ''}`}>봇 {settings.is_enabled ? 'ON' : 'OFF'}</span>
              <span className={`pill ${wsConnected ? 'on' : ''}`}>서버 {wsConnected ? '연결됨' : '끊김'}</span>
              {engineStatus && (
                <span className={`pill ${engineStatus.running ? 'on' : ''}`}>
                  엔진 {engineStatus.running ? '가동' : '대기'}
                </span>
              )}
            </div>
            <button className="btn-primary" style={{ width: '100%' }} onClick={toggleBot}>
              봇 {settings.is_enabled ? '끄기' : '켜기'}
            </button>

            {usage && (
              <div style={{ marginTop: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                  <span style={{ color: 'var(--color-text-dim)', fontWeight: 700 }}>이번 달 사용량</span>
                  <span>
                    {usage.call_count} / {usage.limit}회
                  </span>
                </div>
                <div className="progress">
                  <i style={{ width: `${usagePct}%` }} />
                </div>
              </div>
            )}

            {engineStatus && (
              <div className="stat-row" style={{ marginTop: 16 }}>
                <div className="stat">
                  <b>{engineStatus.transcript_count}</b>
                  <span>발화 버퍼</span>
                </div>
                <div className="stat">
                  <b>{engineStatus.chat_count}</b>
                  <span>채팅 버퍼</span>
                </div>
                <div className="stat">
                  <b>{engineStatus.sent_this_hour}</b>
                  <span>시간당 발화</span>
                </div>
              </div>
            )}

            {engineStatus?.last_error && <div className="alert error">{engineStatus.last_error}</div>}

            <div style={{ marginTop: 14 }}>
              <button className="btn-small" style={{ width: '100%' }} onClick={runTest}>
                🧪 테스트 생성 (전송 안 함)
              </button>
              {testResult && <div className={alertClass(testResult)}>{testResult}</div>}
            </div>
          </div>

          {/* 로그 */}
          <div className="card">
            <div className="card-header">
              <div className="card-icon">📜</div>
              <div>
                <h3 className="card-title">최근 AI 발화</h3>
                <p className="card-desc">SKIP 포함 전체 생성 기록</p>
              </div>
            </div>
            {logs.length === 0 ? (
              <div className="empty">아직 로그가 없습니다</div>
            ) : (
              <div>
                {logs.map((l) => (
                  <div key={l.id} className="log-row">
                    <div className="log-meta">
                      <span className="log-tag">{l.trigger_type}</span>
                      <span>{l.was_sent ? '전송됨' : '미전송'}</span>
                      <span>{new Date(l.created_at).toLocaleTimeString()}</span>
                    </div>
                    {l.response || '(없음)'}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
