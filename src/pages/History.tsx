import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client'
import Layout from '../components/Layout'

const PAGE_SIZE = 30

interface HistoryRow {
  id: number
  roulette_type: 'amount' | 'dance'
  donator_nickname: string | null
  donation_amount: number | null
  result_content: string | null
  is_bonus: boolean
  is_guaranteed: boolean
  created_at: string | null
}

interface HistoryData {
  total: number
  rows: HistoryRow[]
}

export default function History() {
  return (
    <Layout>
      <HistoryBody />
    </Layout>
  )
}

function HistoryBody() {
  const [data, setData] = useState<HistoryData | null>(null)
  const [error, setError] = useState('')
  const [page, setPage] = useState(0)
  const [filterType, setFilterType] = useState('')
  const [filterHours, setFilterHours] = useState('12')
  const [filterDonator, setFilterDonator] = useState('')
  const [searchKey, setSearchKey] = useState(0) // 검색 버튼/엔터로 갱신

  const load = useCallback(async () => {
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE) })
    if (filterType) params.set('type', filterType)
    if (filterHours !== '0') params.set('hours', filterHours)
    if (filterDonator.trim()) params.set('donator', filterDonator.trim())
    try {
      setData(await api<HistoryData>(`/api/v2/roulettes/history?${params}`))
      setError('')
    } catch (e) {
      setError(String(e))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, filterType, filterHours, searchKey])

  useEffect(() => {
    load()
  }, [load])

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1

  function goPage(p: number) {
    if (p < 0 || p >= totalPages) return
    setPage(p)
  }

  function search() {
    setPage(0)
    setSearchKey((k) => k + 1)
  }

  return (
    <div className="page">
      <h1 className="page-title">스핀 이력</h1>
      <p className="page-sub">모든 룰렛 결과가 자동으로 기록됩니다 · 후원 시비 방지용 증빙으로 활용하세요</p>

      <div className="card">
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
          <select
            value={filterType}
            onChange={(e) => {
              setFilterType(e.target.value)
              setPage(0)
            }}
          >
            <option value="">전체 유형</option>
            <option value="amount">금액 룰렛</option>
            <option value="dance">댄스 룰렛</option>
          </select>
          <select
            value={filterHours}
            onChange={(e) => {
              setFilterHours(e.target.value)
              setPage(0)
            }}
          >
            <option value="0">전체 기간</option>
            <option value="1">최근 1시간</option>
            <option value="6">최근 6시간</option>
            <option value="12">최근 12시간</option>
            <option value="24">최근 24시간</option>
            <option value="168">최근 7일</option>
          </select>
          <input
            placeholder="후원자 검색..."
            value={filterDonator}
            onChange={(e) => setFilterDonator(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && search()}
            style={{ width: 150 }}
          />
          <button className="btn-small" onClick={search}>
            검색
          </button>
          <span style={{ flex: 1 }} />
          <span style={{ fontSize: 12, color: 'var(--color-text-dim)' }}>
            {data ? `총 ${data.total}건 · ${page + 1}/${totalPages} 페이지` : '로딩 중...'}
          </span>
        </div>

        {error && <div className="alert error">{error}</div>}

        {data && data.rows.length === 0 ? (
          <div className="empty">
            <span className="big">📜</span>
            조건에 맞는 이력이 없습니다
          </div>
        ) : (
          <table className="items-table">
            <thead>
              <tr>
                <th>시간</th>
                <th>유형</th>
                <th>후원자</th>
                <th>금액</th>
                <th>결과</th>
                <th>특이사항</th>
              </tr>
            </thead>
            <tbody>
              {(data?.rows ?? []).map((h) => (
                <tr key={h.id}>
                  <td style={{ whiteSpace: 'nowrap', color: 'var(--color-text-dim)', fontSize: 12 }}>
                    {h.created_at ? new Date(h.created_at).toLocaleString('ko-KR') : '-'}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{h.roulette_type === 'amount' ? '🎰 금액' : '💃 댄스'}</td>
                  <td>{h.donator_nickname || '-'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {h.donation_amount ? `${h.donation_amount.toLocaleString()}원` : '-'}
                  </td>
                  <td style={{ fontWeight: 600 }}>{h.result_content}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {h.is_bonus && <span className="pill on">보너스</span>}{' '}
                    {h.is_guaranteed && <span className="pill on">천장 확정</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: 6, marginTop: 16, flexWrap: 'wrap' }}>
            <button className="btn-small" onClick={() => goPage(0)} disabled={page === 0}>
              «
            </button>
            <button className="btn-small" onClick={() => goPage(page - 1)} disabled={page === 0}>
              ‹
            </button>
            {Array.from({ length: totalPages })
              .map((_, i) => i)
              .filter((i) => Math.abs(i - page) <= 2)
              .map((i) => (
                <button
                  key={i}
                  className={i === page ? 'btn-primary' : 'btn-small'}
                  style={{ minWidth: 34 }}
                  onClick={() => goPage(i)}
                >
                  {i + 1}
                </button>
              ))}
            <button className="btn-small" onClick={() => goPage(page + 1)} disabled={page >= totalPages - 1}>
              ›
            </button>
            <button className="btn-small" onClick={() => goPage(totalPages - 1)} disabled={page >= totalPages - 1}>
              »
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
