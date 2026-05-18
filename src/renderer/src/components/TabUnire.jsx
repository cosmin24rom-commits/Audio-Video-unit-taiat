import React, { useState, useContext, useCallback, useRef } from 'react'
import { AppContext } from '../App'
import Player, { formatTime } from './Player'
import TransitionModal from './TransitionModal'
import Toast from './Toast'

let idCounter = 0
const newId = () => ++idCounter

export default function TabUnire() {
  const { showProgress, hideProgress, showContextMenu, addRecentFile, defaultSaveDir } = useContext(AppContext)
  const [clips, setClips] = useState([])
  const [transitions, setTransitions] = useState({})
  const [normalize, setNormalize] = useState(false)
  const [globalFadeIn, setGlobalFadeIn] = useState(0)
  const [globalFadeOut, setGlobalFadeOut] = useState(0)
  const [quality, setQuality] = useState('high')
  const [outputFormat, setOutputFormat] = useState('mp4')
  const [transModal, setTransModal] = useState(null)
  const [previewClip, setPreviewClip] = useState(null)
  const [toast, setToast] = useState(null)
  const [dragOverId, setDragOverId] = useState(null)
  const [bpmData, setBpmData] = useState({})
  const dragItemId = useRef(null)

  const showToast = (msg, type = 'success') => setToast({ msg, type })

  const importFiles = useCallback(async (paths) => {
    const newClips = []
    for (const p of paths) {
      try {
        const info = await window.api.getMediaInfo(p)
        newClips.push({ id: newId(), path: p, name: info.name, duration: info.duration, info, volume: 1.0, fadeIn: 0, fadeOut: 0 })
        addRecentFile(p, info.name)
      } catch (e) {
        showToast('Eroare la citirea fișierului: ' + e.message, 'error')
      }
    }
    setClips(prev => [...prev, ...newClips])

    // Detectăm automat BPM pentru primele clipuri audio
    for (const clip of newClips) {
      if (!clip.info.isVideo) {
        window.api.detectBpm(clip.path).then(result => {
          if (result.bpm > 0) setBpmData(prev => ({ ...prev, [clip.id]: result.bpm }))
        }).catch(() => {})
      }
    }
  }, [addRecentFile])

  const handleBrowse = useCallback(async () => {
    const paths = await window.api.openFile({ multiple: true })
    if (paths) await importFiles(Array.isArray(paths) ? paths : [paths])
  }, [importFiles])

  const handleDrop = useCallback(async (e) => {
    e.preventDefault()
    const files = Array.from(e.dataTransfer.files).map(f => f.path)
    if (files.length > 0) await importFiles(files)
  }, [importFiles])

  const removeClip = (id) => {
    setClips(prev => prev.filter(c => c.id !== id))
    const newTrans = { ...transitions }
    Object.keys(newTrans).forEach(k => {
      if (k.includes(String(id))) delete newTrans[k]
    })
    setTransitions(newTrans)
  }

  const moveClip = (id, dir) => {
    setClips(prev => {
      const idx = prev.findIndex(c => c.id === id)
      if ((dir === -1 && idx === 0) || (dir === 1 && idx === prev.length - 1)) return prev
      const arr = [...prev]
      ;[arr[idx], arr[idx + dir]] = [arr[idx + dir], arr[idx]]
      return arr
    })
  }

  const updateClipVolume = (id, vol) => {
    setClips(prev => prev.map(c => c.id === id ? { ...c, volume: vol } : c))
  }

  // Drag & drop reordonare
  const handleDragStart = (id) => { dragItemId.current = id }
  const handleDragOver = (e, id) => { e.preventDefault(); setDragOverId(id) }
  const handleDragDrop = (targetId) => {
    if (!dragItemId.current || dragItemId.current === targetId) return
    setClips(prev => {
      const fromIdx = prev.findIndex(c => c.id === dragItemId.current)
      const toIdx = prev.findIndex(c => c.id === targetId)
      const arr = [...prev]
      const [item] = arr.splice(fromIdx, 1)
      arr.splice(toIdx, 0, item)
      return arr
    })
    dragItemId.current = null
    setDragOverId(null)
  }
  const handleDragEnd = () => { dragItemId.current = null; setDragOverId(null) }

  const hasVideo = clips.length > 0 && clips.some(c => c.info && !c.info.isAudio)

  const getTransKey = (i) => `${clips[i]?.id}-${clips[i+1]?.id}`

  const openTransModal = (i) => {
    const key = getTransKey(i)
    setTransModal({
      key,
      clipA: clips[i]?.name,
      clipB: clips[i+1]?.name,
      clipAPath: clips[i]?.path,
      clipBPath: clips[i+1]?.path,
      current: transitions[key]
    })
  }

  const saveTransition = (key, data) => {
    setTransitions(prev => ({ ...prev, [key]: data }))
    setTransModal(null)
  }

  const totalDuration = clips.reduce((sum, c) => sum + c.duration, 0)

  const handleExport = useCallback(async () => {
    if (clips.length < 2) { showToast('Adaugă cel puțin 2 clipuri', 'error'); return }

    const isVideo = clips.some(c => !c.info.isAudio)
    const ext = isVideo ? outputFormat : outputFormat === 'mp4' ? 'mp3' : outputFormat

    const info = await window.api.getFilePathInfo(clips[0].path)
    const outPath = await window.api.saveFile({
      title: 'Salvează fișierul combinat',
      defaultPath: (defaultSaveDir || info.dir) + '\\combinat.' + ext,
      ext, filterName: 'Fișier media'
    })
    if (!outPath) return

    showProgress('Se unesc clipurile...')
    try {
      // Construim harta tranziții cu cheile index-based pentru main process
      const transitionsForExport = {}
      clips.forEach((_, i) => {
        if (i < clips.length - 1) {
          const key = getTransKey(i)
          const indexKey = `${i}-${i+1}`
          transitionsForExport[indexKey] = transitions[key] || { enabled: true, duration: 2, curve: 'tri' }
        }
      })

      await window.api.mergeMedia({
        clips: clips.map(c => ({ path: c.path, volume: c.volume, fadeIn: c.fadeIn, fadeOut: c.fadeOut, isVideo: !c.info.isAudio, hasAudio: !!c.info.audio })),
        outputPath: outPath,
        globalNormalize: normalize,
        globalFadeIn,
        globalFadeOut,
        transitions: transitionsForExport
      })

      showToast('Fișierul combinat a fost salvat cu succes!')
      const dir = outPath.substring(0, outPath.lastIndexOf('\\'))
      window.api.openFolder(dir)
    } catch (e) {
      showToast('Eroare la unire: ' + e.message, 'error')
    } finally {
      hideProgress()
    }
  }, [clips, transitions, normalize, globalFadeIn, globalFadeOut, outputFormat, showProgress, hideProgress])

  const handleContextMenuZone = useCallback((e) => {
    e.preventDefault()
    showContextMenu(e, [
      { type: 'group', label: 'Clipuri' },
      { icon: '📂', label: 'Adaugă fișiere', action: handleBrowse },
      { icon: '🗑', label: 'Șterge toate clipurile', action: () => setClips([]), disabled: clips.length === 0, danger: true },
      { type: 'sep' },
      { type: 'group', label: 'Opțiuni' },
      { icon: '🔊', label: normalize ? 'Dezactivează normalizare volum' : 'Activează normalizare volum', action: () => setNormalize(!normalize) },
      { type: 'sep' },
      { icon: '▶', label: 'Unește și exportă', action: handleExport, disabled: clips.length < 2 }
    ])
  }, [clips, normalize, handleBrowse, handleExport, showContextMenu])

  const handleClipContextMenu = useCallback((e, clip, idx) => {
    e.preventDefault()
    e.stopPropagation()
    showContextMenu(e, [
      { type: 'group', label: clip.name },
      { icon: '▶', label: 'Preview clip', action: () => setPreviewClip(clip) },
      { icon: '🎵', label: bpmData[clip.id] ? `BPM: ${bpmData[clip.id]}` : 'Detectare BPM...', action: () => {
        if (!bpmData[clip.id]) {
          window.api.detectBpm(clip.path).then(r => { if (r.bpm > 0) setBpmData(p => ({ ...p, [clip.id]: r.bpm })) })
        }
      }},
      { type: 'sep' },
      { icon: '↑', label: 'Mută sus', action: () => moveClip(clip.id, -1), disabled: idx === 0 },
      { icon: '↓', label: 'Mută jos', action: () => moveClip(clip.id, 1), disabled: idx === clips.length - 1 },
      { type: 'sep' },
      ...(idx < clips.length - 1 ? [{ icon: '⇄', label: 'Setează tranziția spre următorul', action: () => openTransModal(idx) }] : []),
      { type: 'sep' },
      { icon: '🗑', label: 'Elimină din listă', action: () => removeClip(clip.id), danger: true }
    ])
  }, [clips, bpmData, showContextMenu])

  return (
    <div className="tab-layout" onContextMenu={handleContextMenuZone}>
      {/* Lista clipuri */}
      <div className="tab-left">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          <button className="btn btn-primary" onClick={handleBrowse}>📂 Adaugă fișiere</button>
          {clips.length > 0 && (
            <div style={{ fontSize: 12, color: 'var(--text2)' }}>
              {clips.length} clipuri • Total: {formatTime(totalDuration)}
            </div>
          )}
        </div>

        {clips.length === 0 ? (
          <div
            className="drop-zone"
            style={{ flex: 1 }}
            onClick={handleBrowse}
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
          >
            <div className="drop-zone-icon">⊞</div>
            <div className="drop-zone-text">Trage mai multe fișiere audio sau video aici</div>
            <div className="drop-zone-sub">Vor fi unite în ordinea în care le adaugi</div>
          </div>
        ) : (
          <div
            className="clip-list"
            style={{ flex: 1, overflowY: 'auto' }}
            onDrop={(e) => { e.preventDefault(); if (e.target === e.currentTarget) {} }}
            onDragOver={(e) => e.preventDefault()}
          >
            {clips.map((clip, idx) => (
              <React.Fragment key={clip.id}>
                {/* Clip item */}
                <div
                  className={`clip-item${clip.id === dragOverId ? ' drag-over' : ''}`}
                  draggable
                  onDragStart={() => handleDragStart(clip.id)}
                  onDragOver={(e) => handleDragOver(e, clip.id)}
                  onDrop={() => handleDragDrop(clip.id)}
                  onDragEnd={handleDragEnd}
                  onContextMenu={(e) => handleClipContextMenu(e, clip, idx)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 24, color: 'var(--text3)', cursor: 'grab', fontSize: 16 }}>⠿</div>

                  <div className="clip-thumb">
                    {clip.info.isVideo ? '🎬' : '🎵'}
                  </div>

                  <div className="clip-info">
                    <div className="clip-name" title={clip.name}>{clip.name}</div>
                    <div className="clip-meta">
                      {formatTime(clip.duration)}
                      {bpmData[clip.id] && <span style={{ marginLeft: 8, color: 'var(--green)' }}>♪ {bpmData[clip.id]} BPM</span>}
                    </div>
                  </div>

                  <div className="clip-volume" title="Ajustare volum">
                    <span style={{ fontSize: 12, color: 'var(--text3)' }}>🔊</span>
                    <input
                      type="range" min="0" max="2" step="0.05"
                      value={clip.volume}
                      onChange={(e) => updateClipVolume(clip.id, parseFloat(e.target.value))}
                      title={`Volum: ${Math.round(clip.volume * 100)}%`}
                    />
                    <span style={{ fontSize: 11, color: 'var(--text2)', minWidth: 34 }}>{Math.round(clip.volume * 100)}%</span>
                  </div>

                  <div className="clip-actions">
                    <button className="btn-icon" onClick={() => setPreviewClip(clip)} title="Preview">▶</button>
                    <button className="btn-icon" onClick={() => moveClip(clip.id, -1)} disabled={idx === 0} title="Mută sus">↑</button>
                    <button className="btn-icon" onClick={() => moveClip(clip.id, 1)} disabled={idx === clips.length - 1} title="Mută jos">↓</button>
                    <button className="btn-icon" style={{ color: 'var(--red)' }} onClick={() => removeClip(clip.id)} title="Elimină">✕</button>
                  </div>
                </div>

                {/* Badge tranziție între clipuri */}
                {idx < clips.length - 1 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 12px' }}>
                    <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
                    <div
                      className={`transition-badge${transitions[getTransKey(idx)]?.enabled !== false ? ' active' : ''}`}
                      onClick={() => openTransModal(idx)}
                      title="Setează tranziția"
                    >
                      {transitions[getTransKey(idx)]?.enabled === false
                        ? '✕ Fără tranziție'
                        : hasVideo
                          ? `🎬 ${transitions[getTransKey(idx)]?.videoType || 'fade'} ${transitions[getTransKey(idx)]?.duration ?? 1}s`
                          : `⇄ Crossfade ${transitions[getTransKey(idx)]?.duration ?? 2}s`}
                    </div>
                    <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
                  </div>
                )}
              </React.Fragment>
            ))}

            <div
              style={{ border: '2px dashed var(--border)', borderRadius: 'var(--radius)', padding: '16px', textAlign: 'center', color: 'var(--text3)', fontSize: 13, cursor: 'pointer', marginTop: 4 }}
              onClick={handleBrowse}
            >
              + Adaugă mai multe fișiere
            </div>
          </div>
        )}
      </div>

      {/* Dreapta */}
      <div className="tab-right">
        {/* Preview */}
        {previewClip && (
          <div className="settings-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <div className="settings-title" style={{ marginBottom: 0 }}>Preview</div>
              <button className="btn-icon" onClick={() => setPreviewClip(null)}>✕</button>
            </div>
            <Player fileInfo={previewClip.info} height={140} />
          </div>
        )}

        {/* Setări globale */}
        <div className="settings-panel">
          <div className="settings-title">Setări globale</div>

          <div className="settings-row">
            <span className="settings-label">Format output:</span>
            <select className="select" value={outputFormat} onChange={e => setOutputFormat(e.target.value)}>
              <option value="mp4">MP4 (video)</option>
              <option value="mp3">MP3 (audio)</option>
              <option value="wav">WAV (audio)</option>
              <option value="aac">AAC (audio)</option>
              <option value="flac">FLAC (audio)</option>
              <option value="mkv">MKV (video)</option>
            </select>
          </div>

          <div className="settings-row">
            <span className="settings-label">Calitate:</span>
            <select className="select" value={quality} onChange={e => setQuality(e.target.value)}>
              <option value="lossless">Fără pierderi</option>
              <option value="high">Înaltă</option>
              <option value="medium">Medie</option>
              <option value="low">Mică</option>
            </select>
          </div>

          <div className="settings-row" style={{ marginTop: 12 }}>
            <div className="toggle" onClick={() => setNormalize(!normalize)}>
              <div className={`toggle-switch${normalize ? ' on' : ''}`}><div className="toggle-thumb" /></div>
              <span className="toggle-label">Normalizare volum (recomandat)</span>
            </div>
          </div>

          <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 4, paddingLeft: 4 }}>
            Aduce toate clipurile la același nivel sonor
          </div>
        </div>

        {/* Fade global */}
        <div className="settings-panel">
          <div className="settings-title">Fade global</div>
          <div className="settings-row">
            <span className="settings-label">Fade in la început:</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
              <input type="range" min="0" max="5" step="0.5" value={globalFadeIn} onChange={e => setGlobalFadeIn(parseFloat(e.target.value))} style={{ flex: 1 }} />
              <span style={{ minWidth: 30, color: 'var(--accent)' }}>{globalFadeIn}s</span>
            </div>
          </div>
          <div className="settings-row">
            <span className="settings-label">Fade out la final:</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
              <input type="range" min="0" max="5" step="0.5" value={globalFadeOut} onChange={e => setGlobalFadeOut(parseFloat(e.target.value))} style={{ flex: 1 }} />
              <span style={{ minWidth: 30, color: 'var(--accent)' }}>{globalFadeOut}s</span>
            </div>
          </div>
        </div>

        {/* BPM info */}
        {Object.keys(bpmData).length > 0 && (
          <div className="settings-panel">
            <div className="settings-title">BPM detectat</div>
            {clips.filter(c => bpmData[c.id]).map(c => (
              <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '4px 0', borderBottom: '1px solid var(--border)' }}>
                <span style={{ color: 'var(--text2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 160 }}>{c.name}</span>
                <div className="bpm-badge" style={{ padding: '2px 8px', fontSize: 11 }}>♪ {bpmData[c.id]}</div>
              </div>
            ))}
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 8 }}>
              Setează tranziția fiecărei perechi de clipuri pentru a sincroniza pe beat
            </div>
          </div>
        )}

        {/* Export */}
        <button
          className="btn btn-success btn-lg"
          style={{ width: '100%' }}
          onClick={handleExport}
          disabled={clips.length < 2}
        >
          ⊞ Unește și exportă ({clips.length} clipuri)
        </button>

        {clips.length < 2 && clips.length > 0 && (
          <div style={{ fontSize: 12, color: 'var(--text3)', textAlign: 'center' }}>
            Mai adaugă cel puțin un clip
          </div>
        )}
      </div>

      {/* Modal tranziție */}
      {transModal && (
        <TransitionModal
          transition={transModal.current}
          clipA={transModal.clipA}
          clipB={transModal.clipB}
          clipAPath={transModal.clipAPath}
          clipBPath={transModal.clipBPath}
          isVideo={hasVideo}
          onSave={(data) => saveTransition(transModal.key, data)}
          onClose={() => setTransModal(null)}
        />
      )}

      {toast && <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  )
}
