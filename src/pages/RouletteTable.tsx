import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { apiUrl } from '../api/client'

// 시청자 공개용 확률표 — 로그인 불필요, 스트리머가 카페/공지에 URL 공유.

interface TableItem {
  content: string
  probability: number
  guaranteed_every: number
}

interface TableRoulette {
  title: string
  amount: number
  bonus_every: number
  bonus_spins: number
  items: TableItem[]
}

interface TableDance {
  title: string
  trigger_text: string
  amount: number
  bonus_every: number
  bonus_spins: number
  items: string[]
}

interface TableData {
  streamer: string
  amount_roulettes: TableRoulette[]
  dance_roulettes: TableDance[]
}

const BAR_COLORS = ['#00de9b', '#7c5cbf', '#e9a045', '#45a0e9', '#e94560', '#45e9d5', '#e945d5', '#a3e945']

const bonusLabel = (every: number, spins: number) => (every > 0 ? `${every}연차마다 +${spins}` : '없음')

export default function RouletteTable() {
  const { token } = useParams()
  const [data, setData] = useState<TableData | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!token) return
    fetch(apiUrl(`/api/v2/public/roulette-table/${token}`))
      .then(async (r) => {
        if (!r.ok) throw new Error('확률표를 찾을 수 없습니다')
        setData(await r.json())
      })
      .catch((e) => setError(String(e.message ?? e)))
  }, [token])

  if (error) {
    return (
      <div className="page" style={{ maxWidth: 720 }}>
        <div className="card">
          <div className="empty">
            <span className="big">🔍</span>
            {error}
          </div>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="page" style={{ maxWidth: 720 }}>
        <div className="card">
          <div className="empty">불러오는 중...</div>
        </div>
      </div>
    )
  }

  return (
    <div className="page" style={{ maxWidth: 720 }}>
      <h1 className="page-title" style={{ textAlign: 'center' }}>
        🎰 {data.streamer}님의 룰렛 확률표
      </h1>
      <p className="page-sub" style={{ textAlign: 'center' }}>
        실시간 설정과 자동으로 동기화됩니다
      </p>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-header">
          <div className="card-icon">📌</div>
          <div>
            <h3 className="card-title">참여 방법</h3>
          </div>
        </div>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.9, color: 'var(--color-text-dim)' }}>
          {data.amount_roulettes.length > 0 && (
            <li>
              <b style={{ color: 'var(--color-text)' }}>금액 룰렛</b> — 기준 금액만큼 후원하면 자동으로
              돌아갑니다 ({data.amount_roulettes.map((r) => `${r.amount.toLocaleString()}원`).join(' / ')})
              · 금액의 배수만큼 연속 스핀
            </li>
          )}
          {data.dance_roulettes.map((d) => (
            <li key={d.trigger_text}>
              <b style={{ color: 'var(--color-text)' }}>{d.title}</b> — {d.amount.toLocaleString()}원 이상
              후원 + 메시지를 <b style={{ color: 'var(--color-accent)' }}>"{d.trigger_text}"</b>으로 시작
            </li>
          ))}
        </ul>
      </div>

      {data.amount_roulettes.map((r) => (
        <RouletteCard key={r.title + r.amount} roulette={r} />
      ))}

      {data.dance_roulettes.map((d) => (
        <div className="card" style={{ marginBottom: 16 }} key={d.trigger_text}>
          <div className="card-header">
            <div className="card-icon">💃</div>
            <div>
              <h3 className="card-title">{d.title}</h3>
              <p className="card-desc">
                "{d.trigger_text}" · {d.amount.toLocaleString()}원 · 균등 확률 (1/{d.items.length}) · 보너스:{' '}
                {bonusLabel(d.bonus_every, d.bonus_spins)}
              </p>
            </div>
          </div>
          <table className="items-table">
            <thead>
              <tr>
                <th style={{ width: 40 }}>#</th>
                <th>댄스</th>
              </tr>
            </thead>
            <tbody>
              {d.items.map((name, i) => (
                <tr key={i}>
                  <td style={{ color: 'var(--color-text-dim)' }}>{i + 1}</td>
                  <td>{name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--color-text-dim)', margin: '24px 0' }}>
        powered by 빈봇
      </p>
    </div>
  )
}

function RouletteCard({ roulette: r }: { roulette: TableRoulette }) {
  const total = r.items.reduce((s, i) => s + i.probability, 0) || 1
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="card-header">
        <div className="card-icon">🎰</div>
        <div>
          <h3 className="card-title">{r.title}</h3>
          <p className="card-desc">
            {r.amount.toLocaleString()}원 · 보너스: {bonusLabel(r.bonus_every, r.bonus_spins)}
          </p>
        </div>
      </div>

      <table className="items-table">
        <thead>
          <tr>
            <th>내용</th>
            <th style={{ width: '40%' }}>확률</th>
            <th style={{ width: 90 }}>천장</th>
          </tr>
        </thead>
        <tbody>
          {r.items.map((it, i) => (
            <tr key={i}>
              <td style={{ fontWeight: 600 }}>{it.content}</td>
              <td>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div
                    style={{
                      flex: 1,
                      height: 8,
                      borderRadius: 4,
                      background: 'var(--color-input-bg)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.max(2, (it.probability / total) * 100)}%`,
                        height: '100%',
                        borderRadius: 4,
                        background: BAR_COLORS[i % BAR_COLORS.length],
                      }}
                    />
                  </div>
                  <span style={{ fontSize: 12, whiteSpace: 'nowrap', minWidth: 52, textAlign: 'right' }}>
                    {it.probability.toFixed(2)}%
                  </span>
                </div>
              </td>
              <td style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                {it.guaranteed_every > 0 ? (
                  <span style={{ color: 'var(--color-accent)' }}>{it.guaranteed_every}연차 확정</span>
                ) : (
                  <span style={{ color: 'var(--color-text-dim)' }}>-</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* 전체 확률 분포 바 */}
      <div style={{ display: 'flex', height: 10, borderRadius: 5, overflow: 'hidden', marginTop: 12 }}>
        {r.items.map((it, i) => (
          <div
            key={i}
            title={`${it.content} ${it.probability.toFixed(2)}%`}
            style={{
              width: `${(it.probability / total) * 100}%`,
              background: BAR_COLORS[i % BAR_COLORS.length],
            }}
          />
        ))}
      </div>
    </div>
  )
}
