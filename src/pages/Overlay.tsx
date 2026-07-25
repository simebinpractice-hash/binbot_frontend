import { useEffect, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { apiUrl, wsUrl } from '../api/client'

// v1 overlay.js/roulette-slot.js 포팅 — OBS 브라우저 소스용 슬롯 오버레이.
// 애니메이션/타이머는 React 상태 대신 ref + 클로저로 명령형 제어 (프레임 단위 성능).

interface SpinItem {
  id: number
  content?: string
  danceName?: string
  probability?: number
}

interface SpinStart {
  type: 'roulette:spin-start'
  rouletteType: 'amount' | 'dance'
  title: string
  unitAmount: number
  items: SpinItem[]
  targetIndex: number
  donator: string
  amount: number
  songUrl?: string | null
  isBonus: boolean
  isGuaranteed: boolean
  groupId: number
  spinIndex: number
  totalSpins: number
  totalBonus: number
}

const itemLabel = (it: SpinItem | undefined) => it?.content ?? it?.danceName ?? ''

const ITEM_HEIGHT = 60

export default function Overlay() {
  const { token } = useParams()
  const containerRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLDivElement>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const resultDisplayRef = useRef<HTMLDivElement>(null)
  const resultTextRef = useRef<HTMLDivElement>(null)
  const chipsRef = useRef<HTMLDivElement>(null)
  const queueRef = useRef<HTMLDivElement>(null)
  const queueCountRef = useRef<HTMLSpanElement>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  const gifRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    if (!token) return
    document.body.classList.add('overlay-mode')

    const container = containerRef.current!
    const header = headerRef.current!
    const strip = stripRef.current!
    const resultDisplay = resultDisplayRef.current!
    const resultText = resultTextRef.current!
    const chips = chipsRef.current!
    const queueIndicator = queueRef.current!
    const queueCount = queueCountRef.current!

    let ws: WebSocket | null = null
    let closedByUnmount = false
    let hasConnectedBefore = false
    let reconnectFails = 0

    let spinning = false
    let animFrame: number | null = null
    let currentGroupId: number | null = null
    let pendingTimers: number[] = []
    let replaying = false

    // ── 스핀 GIF (오버레이 설정에서 로드) ──
    let spinGifUrl: string | null = null
    fetch(apiUrl(`/api/v2/overlay-settings/${token}`))
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        spinGifUrl = d?.spin_gif_url ?? null
      })
      .catch(() => {})

    const gif = gifRef.current!
    function showSpinGif() {
      if (spinGifUrl) {
        gif.src = spinGifUrl
        gif.classList.add('active')
      }
    }
    function hideSpinGif() {
      gif.classList.remove('active')
    }

    const safeTimeout = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        pendingTimers = pendingTimers.filter((t) => t !== id)
        fn()
      }, ms)
      pendingTimers.push(id)
    }
    const clearTimers = () => {
      pendingTimers.forEach((id) => clearTimeout(id))
      pendingTimers = []
    }
    const send = (obj: object) => {
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj))
    }

    // ── 슬롯 애니메이션 ──

    function slotSpin(items: SpinItem[], targetIndex: number, fast: boolean, done: () => void) {
      if (spinning || items.length === 0) return
      spinning = true

      const cycles = fast ? 3 + Math.floor(Math.random() * 2) : 6 + Math.floor(Math.random() * 3)
      const total: SpinItem[] = []
      for (let c = 0; c < cycles; c++) total.push(...items)
      for (let i = 0; i <= targetIndex; i++) total.push(items[i])

      strip.innerHTML = total
        .map((it) => `<div class="slot-item">${escapeHtml(itemLabel(it))}</div>`)
        .join('')

      const startY = 0
      // 마지막에 추가된 target이 창(3칸) 가운데 줄에 오도록
      const endY = -((total.length - 1) * ITEM_HEIGHT) + ITEM_HEIGHT
      strip.style.transform = `translateY(${startY}px)`

      const duration = fast ? 1500 : 3500
      const startTime = performance.now()

      const animate = (now: number) => {
        if (!spinning) return
        const progress = Math.min((now - startTime) / duration, 1)
        const eased = 1 - Math.pow(1 - progress, 3)
        strip.style.transform = `translateY(${startY + (endY - startY) * eased}px)`
        if (progress < 1) {
          animFrame = requestAnimationFrame(animate)
        } else {
          spinning = false
          animFrame = null
          done()
        }
      }
      animFrame = requestAnimationFrame(animate)
    }

    function slotReset() {
      if (animFrame) {
        cancelAnimationFrame(animFrame)
        animFrame = null
      }
      spinning = false
      strip.innerHTML = ''
      strip.style.transform = 'translateY(0)'
    }

    // ── 오디오 (댄스룰렛 노래) — v1 AudioPlayer 포팅 ──

    let songEndCb: (() => void) | null = null
    let songSafetyTimer: number | null = null
    let playId = 0

    function fireSongEnd() {
      if (songSafetyTimer) {
        clearTimeout(songSafetyTimer)
        songSafetyTimer = null
      }
      const cb = songEndCb
      songEndCb = null
      cb?.()
    }

    function playSong(url: string, onEnd: () => void) {
      const audio = audioRef.current
      if (!audio) {
        onEnd()
        return
      }
      audio.pause()
      audio.currentTime = 0
      if (songSafetyTimer) clearTimeout(songSafetyTimer)
      const id = ++playId
      songEndCb = onEnd
      audio.src = url
      audio.onended = () => fireSongEnd()
      audio.onerror = () => fireSongEnd()
      audio.onloadedmetadata = () => {
        if (id !== playId) return
        if (songSafetyTimer) clearTimeout(songSafetyTimer)
        // 노래 길이 + 3초 안전 타임아웃 (ended 유실 대비)
        songSafetyTimer = window.setTimeout(fireSongEnd, (audio.duration + 3) * 1000)
      }
      songSafetyTimer = window.setTimeout(fireSongEnd, 300000) // 메타데이터 실패 대비 5분 상한
      audio.play().catch(() => {
        if (id === playId) fireSongEnd()
      })
    }

    function stopSong() {
      playId++
      songEndCb = null
      if (songSafetyTimer) {
        clearTimeout(songSafetyTimer)
        songSafetyTimer = null
      }
      audioRef.current?.pause()
    }

    // ── 스핀 연출 ──

    function startSpin(data: SpinStart) {
      const isGrouped = data.totalSpins > 1
      const isFirstInGroup = data.spinIndex === 0

      if (currentGroupId !== data.groupId) {
        currentGroupId = data.groupId
        chips.innerHTML = ''
        container.classList.remove('fade-out')
        container.classList.add('active')
      }
      resultDisplay.classList.remove('active')

      const label = data.rouletteType === 'dance' ? '댄스 룰렛' : `${data.unitAmount.toLocaleString()} 룰렛`
      let text: string
      if (isGrouped) {
        text = `${data.donator}님의 ${label} (${data.spinIndex + 1}/${data.totalSpins})`
        if (data.totalBonus > 0) text += ` (보너스 +${data.totalBonus})`
      } else if (data.isBonus) {
        text = `${data.donator}님의 보너스 ${label}`
      } else {
        text = `${data.donator}님의 ${label}`
      }
      header.textContent = text

      const isFastSpin = isGrouped && !isFirstInGroup
      showSpinGif()
      safeTimeout(() => {
        slotSpin(data.items, data.targetIndex, isFastSpin, () => onSpinDone(data))
      }, isFastSpin ? 100 : 500)
    }

    function onSpinDone(data: SpinStart) {
      hideSpinGif()
      const result = itemLabel(data.items[data.targetIndex])
      const isGrouped = data.totalSpins > 1
      const isLast = !isGrouped || data.spinIndex >= data.totalSpins - 1

      if (isGrouped && data.rouletteType === 'amount') addChip(result, data.isBonus, data.isGuaranteed)

      if (isLast) {
        resultText.textContent = result
        resultDisplay.classList.add('active')
      }

      if (data.rouletteType === 'dance' && data.songUrl) {
        // 댄스: 결과 표시 2초 후 노래 재생, 끝날 때까지 대기 (v1 시맨틱)
        const url = data.songUrl
        safeTimeout(() => {
          playSong(url, () => {
            if (isLast) {
              finishAndFadeOut()
            } else {
              resultDisplay.classList.remove('active')
              send({ type: 'roulette:spin-complete' })
            }
          })
        }, 2000)
      } else if (isLast) {
        safeTimeout(finishAndFadeOut, 3000)
      } else {
        safeTimeout(() => {
          resultDisplay.classList.remove('active')
          send({ type: 'roulette:spin-complete' })
        }, 300)
      }
    }

    function finishAndFadeOut() {
      container.classList.add('fade-out')
      safeTimeout(() => {
        container.classList.remove('active', 'fade-out')
        resultDisplay.classList.remove('active')
        chips.innerHTML = ''
        slotReset()
        currentGroupId = null
        send({ type: 'roulette:spin-complete' })
      }, 500)
    }

    function addChip(content: string, isBonus: boolean, isGuaranteed: boolean) {
      const chip = document.createElement('div')
      chip.className = 'result-chip' + (isGuaranteed ? ' guaranteed' : '')
      chip.textContent = isBonus ? `[B] ${content}` : content
      chips.appendChild(chip)
    }

    function hideAll() {
      clearTimers()
      stopSong()
      hideSpinGif()
      replaying = false
      container.classList.remove('active', 'fade-out')
      resultDisplay.classList.remove('active')
      chips.innerHTML = ''
      slotReset()
      currentGroupId = null
    }

    // ── 리모컨 (스킵 / 댄스 다시 재생) ──

    function fadeOutOnly(then?: () => void) {
      container.classList.add('fade-out')
      safeTimeout(() => {
        container.classList.remove('active', 'fade-out')
        resultDisplay.classList.remove('active')
        chips.innerHTML = ''
        slotReset()
        currentGroupId = null
        then?.()
      }, 500)
    }

    function onSkip() {
      clearTimers()
      stopSong()
      hideSpinGif()
      if (replaying) {
        // 다시 재생 중이면 큐와 무관 — UI만 정리
        replaying = false
        fadeOutOnly(() => send({ type: 'roulette:replay-finished' }))
      } else {
        slotReset()
        finishAndFadeOut() // spin-complete 전송 → 서버가 다음 스핀 진행
      }
    }

    function onReplayDance(danceName: string, songUrl: string | null | undefined) {
      clearTimers()
      stopSong()
      slotReset()
      hideSpinGif()
      replaying = true

      container.classList.remove('fade-out')
      container.classList.add('active')
      header.textContent = `다시 재생: ${danceName}`
      resultText.textContent = danceName
      resultDisplay.classList.add('active')
      chips.innerHTML = ''

      const done = () => {
        if (!replaying) return
        replaying = false
        fadeOutOnly(() => send({ type: 'roulette:replay-finished' }))
      }
      if (songUrl) playSong(songUrl, done)
      else safeTimeout(done, 5000)
    }

    function updateQueue(count: number) {
      queueCount.textContent = String(count)
      queueIndicator.classList.toggle('active', count > 0)
    }

    // ── WebSocket ──

    function connect() {
      ws = new WebSocket(wsUrl(`/ws/overlay/${token}`))
      ws.onopen = () => {
        reconnectFails = 0
        // 첫 연결은 ready(서버가 진행 중 스핀 재전송), 재연결은 resync(상태 유지)
        send({ type: hasConnectedBefore ? 'overlay:resync' : 'overlay:ready' })
        hasConnectedBefore = true
      }
      ws.onmessage = (ev) => {
        let msg: {
          type?: string
          queueLength?: number
          danceName?: string
          songUrl?: string | null
        } | null = null
        try {
          msg = JSON.parse(ev.data)
        } catch {
          return
        }
        if (!msg) return
        if (msg.type === 'roulette:spin-start') startSpin(msg as unknown as SpinStart)
        else if (msg.type === 'roulette:queue-update') updateQueue(msg.queueLength ?? 0)
        else if (msg.type === 'roulette:queue-clear') hideAll()
        else if (msg.type === 'roulette:skip') onSkip()
        else if (msg.type === 'roulette:replay-dance') onReplayDance(msg.danceName ?? '', msg.songUrl)
      }
      ws.onclose = () => {
        if (closedByUnmount) return
        reconnectFails++
        if (reconnectFails >= 30) {
          location.reload()
          return
        }
        setTimeout(connect, Math.min(1000 * reconnectFails, 5000))
      }
      ws.onerror = () => ws?.close()
    }
    connect()

    return () => {
      closedByUnmount = true
      clearTimers()
      stopSong()
      slotReset()
      ws?.close()
      document.body.classList.remove('overlay-mode')
    }
  }, [token])

  return (
    <div className="overlay-page">
      <div className="overlay-container" ref={containerRef}>
        <img className="spin-gif" ref={gifRef} alt="" />
        <div className="slot-header" ref={headerRef} />
        <div className="slot-window">
          <div className="slot-highlight" />
          <div className="slot-strip" ref={stripRef} />
        </div>
        <div className="result-display" ref={resultDisplayRef}>
          <div className="result-text" ref={resultTextRef} />
        </div>
        <div className="results-chips" ref={chipsRef} />
      </div>
      <div className="queue-indicator" ref={queueRef}>
        대기: <span ref={queueCountRef}>0</span>개
      </div>
      <audio ref={audioRef} preload="none" />
    </div>
  )
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
