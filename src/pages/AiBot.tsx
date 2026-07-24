import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, wsUrl } from '../api/client'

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

export default function AiBot() {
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
      setTestResult(r.error ? `❌ ${r.error}` : `💬 ${r.response}${r.would_send ? '' : ' (SKIP/필터 — 전송 안 됨)'}`)
      reload()
    } catch (e) {
      setTestResult(String(e))
    }
  }

  if (!settings)
    return (
      <div className="center-page">
        <div className="card">
          {message || '불러오는 중...'}
          <p>
            <Link to="/dashboard">← 대시보드</Link>
          </p>
        </div>
      </div>
    )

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
    <div className="center-page" style={{ padding: '2rem 1rem', justifyContent: 'flex-start' }}>
      <div className="card" style={{ width: 'min(680px, 100%)' }}>
        <p style={{ marginTop: 0 }}>
          <Link to="/dashboard">← 대시보드</Link>
        </p>
        <h2 style={{ marginTop: 0 }}>AI 챗봇 ({settings.bot_name})</h2>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {badge(settings.is_enabled, settings.is_enabled ? '봇 ON' : '봇 OFF')}
          {badge(wsConnected, wsConnected ? '서버 연결됨' : '서버 연결 안 됨')}
          {badge(sttState === '듣는 중', `마이크: ${sttState}`)}
          {engineStatus && badge(engineStatus.running, engineStatus.running ? '엔진 가동' : '엔진 대기')}
          <button className="btn-primary" onClick={toggleBot}>
            봇 {settings.is_enabled ? '끄기' : '켜기'}
          </button>
        </div>
        {usage && (
          <p style={{ fontSize: 14 }}>
            이번 달 사용량: <strong>{usage.call_count}</strong> / {usage.limit}회 (남은 횟수 {usage.remaining})
          </p>
        )}
        {engineStatus?.last_error && (
          <p style={{ color: 'var(--color-error)', fontSize: 13 }}>⚠️ {engineStatus.last_error}</p>
        )}
        <p style={{ color: 'var(--color-secondary)', fontSize: 13 }}>
          엔진은 오버레이(OBS)가 열려 있을 때 가동됩니다. 방송 중엔 이 탭을 켜두세요 (백그라운드로 두면 인식이
          끊길 수 있어 별도 창 권장).
        </p>
      </div>

      <div className="card" style={{ width: 'min(680px, 100%)' }}>
        <h3 style={{ marginTop: 0 }}>🎙️ 마이크 (음성 → 텍스트)</h3>
        <button className="btn-primary" onClick={sttOn ? stopStt : startStt}>
          {sttOn ? '음성 인식 중지' : '음성 인식 시작'}
        </button>
        <div style={{ marginTop: 12, fontSize: 14 }}>
          {transcripts.length === 0 && !interim && (
            <p style={{ color: 'var(--color-secondary)' }}>인식된 발화가 여기에 표시됩니다.</p>
          )}
          {transcripts.map((t, i) => (
            <div key={i}>· {t}</div>
          ))}
          {interim && <div style={{ opacity: 0.5 }}>· {interim}…</div>}
        </div>
      </div>

      <div className="card" style={{ width: 'min(680px, 100%)' }}>
        <h3 style={{ marginTop: 0 }}>설정</h3>
        <div className="form-row">
          <label>
            봇 이름 (호명용)
            <input value={settings.bot_name} onChange={(e) => setSettings({ ...settings, bot_name: e.target.value })} />
          </label>
          <label style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <input
              type="checkbox"
              checked={settings.use_prefix}
              onChange={(e) => setSettings({ ...settings, use_prefix: e.target.checked })}
            />
            [{settings.bot_name}] 프리픽스
          </label>
        </div>
        <label style={{ display: 'block', fontSize: 14 }}>
          페르소나
          <textarea
            value={settings.persona}
            onChange={(e) => setSettings({ ...settings, persona: e.target.value })}
            rows={4}
            style={{ width: '100%', marginTop: 4 }}
            placeholder="예: 시메빈 방송의 마스코트. 장난기 많고 게임을 좋아함. 반말 채팅체를 쓴다."
          />
        </label>
        <div className="form-row" style={{ marginTop: 8 }}>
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
        <label style={{ display: 'block', fontSize: 14, marginTop: 8 }}>
          금칙어 (콤마 구분)
          <input
            value={settings.banned_words}
            onChange={(e) => setSettings({ ...settings, banned_words: e.target.value })}
            style={{ width: '100%', marginTop: 4 }}
          />
        </label>
        <div style={{ display: 'flex', gap: 8, marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn-primary" onClick={saveSettings}>
            저장
          </button>
          <button className="btn-small" onClick={runTest}>
            🧪 테스트 생성 (전송 안 함)
          </button>
          {message && <span style={{ fontSize: 13 }}>{message}</span>}
        </div>
        {testResult && <p style={{ marginBottom: 0 }}>{testResult}</p>}
      </div>

      <div className="card" style={{ width: 'min(680px, 100%)' }}>
        <h3 style={{ marginTop: 0 }}>최근 AI 발화 로그</h3>
        {logs.length === 0 ? (
          <p style={{ color: 'var(--color-secondary)', fontSize: 14 }}>아직 로그가 없습니다.</p>
        ) : (
          <div style={{ fontSize: 13 }}>
            {logs.map((l) => (
              <div key={l.id} style={{ padding: '4px 0', borderBottom: '1px solid var(--color-secondary)' }}>
                <span style={{ opacity: 0.6 }}>
                  [{l.trigger_type}] {l.was_sent ? '전송됨' : '미전송'} ·{' '}
                  {new Date(l.created_at).toLocaleTimeString()}
                </span>
                <div>{l.response || '(없음)'}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
