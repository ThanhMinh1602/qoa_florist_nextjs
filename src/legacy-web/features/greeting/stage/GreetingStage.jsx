import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { getMusicUrl } from '../../../constants/galaxyMusic'
import { SCENES } from './sceneRegistry'
import { SfxProvider, playSfx, unlockSfx } from './sfx'
import './GreetingStage.css'

// Không import three / three-utils ở đây: stage nằm trong bundle trang admin (preview).

const DEFAULT_ACCENT = '#f43f5e'
const REVEAL_FALLBACK_MS = 14000
const MESSAGE_CYCLE_MS = 3400

let webglSupport
function supportsWebGL() {
  if (webglSupport !== undefined) return webglSupport
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    webglSupport = Boolean(gl)
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    webglSupport = false
  }
  return webglSupport
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
  )
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!mq) return undefined
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

function useDebounced(value, ms, enabled) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    if (!enabled) return undefined
    const id = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(id)
  }, [value, ms, enabled])
  return enabled ? debounced : value
}

/** Bật/tắt âm thanh hiệu ứng, nhớ theo từng thiệp (pathname chứa uuid thiệp), mặc định bật. */
function useSfxPref() {
  const key = `qoa:greeting:sfx:${typeof window === 'undefined' ? '' : window.location.pathname}`
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(key) !== '0'
    } catch {
      return true
    }
  })
  function toggle() {
    const next = !on
    try {
      localStorage.setItem(key, next ? '1' : '0')
    } catch {
      /* private mode */
    }
    if (next) unlockSfx() // cú bấm là user gesture
    setOn(next)
  }
  return [on, toggle]
}

function useTypewriter(text, active, instant) {
  const chars = useMemo(() => Array.from(String(text || '')), [text])
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!active) {
      setCount(0)
      return undefined
    }
    if (instant) {
      setCount(chars.length)
      return undefined
    }
    setCount(0)
    const id = setInterval(() => {
      setCount((c) => {
        if (c >= chars.length) {
          clearInterval(id)
          return c
        }
        return c + 1
      })
    }, 32)
    return () => clearInterval(id)
  }, [chars, active, instant])
  return { shown: chars.slice(0, count).join(''), done: count >= chars.length }
}

/** Lỗi tải/chạy scene (chunk thiếu, WebGL lỗi giữa chừng) → nền 2D, thiệp vẫn đọc được. */
class SceneBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.warn('[GreetingStage] scene lỗi, chuyển nền 2D:', error)
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function Fallback2D({ data, started, onReveal }) {
  useEffect(() => {
    if (!started) return undefined
    const id = setTimeout(onReveal, 1200)
    return () => clearTimeout(id)
  }, [started, onReveal])

  return (
    <div className="gstage-fallback" aria-hidden>
      <span className="gstage-fallback__glow" />
      <span className="gstage-fallback__glow gstage-fallback__glow--b" />
      <p className={`gstage-fallback__name ${started ? 'is-in' : ''}`}>{data.recipientName || 'Gửi bạn'}</p>
    </div>
  )
}

function Envelope({ name, opening, reducedMotion, onOpen }) {
  const initial = Array.from(String(name || 'Q').trim())[0]?.toUpperCase() || 'Q'
  const t = reducedMotion ? { duration: 0.01 } : undefined

  return (
    <motion.div
      className="gstage-intro"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: reducedMotion ? 0.3 : 0.6, delay: reducedMotion ? 0 : 0.35 } }}
    >
      <button type="button" className="gstage-intro__tap" onClick={onOpen} disabled={opening} aria-label={`Mở thiệp gửi ${name || 'bạn'}`}>
        <motion.div
          className="gstage-envelope"
          initial={reducedMotion ? false : { y: 24, rotate: -2, opacity: 0 }}
          animate={opening && !reducedMotion ? { y: 40, scale: 0.94, opacity: 0 } : { y: 0, rotate: 0, opacity: 1 }}
          transition={
            opening
              ? { duration: 0.6, delay: 0.55, ease: [0.4, 0, 0.2, 1] }
              : { duration: 0.9, ease: [0.22, 1, 0.36, 1] }
          }
        >
          <motion.div
            className="gstage-envelope__letter"
            animate={opening && !reducedMotion ? { y: '-58%' } : { y: '0%' }}
            transition={{ duration: 0.55, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <span>{name || 'Gửi bạn'}</span>
          </motion.div>
          <div className="gstage-envelope__pocket" />
          <motion.div
            className={`gstage-envelope__flap ${opening ? 'is-open' : ''}`}
            animate={opening && !reducedMotion ? { rotateX: 180 } : { rotateX: 0 }}
            transition={t ?? { duration: 0.45, delay: 0.12, ease: [0.4, 0, 0.2, 1] }}
          />
          <motion.span
            className="gstage-envelope__seal"
            animate={opening ? { scale: [1, 1.18, 0], opacity: [1, 1, 0] } : { scale: [1, 1.05, 1] }}
            transition={
              opening
                ? { duration: 0.35, times: [0, 0.4, 1] }
                : { duration: 2.4, repeat: reducedMotion ? 0 : Infinity, ease: 'easeInOut' }
            }
          >
            {initial}
          </motion.span>
        </motion.div>
        <motion.span
          className="gstage-intro__to"
          animate={{ opacity: opening ? 0 : 1 }}
          transition={{ duration: 0.3 }}
        >
          Gửi {name || 'bạn'}
        </motion.span>
        <motion.span
          className="gstage-intro__hint"
          animate={opening ? { opacity: 0 } : { opacity: [0.55, 1, 0.55] }}
          transition={opening ? { duration: 0.2 } : { duration: 2.2, repeat: reducedMotion ? 0 : Infinity }}
        >
          Chạm để mở thiệp
        </motion.span>
      </button>
    </motion.div>
  )
}

/** Quả cầu ánh sáng đập nhịp — chạm thì loá ra phủ màn hình. */
function GlowOrb({ opening, reducedMotion }) {
  return (
    <motion.div
      className="gstage-orb"
      initial={reducedMotion ? false : { scale: 0.6, opacity: 0 }}
      animate={
        opening
          ? reducedMotion
            ? { opacity: 0 }
            : { scale: 7, opacity: 0 }
          : { scale: 1, opacity: 1 }
      }
      transition={opening ? { duration: 0.8, ease: [0.4, 0, 0.2, 1] } : { duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
    >
      <span className="gstage-orb__ring" />
      <span className="gstage-orb__ring gstage-orb__ring--b" />
      <span className="gstage-orb__core" />
    </motion.div>
  )
}

/** Rèm nhung hai bên kéo ra. Phủ cả màn — đặt ngoài nút để chữ nằm trên rèm. */
function Curtain({ opening, reducedMotion }) {
  const t = { duration: reducedMotion ? 0.3 : 0.95, ease: [0.65, 0, 0.35, 1] }
  const open = (dir) => (reducedMotion ? { opacity: 0 } : { x: `${dir * 100}%`, scaleX: 0.55 })
  return (
    <div className="gstage-curtain" aria-hidden>
      <motion.span className="gstage-curtain__panel gstage-curtain__panel--l" animate={opening ? open(-1) : { x: 0, scaleX: 1 }} transition={t} />
      <motion.span className="gstage-curtain__panel gstage-curtain__panel--r" animate={opening ? open(1) : { x: 0, scaleX: 1 }} transition={t} />
      <motion.span className="gstage-curtain__valance" animate={opening && !reducedMotion ? { y: '-100%' } : { y: 0 }} transition={{ ...t, delay: 0.15 }} />
    </div>
  )
}

/** Ảnh polaroid hiện dần (tối → rõ) với tên người nhận trong ảnh. */
function Polaroid({ name, opening, reducedMotion }) {
  return (
    <motion.div
      className="gstage-polaroid"
      initial={reducedMotion ? false : { y: -30, rotate: 6, opacity: 0 }}
      animate={
        opening
          ? reducedMotion
            ? { opacity: 0 }
            : { y: -60, rotate: -12, scale: 1.08, opacity: 0 }
          : { y: 0, rotate: -3, opacity: 1 }
      }
      transition={opening ? { duration: 0.7, ease: [0.4, 0, 0.2, 1] } : { duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
    >
      <motion.div
        className="gstage-polaroid__photo"
        initial={reducedMotion ? false : { filter: 'brightness(0.18) saturate(0) blur(6px)' }}
        animate={{ filter: 'brightness(1) saturate(1) blur(0px)' }}
        transition={{ duration: reducedMotion ? 0.01 : 3.2, delay: 0.5, ease: 'easeOut' }}
      >
        <span>{name || 'Gửi bạn'}</span>
      </motion.div>
    </motion.div>
  )
}

// Âm thanh lúc chạm mở theo kiểu intro (stage tự phát; scene không phát).
const INTRO_SFX = {
  envelope: [['paper_flap', 0.7, 0.1], ['magic', 0.55, 0.4]],
  glow: [['bloom', 0.6, 0], ['sparkle', 0.5, 0.25]],
  curtain: [['ribbon', 0.6, 0], ['magic', 0.5, 0.45]],
  polaroid: [['whoosh', 0.4, 0], ['magic', 0.5, 0.3]],
  none: [['magic', 0.45, 0]],
}

/**
 * Màn mở thiệp theo hiệu ứng: envelope | glow | curtain | polaroid | none (cảnh chạy nhẹ phía sau, chạm đâu cũng mở).
 */
function Intro({ variant, name, opening, reducedMotion, onOpen }) {
  if (variant === 'envelope') return <Envelope name={name} opening={opening} reducedMotion={reducedMotion} onOpen={onOpen} />
  const exitDelay = reducedMotion || variant === 'none' ? 0 : 0.3
  return (
    <motion.div
      className={`gstage-intro gstage-intro--${variant}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: reducedMotion ? 0.3 : 0.5, delay: exitDelay } }}
    >
      {variant === 'curtain' ? <Curtain opening={opening} reducedMotion={reducedMotion} /> : null}
      <button type="button" className="gstage-intro__tap" onClick={onOpen} disabled={opening} aria-label={`Mở thiệp gửi ${name || 'bạn'}`}>
        {variant === 'glow' ? <GlowOrb opening={opening} reducedMotion={reducedMotion} /> : null}
        {variant === 'polaroid' ? <Polaroid name={name} opening={opening} reducedMotion={reducedMotion} /> : null}
        <motion.span className="gstage-intro__to" animate={{ opacity: opening ? 0 : 1 }} transition={{ duration: 0.3 }}>
          Gửi {name || 'bạn'}
        </motion.span>
        <motion.span
          className="gstage-intro__hint"
          animate={opening ? { opacity: 0 } : { opacity: [0.55, 1, 0.55] }}
          transition={opening ? { duration: 0.2 } : { duration: 2.2, repeat: reducedMotion ? 0 : Infinity }}
        >
          {variant === 'none' ? 'Chạm vào màn hình để bắt đầu' : 'Chạm để mở thiệp'}
        </motion.span>
      </button>
    </motion.div>
  )
}

function MessageCard({ data, preview, reducedMotion, cardStyle, onReplay }) {
  const [collapsed, setCollapsed] = useState(false)
  const [cycle, setCycle] = useState(0)
  const [shareNote, setShareNote] = useState('')
  const { shown, done } = useTypewriter(data.message, true, reducedMotion)
  const lines = data.messages
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  useEffect(() => {
    if (!done || lines.length < 2) return undefined
    const id = setInterval(() => setCycle((i) => (i + 1) % lines.length), MESSAGE_CYCLE_MS)
    return () => clearInterval(id)
  }, [done, lines.length])

  async function handleShare() {
    const url = window.location.href
    try {
      if (canShare) {
        await navigator.share({ title: `Thiệp gửi ${data.recipientName || 'bạn'}`, url })
        return
      }
      await navigator.clipboard.writeText(url)
      setShareNote('Đã sao chép liên kết thiệp')
    } catch {
      setShareNote('')
    }
  }

  return (
    <motion.section
      className={`gstage-card gstage-card--${cardStyle} ${collapsed ? 'is-collapsed' : ''} ${preview ? 'gstage-card--preview' : ''}`}
      initial={{ opacity: 0, y: reducedMotion ? 0 : 36 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reducedMotion ? 0.3 : 0.7, ease: [0.22, 1, 0.36, 1] }}
      aria-live="polite"
    >
      {data.occasion?.headline ? <h2 className="gstage-card__headline">{data.occasion.headline}</h2> : null}
      <button
        type="button"
        className="gstage-card__handle"
        onClick={() => setCollapsed((c) => !c)}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Mở lời chúc' : 'Thu gọn lời chúc'}
      >
        <span className="gstage-card__to">Gửi {data.recipientName || 'bạn'},</span>
        <MaterialIcon name={collapsed ? 'expand_less' : 'expand_more'} className="text-xl" />
      </button>

      {!collapsed ? (
        <div className="gstage-card__body">
          {data.message ? (
            <p className="gstage-card__message">
              {shown}
              {!done ? <span className="gstage-card__caret" aria-hidden /> : null}
            </p>
          ) : null}

          {done && lines.length > 0 ? (
            <div className="gstage-card__lines">
              <AnimatePresence mode="wait">
                <motion.p
                  key={cycle}
                  className="gstage-card__line"
                  initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: reducedMotion ? 0 : -8 }}
                  transition={{ duration: 0.45 }}
                >
                  {lines[cycle % lines.length]}
                </motion.p>
              </AnimatePresence>
              {lines.length > 1 ? (
                <div className="gstage-card__dots" aria-hidden>
                  {lines.map((_, i) => (
                    <span key={i} className={i === cycle % lines.length ? 'is-on' : ''} />
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {data.senderName && done ? <p className="gstage-card__sign">— {data.senderName}</p> : null}

          {!preview ? (
            <div className="gstage-card__actions">
              <button type="button" onClick={onReplay} className="gstage-chip">
                <MaterialIcon name="replay" className="text-base" />
                Xem lại
              </button>
              <button type="button" onClick={handleShare} className="gstage-chip">
                <MaterialIcon name={canShare ? 'ios_share' : 'link'} className="text-base" />
                {canShare ? 'Chia sẻ' : 'Sao chép link'}
              </button>
            </div>
          ) : null}
          {!preview ? (
            <p className="gstage-card__note">{shareNote || 'Chụp màn hình để giữ lại khoảnh khắc này.'}</p>
          ) : null}
        </div>
      ) : null}
    </motion.section>
  )
}

/**
 * Khung chung cho mọi thiệp 3D: màn mở thiệp (intro) → scene → thẻ lời chúc (cardStyle).
 * intro / cardStyle lấy theo hiệu ứng (constants/effects.js) để các thiệp không giống nhau.
 * Hợp đồng với scene: xem ./README.md.
 */
function GreetingStage({ sceneId, data: rawData, preview = false, intro = 'envelope', cardStyle = 'glass' }) {
  const reducedMotion = useReducedMotion()
  const [phase, setPhase] = useState(preview ? 'playing' : 'intro') // intro | opening | playing
  const [revealed, setRevealed] = useState(false)
  const [runKey, setRunKey] = useState(0)
  const [muted, setMuted] = useState(false)
  const [sfxOn, toggleSfx] = useSfxPref()
  const [webgl] = useState(supportsWebGL)
  const audioRef = useRef(null)
  const timerRef = useRef(null)

  const accent = rawData.accent || DEFAULT_ACCENT
  // So theo nội dung (JSON) — parent tạo object mới mỗi render; preview thì debounce lúc gõ.
  const dataKey = useDebounced(JSON.stringify(rawData), 450, preview)
  const data = useMemo(() => JSON.parse(dataKey), [dataKey])
  const Scene = SCENES[sceneId]
  const started = phase === 'playing'
  const musicUrl = preview ? '' : getMusicUrl(rawData.music)
  const sfxLive = sfxOn && !preview

  useEffect(() => {
    if (!musicUrl) return undefined
    const audio = new Audio(musicUrl)
    audio.loop = true
    audio.volume = 0.7
    audio.preload = 'auto'
    audioRef.current = audio
    return () => {
      audio.pause()
      audio.src = ''
      audioRef.current = null
    }
  }, [musicUrl])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.muted = muted
    if (!muted && phase !== 'intro' && audio.paused) audio.play().catch(() => {})
  }, [muted, phase])

  // Tab ẩn → tạm dừng nhạc (canvas tự dừng trong StageCanvas).
  useEffect(() => {
    function onVisibility() {
      const audio = audioRef.current
      if (!audio || phase === 'intro') return
      if (document.hidden) audio.pause()
      else if (!muted) audio.play().catch(() => {})
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [muted, phase])

  const handleReveal = useCallback(() => setRevealed(true), [])

  useEffect(() => () => clearTimeout(timerRef.current), [])

  function handleOpen() {
    if (phase !== 'intro') return
    // Cú chạm là user gesture → được phép phát nhạc.
    const audio = audioRef.current
    if (audio && !muted) audio.play().catch(() => {})
    unlockSfx()
    if (sfxLive) {
      for (const [name, volume, delay] of INTRO_SFX[intro] ?? INTRO_SFX.envelope) playSfx(name, { volume, delay })
    }
    setPhase('opening')
    timerRef.current = setTimeout(() => setPhase('playing'), reducedMotion ? 250 : 850)
  }

  function handleReplay() {
    setRevealed(false)
    setRunKey((k) => k + 1)
    setPhase('playing')
    const audio = audioRef.current
    if (audio) {
      audio.currentTime = 0
      if (!muted) audio.play().catch(() => {})
    }
  }

  const sceneData = useMemo(
    () => ({
      recipientName: String(data.recipientName || '').trim(),
      senderName: String(data.senderName || '').trim(),
      message: String(data.message || '').trim(),
      messages: (Array.isArray(data.messages) ? data.messages : []).map((m) => String(m).trim()).filter(Boolean).slice(0, 10),
      keywords: (Array.isArray(data.keywords) ? data.keywords : []).map((m) => String(m).trim()).filter(Boolean).slice(0, 6),
      music: data.music || '',
      accent,
      occasion: data.occasion
        ? { id: data.occasion.id, name: data.occasion.name, headline: String(data.occasion.headline || '').trim() }
        : null,
    }),
    [data, accent],
  )
  // Preview: đổi tên/keyword → dựng lại scene từ đầu cho thấy hiệu ứng với dữ liệu mới.
  const sceneKey = preview ? `${runKey}|${sceneData.recipientName}|${sceneData.keywords.join('|')}` : String(runKey)

  useEffect(() => {
    if (preview) setRevealed(false)
  }, [preview, sceneKey])

  // Scene quên gọi onReveal / chạy chậm → vẫn hiện lời chúc.
  useEffect(() => {
    if (!started || revealed) return undefined
    const id = setTimeout(handleReveal, reducedMotion ? 2500 : REVEAL_FALLBACK_MS)
    return () => clearTimeout(id)
  }, [started, revealed, sceneKey, reducedMotion, handleReveal])

  // SFX 'reveal' đúng lúc scene gọi onReveal (không phát lại khi bật âm sau đó).
  useEffect(() => {
    if (revealed && started && sfxLive) playSfx('reveal', { volume: 0.7 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealed])

  const fallback = <Fallback2D data={sceneData} started={started} onReveal={handleReveal} />

  return (
    <div
      className={`gstage ${preview ? 'gstage--preview' : ''} ${reducedMotion ? 'gstage--reduced' : ''}`}
      style={{ '--accent': accent }}
    >
      <div className="gstage__scene">
        <SfxProvider enabled={sfxLive} duck={Boolean(musicUrl) && !muted}>
        {webgl && Scene ? (
          <SceneBoundary key={sceneKey} fallback={fallback}>
            <Suspense fallback={<div className="gstage__loading" />}>
              <Scene
                data={sceneData}
                started={started}
                preview={preview}
                reducedMotion={reducedMotion}
                onReveal={handleReveal}
              />
            </Suspense>
          </SceneBoundary>
        ) : (
          <Fallback2D key={sceneKey} data={sceneData} started={started} onReveal={handleReveal} />
        )}
        </SfxProvider>
      </div>

      <AnimatePresence>
        {phase !== 'playing' && !preview ? (
          <Intro
            key="intro"
            variant={intro}
            name={sceneData.recipientName}
            opening={phase === 'opening'}
            reducedMotion={reducedMotion}
            onOpen={handleOpen}
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {revealed && started ? (
          <MessageCard
            key={`card-${sceneKey}`}
            data={sceneData}
            preview={preview}
            reducedMotion={reducedMotion}
            cardStyle={cardStyle}
            onReplay={handleReplay}
          />
        ) : null}
      </AnimatePresence>

      {!preview && phase !== 'intro' ? (
        <div className="gstage-toggles">
          <button
            type="button"
            className="gstage-mute"
            onClick={toggleSfx}
            aria-pressed={sfxOn}
            aria-label={sfxOn ? 'Tắt âm thanh hiệu ứng' : 'Bật âm thanh hiệu ứng'}
            title="Âm thanh hiệu ứng"
          >
            <MaterialIcon name={sfxOn ? 'volume_up' : 'volume_off'} className="text-base" />
          </button>
          {musicUrl ? (
            <button
              type="button"
              className="gstage-mute"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Bật nhạc' : 'Tắt nhạc'}
              title="Nhạc nền"
            >
              <MaterialIcon name={muted ? 'music_off' : 'music_note'} className="text-base" />
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export default GreetingStage
