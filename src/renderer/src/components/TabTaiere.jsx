import React, { useState, useRef, useContext, useCallback } from 'react'
import { AppContext } from '../App'
import Player, { formatTime } from './Player'
import Timeline from './Timeline'
import Toast from './Toast'

function parseTimeInput(val) {
  const parts = val.split(':')
  if (parts.length === 3) {
    return parseFloat(parts[0]) * 3600 + parseFloat(parts[1]) * 60 + parseFloat(parts[2])
  } else if (parts.length === 2) {
    return parseFloat(parts[0]) * 60 + parseFloat(parts[1])
  }
  return parseFloat(val) || 0
}

function timeToInput(s) {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = (s % 60).toFixed(3)
  const secStr = parseFloat(sec) < 10 ? '0' + sec : sec
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${secStr}`
}

export default function TabTaiere() {
  const { showProgress, hideProgress, showContextMenu, addRecentFile, defaultSaveDir } = useContext(AppContext)
  const [fileInfo, setFileInfo] = useState(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [startTime, setStartTime] = useState(0)
  const [endTime, setEndTime] = useState(0)
  const [markers, setMarkers] = useState([])
  const [thumbnails, setThumbnails] = useState([])
  const [segments, setSegments] = useState([])
  const [selectedSeg, setSelectedSeg] = useState(null)
  const [toast, setToast] = useState(null)
  const [lossless, setLossless] = useState(false)
  const [quality, setQuality] = useState('high')
  const [resolution, setResolution] = useState('original')
  const [fadeIn, setFadeIn] = useState(0)
  const [fadeOut, setFadeOut] = useState(0)
  const [loopPreview, setLoopPreview] = useState(false)
  const [bpmInfo, setBpmInfo] = useState(null)
  const [detectingBpm, setDetectingBpm] = useState(false)
  const playerRef = useRef(null)
  const loopRef = useRef(false)

  const showToast = (msg, type = 'success') => setToast({ msg, type })

  const importFile = useCallback(async (filePath) => {
    if (!filePath) return
    try {
      const info = await window.api.getMediaInfo(filePath)
      setFileInfo(info)
      setStartTime(0)
      setEndTime(info.duration)
      setCurrentTime(0)
      setMarkers([])
      setSegments([])
      setThumbnails([])
      setBpmInfo(null)
      addRecentFile(filePath, info.name)

      if (info.isVideo) {
        window.api.generateThumbnails(filePath, 12).then(setThumbnails).catch(() => {})
      }
    } catch (e) {
      showToast('Eroare la citirea fișierului: ' + e.message, 'error')
    }
  }, [addRecentFile])

  const handleDrop = useCallback(async (e) => {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file) importFile(file.path)
  }, [importFile])

  const handleBrowse = useCallback(async () => {
    const p = await window.api.openFile()
    if (p) importFile(p)
  }, [importFile])

  const addSegment = () => {
    const name = `Segment ${segments.length + 1}`
    setSegments(prev => [...prev, { id: Date.now(), name, start: startTime, end: endTime }])
    showToast('Segment adăugat')
  }

  const removeSegment = (id) => {
    setSegments(prev => prev.filter(s => s.id !== id))
    if (selectedSeg === id) setSelectedSeg(null)
  }

  const loadSegment = (seg) => {
    setStartTime(seg.start)
    setEndTime(seg.end)
    setSelectedSeg(seg.id)
    playerRef.current?.seekTo(seg.start)
  }

  const handleExport = useCallback(async (segs) => {
    if (!fileInfo) return
    const toExport = segs || (segments.length > 0 ? segments : [{ start: startTime, end: endTime, name: 'output' }])

    for (let i = 0; i < toExport.length; i++) {
      const seg = toExport[i]
      const info = await window.api.getFilePathInfo(fileInfo.path)
      const ext = lossless ? info.ext : (fileInfo.isVideo ? '.mp4' : '.mp3')
      const defaultName = (defaultSaveDir || info.dir) + '\\' + info.name + '_' + (seg.name || `part${i + 1}`) + ext

      const outPath = await window.api.saveFile({
        title: 'Salvează ' + (seg.name || `Segment ${i + 1}`),
        defaultPath: defaultName,
        ext: ext.replace('.', ''),
        filterName: 'Fișier media'
      })
      if (!outPath) continue

      showProgress(`Se exportă ${seg.name || 'segment'}... (${i + 1}/${toExport.length})`)
      try {
        await window.api.cutMedia({
          inputPath: fileInfo.path,
          outputPath: outPath,
          startTime: seg.start,
          endTime: seg.end,
          lossless,
          quality,
          resolution,
          fadeIn,
          fadeOut
        })
        showToast(`Exportat cu succes: ${outPath.split('\\').pop()}`)
        if (i === toExport.length - 1) {
          const dir = outPath.substring(0, outPath.lastIndexOf('\\'))
          window.api.openFolder(dir)
        }
      } catch (e) {
        showToast('Eroare la export: ' + e.message, 'error')
      } finally {
        hideProgress()
      }
    }
  }, [fileInfo, segments, startTime, endTime, lossless, quality, resolution, fadeIn, fadeOut, showProgress, hideProgress])

  const detectBpm = async () => {
    if (!fileInfo) return
    setDetectingBpm(true)
    try {
      const result = await window.api.detectBpm(fileInfo.path)
      setBpmInfo(result)
    } catch (e) {
      showToast('Nu am putut detecta BPM-ul', 'error')
    }
    setDetectingBpm(false)
  }

  const handleTimeUpdate = useCallback((t) => {
    setCurrentTime(t)
    if (loopRef.current && t >= endTime - 0.1) {
      playerRef.current?.seekTo(startTime)
    }
  }, [endTime, startTime])

  const handleContextMenuZone = useCallback((e) => {
    e.preventDefault()
    showContextMenu(e, [
      { type: 'group', label: 'Import' },
      { icon: '📂', label: 'Deschide fișier', action: handleBrowse },
      { type: 'sep' },
      { type: 'group', label: 'Selecție' },
      { icon: '◀', label: 'Start = poziție curentă', action: () => setStartTime(currentTime), disabled: !fileInfo },
      { icon: '▶', label: 'Final = poziție curentă', action: () => setEndTime(currentTime), disabled: !fileInfo },
      { icon: '⊕', label: 'Adaugă segment', action: addSegment, disabled: !fileInfo },
      { type: 'sep' },
      { type: 'group', label: 'Export' },
      { icon: '✂', label: 'Exportă selecția', action: () => handleExport(), disabled: !fileInfo },
      { icon: '📦', label: 'Exportă toate segmentele', action: () => handleExport(segments), disabled: !fileInfo || segments.length === 0 },
      { type: 'sep' },
      { icon: '🎵', label: 'Detectează BPM', action: detectBpm, disabled: !fileInfo }
    ])
  }, [fileInfo, currentTime, segments, handleBrowse, addSegment, handleExport, detectBpm, showContextMenu])

  const handlePlayerContextMenu = useCallback((e) => {
    e.preventDefault()
    showContextMenu(e, [
      { type: 'group', label: 'Player' },
      { icon: '▶', label: 'Redă / Pauză', action: () => { const p = playerRef.current; p?.play && (document.querySelector('video')?.paused ? p.play() : p.pause()) } },
      ...(fileInfo?.isVideo ? [
        { type: 'sep' },
        { icon: '📷', label: 'Captură cadru curent', action: async () => {
          const info = await window.api.getFilePathInfo(fileInfo.path)
          const outPath = await window.api.saveFile({ title: 'Salvează imagine', defaultPath: info.dir + '\\captură.jpg', ext: 'jpg', filterName: 'Imagine JPEG' })
          if (!outPath) return
          try {
            await window.api.takeScreenshot({ inputPath: fileInfo.path, timeSeconds: currentTime, outputPath: outPath })
            showToast('Captură salvată: ' + outPath.split('\\').pop())
          } catch (e) { showToast('Eroare captură: ' + e.message, 'error') }
        }}
      ] : [])
    ])
  }, [fileInfo, currentTime, showContextMenu])

  return (
    <div className="tab-layout" onContextMenu={handleContextMenuZone}>
      {/* Stânga */}
      <div className="tab-left">
        {/* Zona import / player */}
        {!fileInfo ? (
          <div
            className="drop-zone"
            style={{ flex: 1 }}
            onClick={handleBrowse}
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            onContextMenu={handleContextMenuZone}
          >
            <div className="drop-zone-icon">🎬</div>
            <div className="drop-zone-text">Trage fișierul audio sau video aici</div>
            <div className="drop-zone-sub">sau click pentru a selecta</div>
            <div className="drop-zone-sub" style={{ marginTop: 8, fontSize: 11 }}>MP4, AVI, MKV, MOV, MP3, WAV, FLAC și multe altele</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minHeight: 0 }}>
            {/* Fișier info */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button className="btn btn-sm" onClick={handleBrowse}>📂 Schimbă fișierul</button>
              <div className="file-info" style={{ flex: 1 }}>
                <div className="file-info-item"><span className="file-info-key">Fișier:</span><span className="file-info-val">{fileInfo.name}</span></div>
                <div className="file-info-item"><span className="file-info-key">Durată:</span><span className="file-info-val">{formatTime(fileInfo.duration)}</span></div>
                {fileInfo.video && <div className="file-info-item"><span className="file-info-key">Video:</span><span className="file-info-val">{fileInfo.video.width}×{fileInfo.video.height} {Math.round(fileInfo.video.fps)}fps</span></div>}
                {fileInfo.audio && <div className="file-info-item"><span className="file-info-key">Audio:</span><span className="file-info-val">{fileInfo.audio.codec} {Math.round(fileInfo.audio.sampleRate/1000)}kHz</span></div>}
                {bpmInfo?.bpm > 0 && <div className="file-info-item"><div className="bpm-badge">♪ {bpmInfo.bpm} BPM</div></div>}
              </div>
            </div>

            {/* Player */}
            <div onContextMenu={handlePlayerContextMenu}>
              <Player
                ref={playerRef}
                fileInfo={fileInfo}
                onTimeUpdate={handleTimeUpdate}
                height={fileInfo.isAudio ? 80 : 200}
              />
            </div>

            {/* Timeline */}
            <Timeline
              duration={fileInfo.duration}
              currentTime={currentTime}
              startTime={startTime}
              endTime={endTime}
              markers={markers}
              thumbnails={thumbnails}
              fileInfo={fileInfo}
              onSeek={(t) => { playerRef.current?.seekTo(t); setCurrentTime(t) }}
              onStartChange={setStartTime}
              onEndChange={setEndTime}
              onAddMarker={(t) => setMarkers(prev => [...prev, { id: Date.now(), time: t, label: `M${markers.length + 1}` }])}
              onRemoveMarker={() => setMarkers([])}
              showContextMenu={showContextMenu}
            />

            {/* Toolbar selecție */}
            <div className="toolbar">
              <div className="toolbar-group">
                <span className="label" style={{ color: 'var(--green)' }}>Start:</span>
                <input
                  className="time-input"
                  value={timeToInput(startTime)}
                  onChange={(e) => setStartTime(parseTimeInput(e.target.value))}
                  title="Timp start (hh:mm:ss.ms)"
                />
                <button className="btn btn-sm" onClick={() => setStartTime(currentTime)} title="Setează start la poziția curentă">
                  ◀ Curent
                </button>
              </div>

              <div className="toolbar-sep" />

              <div className="toolbar-group">
                <span className="label" style={{ color: 'var(--red)' }}>Final:</span>
                <input
                  className="time-input"
                  value={timeToInput(endTime)}
                  onChange={(e) => setEndTime(parseTimeInput(e.target.value))}
                  title="Timp final (hh:mm:ss.ms)"
                />
                <button className="btn btn-sm" onClick={() => setEndTime(currentTime)} title="Setează final la poziția curentă">
                  Curent ▶
                </button>
              </div>

              <div className="toolbar-sep" />

              <div className="toolbar-group">
                <button
                  className={`btn btn-sm${loopPreview ? ' btn-primary' : ''}`}
                  onClick={() => { loopRef.current = !loopPreview; setLoopPreview(!loopPreview) }}
                  title="Redă în buclă selecția"
                >
                  🔄 Buclă
                </button>
                <button className="btn btn-sm" onClick={() => playerRef.current?.seekTo(startTime)} title="Sari la start">
                  |◀ Start
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Dreapta - setări și segmente */}
      <div className="tab-right">
        {/* Setări export */}
        <div className="settings-panel">
          <div className="settings-title">Setări export</div>

          <div className="settings-row">
            <span className="settings-label">Mod tăiere:</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label className="toggle" onClick={() => setLossless(false)}>
                <div className={`toggle-switch${!lossless ? ' on' : ''}`}><div className="toggle-thumb" /></div>
                <span className="toggle-label">Precis (recodare)</span>
              </label>
              <label className="toggle" onClick={() => setLossless(true)}>
                <div className={`toggle-switch${lossless ? ' on' : ''}`}><div className="toggle-thumb" /></div>
                <span className="toggle-label">Rapid (fără recodare)</span>
              </label>
            </div>
          </div>

          {!lossless && (
            <>
              <div className="settings-row">
                <span className="settings-label">Calitate:</span>
                <select className="select" value={quality} onChange={e => setQuality(e.target.value)}>
                  <option value="lossless">Fără pierderi</option>
                  <option value="high">Înaltă</option>
                  <option value="medium">Medie</option>
                  <option value="low">Mică</option>
                </select>
              </div>
              {fileInfo?.isVideo && (
                <div className="settings-row">
                  <span className="settings-label">Rezoluție:</span>
                  <select className="select" value={resolution} onChange={e => setResolution(e.target.value)}>
                    <option value="original">Originală</option>
                    <option value="1080p">1080p</option>
                    <option value="720p">720p</option>
                    <option value="480p">480p</option>
                  </select>
                </div>
              )}
            </>
          )}

          <div className="settings-row">
            <span className="settings-label">Fade in (sec):</span>
            <input
              type="number" min="0" max="10" step="0.5"
              value={fadeIn}
              onChange={e => setFadeIn(parseFloat(e.target.value) || 0)}
              className="time-input"
              style={{ width: 70 }}
            />
          </div>

          <div className="settings-row">
            <span className="settings-label">Fade out (sec):</span>
            <input
              type="number" min="0" max="10" step="0.5"
              value={fadeOut}
              onChange={e => setFadeOut(parseFloat(e.target.value) || 0)}
              className="time-input"
              style={{ width: 70 }}
            />
          </div>
        </div>

        {/* Segmente multiple */}
        {fileInfo && (
          <div className="settings-panel">
            <div className="settings-title">Segmente de tăiat</div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
              <button className="btn btn-sm" style={{ flex: 1 }} onClick={addSegment}>
                + Adaugă selecția curentă
              </button>
            </div>

            {segments.length === 0 ? (
              <div style={{ color: 'var(--text3)', fontSize: 12, textAlign: 'center', padding: '12px 0' }}>
                Niciun segment adăugat.<br />Setează start/final și apasă +
              </div>
            ) : (
              <div className="segments-list">
                {segments.map(seg => (
                  <div
                    key={seg.id}
                    className={`segment-item${selectedSeg === seg.id ? ' selected' : ''}`}
                    onClick={() => loadSegment(seg)}
                    onContextMenu={(e) => {
                      e.stopPropagation()
                      showContextMenu(e, [
                        { icon: '▶', label: 'Încarcă segmentul', action: () => loadSegment(seg) },
                        { icon: '✂', label: 'Exportă acest segment', action: () => handleExport([seg]) },
                        { type: 'sep' },
                        { icon: '🗑', label: 'Șterge segmentul', action: () => removeSegment(seg.id), danger: true }
                      ])
                    }}
                  >
                    <span className="segment-name">{seg.name}</span>
                    <span className="segment-time">{formatTime(seg.start)} → {formatTime(seg.end)}</span>
                  </div>
                ))}
              </div>
            )}

            {segments.length > 0 && (
              <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                <button className="btn btn-success btn-sm" style={{ flex: 1 }} onClick={() => handleExport()}>
                  ✂ Exportă selecția
                </button>
                <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => handleExport(segments)}>
                  📦 Exportă toate ({segments.length})
                </button>
              </div>
            )}

            {segments.length === 0 && fileInfo && (
              <button className="btn btn-success" style={{ width: '100%', marginTop: 8 }} onClick={() => handleExport()}>
                ✂ Exportă selecția
              </button>
            )}
          </div>
        )}

        {/* BPM */}
        {fileInfo && (
          <div className="settings-panel">
            <div className="settings-title">Analiză BPM</div>
            <button className="btn btn-sm" onClick={detectBpm} disabled={detectingBpm} style={{ width: '100%', marginBottom: 8 }}>
              {detectingBpm ? '⏳ Se analizează...' : '🎵 Detectează BPM'}
            </button>
            {bpmInfo?.bpm > 0 && (
              <div style={{ textAlign: 'center' }}>
                <div className="bpm-badge" style={{ justifyContent: 'center' }}>♪ {bpmInfo.bpm} BPM</div>
                <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 6 }}>Folosește această valoare în tab-ul Unește pentru beat matching</div>
              </div>
            )}
            {bpmInfo?.bpm === 0 && (
              <div style={{ fontSize: 12, color: 'var(--text3)', textAlign: 'center' }}>Nu am putut detecta BPM-ul</div>
            )}
          </div>
        )}

        {/* Export rapid */}
        {fileInfo && (
          <button
            className="btn btn-success btn-lg"
            style={{ width: '100%' }}
            onClick={() => handleExport()}
          >
            ✂ Exportă selecția curentă
          </button>
        )}
      </div>

      {toast && <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  )
}
