import React, { useRef, useEffect, useCallback, useState } from 'react'
import { formatTime } from './Player'

export default function Timeline({
  duration,
  currentTime,
  startTime,
  endTime,
  markers,
  thumbnails,
  fileInfo,
  zoom,
  onSeek,
  onStartChange,
  onEndChange,
  onAddMarker,
  onRemoveMarker,
  showContextMenu
}) {
  const canvasRef = useRef(null)
  const containerRef = useRef(null)
  const waveDataRef = useRef(null)
  const draggingRef = useRef(null) // 'start' | 'end' | 'playhead' | null
  const [waveLoaded, setWaveLoaded] = useState(false)

  const getPercent = useCallback((t) => duration > 0 ? (t / duration) * 100 : 0, [duration])
  const getTimeFromX = useCallback((x, width) => duration > 0 ? Math.max(0, Math.min(duration, (x / width) * duration)) : 0, [duration])

  // Generăm waveform cu WaveSurfer sau canvas simplu
  useEffect(() => {
    if (!fileInfo?.path) return
    setWaveLoaded(false)
    waveDataRef.current = null

    // Generăm waveform vizual cu AudioContext
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)()
    const url = 'file:///' + fileInfo.path.replace(/\\/g, '/')

    fetch(url)
      .then(r => r.arrayBuffer())
      .then(buf => audioCtx.decodeAudioData(buf))
      .then(decoded => {
        const data = decoded.getChannelData(0)
        const samples = 300
        const blockSize = Math.floor(data.length / samples)
        const peaks = []
        for (let i = 0; i < samples; i++) {
          let max = 0
          for (let j = 0; j < blockSize; j++) {
            const val = Math.abs(data[i * blockSize + j] || 0)
            if (val > max) max = val
          }
          peaks.push(max)
        }
        waveDataRef.current = peaks
        setWaveLoaded(true)
        audioCtx.close()
      })
      .catch(() => {
        waveDataRef.current = Array.from({ length: 300 }, () => Math.random() * 0.5 + 0.1)
        setWaveLoaded(true)
        audioCtx.close().catch(() => {})
      })
  }, [fileInfo?.path])

  // Desenăm canvas
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !waveDataRef.current) return
    const ctx = canvas.getContext('2d')
    const W = canvas.width
    const H = canvas.height
    const peaks = waveDataRef.current

    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = '#161b22'
    ctx.fillRect(0, 0, W, H)

    // Selecție
    const selStart = getPercent(startTime) / 100 * W
    const selEnd = getPercent(endTime) / 100 * W
    ctx.fillStyle = 'rgba(88,166,255,0.12)'
    ctx.fillRect(selStart, 0, selEnd - selStart, H)

    // Waveform
    const barW = W / peaks.length
    for (let i = 0; i < peaks.length; i++) {
      const x = i * barW
      const h = peaks[i] * H * 0.85
      const t = (i / peaks.length) * duration
      const inSel = t >= startTime && t <= endTime
      ctx.fillStyle = inSel ? '#58a6ff' : '#30363d'
      ctx.fillRect(x + 1, (H - h) / 2, Math.max(1, barW - 1), h)
    }

    // Markeri
    if (markers) {
      markers.forEach(m => {
        const x = getPercent(m.time) / 100 * W
        ctx.strokeStyle = '#d29922'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, H)
        ctx.stroke()
      })
    }

    // Linia start/end
    const drawMarkerLine = (t, color) => {
      const x = getPercent(t) / 100 * W
      ctx.strokeStyle = color
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, H)
      ctx.stroke()
    }
    drawMarkerLine(startTime, '#3fb950')
    drawMarkerLine(endTime, '#f85149')

    // Playhead
    const px = getPercent(currentTime) / 100 * W
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(px, 0)
    ctx.lineTo(px, H)
    ctx.stroke()
  }, [waveLoaded, startTime, endTime, currentTime, markers, duration, getPercent])

  const handleMouseDown = useCallback((e) => {
    const rect = containerRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const W = rect.width
    const t = getTimeFromX(x, W)
    const startX = getPercent(startTime) / 100 * W
    const endX = getPercent(endTime) / 100 * W

    if (Math.abs(x - startX) < 10) draggingRef.current = 'start'
    else if (Math.abs(x - endX) < 10) draggingRef.current = 'end'
    else {
      onSeek?.(t)
      draggingRef.current = 'playhead'
    }

    e.preventDefault()
  }, [startTime, endTime, duration, getPercent, getTimeFromX, onSeek])

  const handleMouseMove = useCallback((e) => {
    if (!draggingRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const t = getTimeFromX(x, rect.width)

    if (draggingRef.current === 'start') onStartChange?.(Math.min(t, endTime - 0.1))
    else if (draggingRef.current === 'end') onEndChange?.(Math.max(t, startTime + 0.1))
    else onSeek?.(t)
  }, [startTime, endTime, getTimeFromX, onStartChange, onEndChange, onSeek])

  const handleMouseUp = () => { draggingRef.current = null }

  const handleContextMenu = useCallback((e) => {
    const rect = containerRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const t = getTimeFromX(x, rect.width)

    showContextMenu?.(e, [
      { type: 'group', label: 'Timeline' },
      { icon: '▶', label: 'Redă de aici', action: () => onSeek?.(t) },
      { type: 'sep' },
      { icon: '◀', label: 'Setează punct START', action: () => onStartChange?.(t) },
      { icon: '▶', label: 'Setează punct FINAL', action: () => onEndChange?.(t) },
      { type: 'sep' },
      { icon: '📍', label: 'Adaugă marker', action: () => onAddMarker?.(t) },
      { icon: '🗑', label: 'Șterge markeri', action: () => onRemoveMarker?.(), disabled: !markers?.length, danger: true }
    ])
  }, [getTimeFromX, onSeek, onStartChange, onEndChange, onAddMarker, onRemoveMarker, markers, showContextMenu])

  useEffect(() => {
    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [handleMouseMove])

  const W = 800

  return (
    <div className="timeline-wrap">
      {/* Riglă timp */}
      <div className="timeline-ruler" style={{ position: 'relative', height: 22, background: 'var(--panel)', borderBottom: '1px solid var(--border)' }}>
        {duration > 0 && Array.from({ length: 11 }, (_, i) => {
          const t = (i / 10) * duration
          return (
            <span key={i} style={{
              position: 'absolute',
              left: (i * 10) + '%',
              fontSize: 10,
              color: 'var(--text3)',
              paddingLeft: 3,
              paddingTop: 3,
              transform: i > 0 ? 'translateX(-50%)' : undefined
            }}>
              {formatTime(t)}
            </span>
          )
        })}
      </div>

      {/* Thumbnailuri video */}
      {thumbnails?.length > 0 && (
        <div className="timeline-thumbnails">
          {thumbnails.map((thumb, i) => (
            <img
              key={i}
              src={thumb.dataUrl}
              className="timeline-thumb-img"
              style={{ left: getPercent(thumb.time) + '%' }}
              alt=""
            />
          ))}
        </div>
      )}

      {/* Waveform canvas */}
      <div
        ref={containerRef}
        className="timeline-waveform"
        onMouseDown={handleMouseDown}
        onContextMenu={handleContextMenu}
        style={{ cursor: 'crosshair' }}
      >
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '100%', display: 'block' }}
          width={800}
          height={80}
        />
        {!waveLoaded && fileInfo && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text3)', fontSize: 13 }}>
            Se încarcă forma de undă...
          </div>
        )}
      </div>

      {/* Legenda start/end */}
      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', fontSize: 11, color: 'var(--text3)', borderTop: '1px solid var(--border)' }}>
        <span style={{ color: 'var(--green)' }}>■ Start: {formatTime(startTime)}</span>
        <span style={{ color: 'var(--text3)' }}>Durata selecție: {formatTime(endTime - startTime)}</span>
        <span style={{ color: 'var(--red)' }}>■ Final: {formatTime(endTime)}</span>
      </div>
    </div>
  )
}
