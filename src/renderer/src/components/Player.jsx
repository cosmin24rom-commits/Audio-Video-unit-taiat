import React, { useRef, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react'

function formatTime(s) {
  if (!s || isNaN(s)) return '00:00.000'
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = (s % 60).toFixed(3)
  const secStr = parseFloat(sec) < 10 ? '0' + sec : sec
  if (h > 0) return `${h}:${String(m).padStart(2,'0')}:${secStr}`
  return `${String(m).padStart(2,'0')}:${secStr}`
}

const Player = forwardRef(function Player({ fileInfo, onTimeUpdate, onDurationLoaded, height = 200 }, ref) {
  const videoRef = useRef(null)
  const seekRef = useRef(null)
  const animRef = useRef(null)
  const currentTimeRef = useRef(0)
  const durationRef = useRef(0)
  const [state, setState] = React.useState({ playing: false, time: 0, duration: 0, volume: 1, muted: false })

  useImperativeHandle(ref, () => ({
    seekTo: (t) => {
      if (videoRef.current) {
        videoRef.current.currentTime = t
        setState(s => ({ ...s, time: t }))
      }
    },
    pause: () => videoRef.current?.pause(),
    play: () => videoRef.current?.play(),
    getCurrentTime: () => currentTimeRef.current,
    getDuration: () => durationRef.current
  }))

  useEffect(() => {
    if (!fileInfo || !videoRef.current) return
    const filePath = fileInfo.path.replace(/\\/g, '/')
    videoRef.current.src = 'file:///' + filePath
    videoRef.current.load()
    setState({ playing: false, time: 0, duration: 0, volume: 1, muted: false })
  }, [fileInfo?.path])

  const updateTime = useCallback(() => {
    const el = videoRef.current
    if (!el) return
    currentTimeRef.current = el.currentTime
    setState(s => ({ ...s, time: el.currentTime }))
    onTimeUpdate?.(el.currentTime)
    if (!el.paused) animRef.current = requestAnimationFrame(updateTime)
  }, [onTimeUpdate])

  const onPlay = () => {
    setState(s => ({ ...s, playing: true }))
    animRef.current = requestAnimationFrame(updateTime)
  }
  const onPause = () => {
    setState(s => ({ ...s, playing: false }))
    cancelAnimationFrame(animRef.current)
  }
  const onLoadedMetadata = () => {
    const dur = videoRef.current?.duration || 0
    durationRef.current = dur
    setState(s => ({ ...s, duration: dur }))
    onDurationLoaded?.(dur)
  }

  const togglePlay = () => {
    const el = videoRef.current
    if (!el) return
    el.paused ? el.play() : el.pause()
  }

  const handleSeekClick = (e) => {
    const el = videoRef.current
    const bar = seekRef.current
    if (!el || !bar) return
    const rect = bar.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    el.currentTime = ratio * el.duration
  }

  const handleVolume = (e) => {
    const v = parseFloat(e.target.value)
    if (videoRef.current) videoRef.current.volume = v
    setState(s => ({ ...s, volume: v }))
  }

  const toggleMute = () => {
    if (!videoRef.current) return
    const muted = !videoRef.current.muted
    videoRef.current.muted = muted
    setState(s => ({ ...s, muted }))
  }

  const isAudio = fileInfo?.isAudio
  const seekPercent = state.duration > 0 ? (state.time / state.duration) * 100 : 0

  if (!fileInfo) return (
    <div style={{ height, background: 'var(--surface)', borderRadius: 'var(--radius)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text3)', fontSize: 14 }}>
      Niciun fișier încărcat
    </div>
  )

  return (
    <div>
      <div className="player-container" style={{ height: isAudio ? 80 : height }}>
        {isAudio ? (
          <div className="player-audio-art">🎵</div>
        ) : null}
        <video
          ref={videoRef}
          className="player-video"
          style={{ display: isAudio ? 'none' : 'block' }}
          onPlay={onPlay}
          onPause={onPause}
          onLoadedMetadata={onLoadedMetadata}
          onClick={togglePlay}
          preload="metadata"
        />
      </div>

      <div className="player-controls" style={{ marginTop: 8 }}>
        <button className="btn-icon" onClick={togglePlay} title={state.playing ? 'Pauză' : 'Redă'}>
          {state.playing ? '⏸' : '▶'}
        </button>

        <span className="player-time">{formatTime(state.time)}</span>

        <div
          ref={seekRef}
          className="player-seek"
          onClick={handleSeekClick}
          title="Click pentru a sări la poziție"
        >
          <div className="player-seek-fill" style={{ width: seekPercent + '%' }} />
        </div>

        <span className="player-time" style={{ textAlign: 'right' }}>{formatTime(state.duration)}</span>

        <div className="player-volume-wrap">
          <button className="btn-icon" onClick={toggleMute} title={state.muted ? 'Activează sunet' : 'Mute'}>
            {state.muted ? '🔇' : '🔊'}
          </button>
          <input
            type="range"
            className="player-volume"
            min="0" max="1" step="0.05"
            value={state.volume}
            onChange={handleVolume}
            title="Volum"
          />
        </div>
      </div>
    </div>
  )
})

export default Player
export { formatTime }
