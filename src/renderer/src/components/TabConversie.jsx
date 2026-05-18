import React, { useState, useContext, useCallback } from 'react'
import { AppContext } from '../App'
import Player, { formatTime } from './Player'
import Toast from './Toast'

const ACTIUNI = [
  { id: 'conversie', icon: '⇄', title: 'Conversie format', desc: 'Schimbă formatul fișierului (AVI→MP4, WAV→MP3 etc.)' },
  { id: 'extract', icon: '🎵', title: 'Extrage audio din video', desc: 'Scoate coloana sonoră ca fișier audio separat' },
  { id: 'mute', icon: '🔇', title: 'Elimină audio din video', desc: 'Păstrează videoul fără sunet' },
  { id: 'screenshot', icon: '📷', title: 'Captură din video', desc: 'Salvează un cadru ca imagine JPG sau PNG' },
  { id: 'timestretch', icon: '⏩', title: 'Modificare tempo audio', desc: 'Schimbă viteza melodiei fără să schimbi tonalitatea' }
]

export default function TabConversie() {
  const { showProgress, hideProgress, showContextMenu, addRecentFile, defaultSaveDir, setDefaultSaveDir } = useContext(AppContext)
  const [actiune, setActiune] = useState(null)
  const [fileInfo, setFileInfo] = useState(null)
  const [outputFormat, setOutputFormat] = useState('mp4')
  const [quality, setQuality] = useState('high')
  const [resolution, setResolution] = useState('original')
  const [screenshotTime, setScreenshotTime] = useState(0)
  const [screenshotFormat, setScreenshotFormat] = useState('jpg')
  const [tempoFactor, setTempoFactor] = useState(1.0)
  const [toast, setToast] = useState(null)

  const showToast = (msg, type = 'success') => setToast({ msg, type })

  const importFile = useCallback(async (filePath) => {
    if (!filePath) return
    try {
      const info = await window.api.getMediaInfo(filePath)
      setFileInfo(info)
      setScreenshotTime(0)
      addRecentFile(filePath, info.name)
    } catch (e) {
      showToast('Eroare: ' + e.message, 'error')
    }
  }, [addRecentFile])

  const handleBrowse = async () => {
    const p = await window.api.openFile()
    if (p) importFile(p)
  }

  const handleDrop = async (e) => {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file) importFile(file.path)
  }

  const handleConversie = async () => {
    if (!fileInfo) return
    const info = await window.api.getFilePathInfo(fileInfo.path)
    const outPath = await window.api.saveFile({
      title: 'Salvează fișierul convertit',
      defaultPath: (defaultSaveDir || info.dir) + '\\' + info.name + '_convertit.' + outputFormat,
      ext: outputFormat, filterName: 'Fișier media'
    })
    if (!outPath) return
    showProgress('Se convertește fișierul...')
    try {
      await window.api.convertMedia({ inputPath: fileInfo.path, outputPath: outPath, quality, resolution })
      showToast('Conversie finalizată!')
      window.api.openFolder(outPath.substring(0, outPath.lastIndexOf('\\')))
    } catch (e) { showToast('Eroare: ' + e.message, 'error') }
    finally { hideProgress() }
  }

  const handleExtract = async () => {
    if (!fileInfo) return
    const info = await window.api.getFilePathInfo(fileInfo.path)
    const outPath = await window.api.saveFile({
      title: 'Salvează audio extras',
      defaultPath: (defaultSaveDir || info.dir) + '\\' + info.name + '_audio.mp3',
      ext: 'mp3', filterName: 'Audio MP3'
    })
    if (!outPath) return
    showProgress('Se extrage audio...')
    try {
      await window.api.extractAudio({ inputPath: fileInfo.path, outputPath: outPath })
      showToast('Audio extras cu succes!')
      window.api.openFolder(outPath.substring(0, outPath.lastIndexOf('\\')))
    } catch (e) { showToast('Eroare: ' + e.message, 'error') }
    finally { hideProgress() }
  }

  const handleMute = async () => {
    if (!fileInfo) return
    const info = await window.api.getFilePathInfo(fileInfo.path)
    const outPath = await window.api.saveFile({
      title: 'Salvează video fără sunet',
      defaultPath: (defaultSaveDir || info.dir) + '\\' + info.name + '_fara_sunet.mp4',
      ext: 'mp4', filterName: 'Video MP4'
    })
    if (!outPath) return
    showProgress('Se elimină audio...')
    try {
      await window.api.muteVideo({ inputPath: fileInfo.path, outputPath: outPath })
      showToast('Audio eliminat cu succes!')
      window.api.openFolder(outPath.substring(0, outPath.lastIndexOf('\\')))
    } catch (e) { showToast('Eroare: ' + e.message, 'error') }
    finally { hideProgress() }
  }

  const handleScreenshot = async () => {
    if (!fileInfo) return
    const info = await window.api.getFilePathInfo(fileInfo.path)
    const outPath = await window.api.saveFile({
      title: 'Salvează captura',
      defaultPath: (defaultSaveDir || info.dir) + '\\' + info.name + '_captura.' + screenshotFormat,
      ext: screenshotFormat, filterName: 'Imagine'
    })
    if (!outPath) return
    showProgress('Se salvează captura...')
    try {
      await window.api.takeScreenshot({ inputPath: fileInfo.path, timeSeconds: screenshotTime, outputPath: outPath })
      showToast('Captură salvată!')
      window.api.openFolder(outPath.substring(0, outPath.lastIndexOf('\\')))
    } catch (e) { showToast('Eroare: ' + e.message, 'error') }
    finally { hideProgress() }
  }

  const handleTimeStretch = async () => {
    if (!fileInfo) return
    const info = await window.api.getFilePathInfo(fileInfo.path)
    const outPath = await window.api.saveFile({
      title: 'Salvează cu tempo modificat',
      defaultPath: (defaultSaveDir || info.dir) + '\\' + info.name + '_tempo.' + (info.ext.replace('.', '') || 'mp3'),
      ext: info.ext.replace('.', '') || 'mp3', filterName: 'Fișier audio'
    })
    if (!outPath) return
    showProgress(`Se modifică tempo-ul (×${tempoFactor})...`)
    try {
      await window.api.timeStretch({ inputPath: fileInfo.path, outputPath: outPath, tempoFactor })
      showToast('Tempo modificat cu succes!')
      window.api.openFolder(outPath.substring(0, outPath.lastIndexOf('\\')))
    } catch (e) { showToast('Eroare: ' + e.message, 'error') }
    finally { hideProgress() }
  }

  const handleContextMenu = (e) => {
    e.preventDefault()
    showContextMenu(e, [
      { type: 'group', label: 'Fișier' },
      { icon: '📂', label: 'Deschide fișier', action: handleBrowse },
      { type: 'sep' },
      ...ACTIUNI.map(a => ({ icon: a.icon, label: a.title, action: () => { setActiune(a.id) }, disabled: !fileInfo && a.id !== 'conversie' }))
    ])
  }

  return (
    <div className="tab-layout" onContextMenu={handleContextMenu}>
      <div className="tab-left">
        {/* Selectie actiune */}
        {!actiune ? (
          <div>
            <div style={{ marginBottom: 16, fontSize: 14, color: 'var(--text2)' }}>
              Selectează operațiunea dorită:
            </div>
            <div className="conversie-grid">
              {ACTIUNI.map(a => (
                <div
                  key={a.id}
                  className="conversie-card"
                  onClick={() => setActiune(a.id)}
                >
                  <div className="conversie-card-icon">{a.icon}</div>
                  <div className="conversie-card-title">{a.title}</div>
                  <div className="conversie-card-desc">{a.desc}</div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
            {/* Header actiune */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button className="btn btn-sm" onClick={() => { setActiune(null); setFileInfo(null) }}>← Înapoi</button>
              <div style={{ fontSize: 16, fontWeight: 600 }}>
                {ACTIUNI.find(a => a.id === actiune)?.icon} {ACTIUNI.find(a => a.id === actiune)?.title}
              </div>
            </div>

            {/* Import */}
            {!fileInfo ? (
              <div
                className="drop-zone"
                style={{ flex: 1 }}
                onClick={handleBrowse}
                onDrop={handleDrop}
                onDragOver={(e) => e.preventDefault()}
              >
                <div className="drop-zone-icon">{ACTIUNI.find(a => a.id === actiune)?.icon}</div>
                <div className="drop-zone-text">Trage fișierul {actiune === 'extract' || actiune === 'mute' || actiune === 'screenshot' ? 'video' : 'audio sau video'} aici</div>
                <div className="drop-zone-sub">sau click pentru a selecta</div>
              </div>
            ) : (
              <>
                {/* Info fișier */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button className="btn btn-sm" onClick={handleBrowse}>📂 Schimbă</button>
                  <div className="file-info" style={{ flex: 1 }}>
                    <div className="file-info-item"><span className="file-info-key">Fișier:</span><span className="file-info-val">{fileInfo.name}</span></div>
                    <div className="file-info-item"><span className="file-info-key">Durată:</span><span className="file-info-val">{formatTime(fileInfo.duration)}</span></div>
                    {fileInfo.video && <div className="file-info-item"><span className="file-info-key">Rezoluție:</span><span className="file-info-val">{fileInfo.video.width}×{fileInfo.video.height}</span></div>}
                  </div>
                </div>

                {/* Player */}
                <Player fileInfo={fileInfo} height={fileInfo.isAudio ? 80 : 200} onTimeUpdate={setScreenshotTime} />

                {/* Setări specifice */}
                <div className="settings-panel">
                  {actiune === 'conversie' && (
                    <>
                      <div className="settings-row">
                        <span className="settings-label">Format output:</span>
                        <select className="select" value={outputFormat} onChange={e => setOutputFormat(e.target.value)}>
                          <optgroup label="Video">
                            <option value="mp4">MP4</option>
                            <option value="avi">AVI</option>
                            <option value="mkv">MKV</option>
                            <option value="mov">MOV</option>
                            <option value="webm">WebM</option>
                          </optgroup>
                          <optgroup label="Audio">
                            <option value="mp3">MP3</option>
                            <option value="wav">WAV</option>
                            <option value="aac">AAC</option>
                            <option value="flac">FLAC</option>
                            <option value="ogg">OGG</option>
                          </optgroup>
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
                      {fileInfo.isVideo && (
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
                      <button className="btn btn-success" style={{ width: '100%', marginTop: 8 }} onClick={handleConversie}>
                        ⇄ Convertește
                      </button>
                    </>
                  )}

                  {actiune === 'extract' && (
                    <>
                      <div style={{ color: 'var(--text2)', fontSize: 13, marginBottom: 12 }}>
                        Extrage coloana sonoră ca fișier MP3 separat.
                      </div>
                      <button className="btn btn-success" style={{ width: '100%' }} onClick={handleExtract}>
                        🎵 Extrage audio (MP3)
                      </button>
                    </>
                  )}

                  {actiune === 'mute' && (
                    <>
                      <div style={{ color: 'var(--text2)', fontSize: 13, marginBottom: 12 }}>
                        Elimină complet coloana sonoră din video.
                      </div>
                      <button className="btn btn-success" style={{ width: '100%' }} onClick={handleMute}>
                        🔇 Elimină audio
                      </button>
                    </>
                  )}

                  {actiune === 'screenshot' && (
                    <>
                      <div className="settings-row">
                        <span className="settings-label">Timp captură:</span>
                        <span style={{ fontFamily: 'monospace', color: 'var(--accent)', fontWeight: 600 }}>{formatTime(screenshotTime)}</span>
                        <span style={{ fontSize: 12, color: 'var(--text3)' }}>(din player)</span>
                      </div>
                      <div className="settings-row">
                        <span className="settings-label">Format imagine:</span>
                        <select className="select" value={screenshotFormat} onChange={e => setScreenshotFormat(e.target.value)}>
                          <option value="jpg">JPG</option>
                          <option value="png">PNG</option>
                        </select>
                      </div>
                      <button className="btn btn-success" style={{ width: '100%', marginTop: 8 }} onClick={handleScreenshot}>
                        📷 Salvează captura
                      </button>
                    </>
                  )}

                  {actiune === 'timestretch' && (
                    <>
                      <div className="settings-row">
                        <span className="settings-label">Factor tempo:</span>
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <input
                            type="range" min="0.5" max="2.0" step="0.05"
                            value={tempoFactor}
                            onChange={e => setTempoFactor(parseFloat(e.target.value))}
                          />
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text2)' }}>
                            <span>0.5× (mai lent)</span>
                            <span style={{ color: 'var(--accent)', fontWeight: 700 }}>×{tempoFactor.toFixed(2)}</span>
                            <span>2.0× (mai rapid)</span>
                          </div>
                        </div>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text3)', padding: '8px 0' }}>
                        ℹ Tonalitatea (pitch-ul) rămâne neschimbată. Funcționează bine între 0.7× și 1.5×.
                      </div>
                      <button className="btn btn-success" style={{ width: '100%' }} onClick={handleTimeStretch}>
                        ⏩ Aplică tempo ×{tempoFactor.toFixed(2)}
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="tab-right">
        {/* Setări aplicație */}
        <div className="settings-panel">
          <div className="settings-title">⚙ Setări aplicație</div>

          <div style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 6 }}>
              Folder implicit de salvare:
            </div>
            <div style={{
              fontSize: 12, color: defaultSaveDir ? 'var(--green)' : 'var(--text3)',
              background: 'var(--panel2)', borderRadius: 6,
              padding: '6px 10px', marginBottom: 8,
              wordBreak: 'break-all', minHeight: 32,
              border: '1px solid ' + (defaultSaveDir ? 'var(--green)' : 'var(--border)')
            }}>
              {defaultSaveDir || 'Aceeași locație cu fișierul sursă (implicit)'}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn btn-primary"
                style={{ flex: 1, fontSize: 12 }}
                onClick={async () => {
                  const folder = await window.api.browseFolder()
                  if (folder) setDefaultSaveDir(folder)
                }}
              >
                📂 Selectează folder
              </button>
              {defaultSaveDir && (
                <button
                  className="btn"
                  style={{ fontSize: 12 }}
                  onClick={() => setDefaultSaveDir('')}
                  title="Resetează la folderul fișierului sursă"
                >
                  ✕ Resetează
                </button>
              )}
            </div>
            {defaultSaveDir && (
              <div style={{ marginTop: 6, fontSize: 11, color: 'var(--text3)' }}>
                Toate exporturile vor fi salvate în acest folder
              </div>
            )}
          </div>
        </div>

        <div className="settings-panel">
          <div className="settings-title">Fișiere recente</div>
          <div style={{ color: 'var(--text3)', fontSize: 12 }}>
            Deschide un fișier pentru a vedea istoricul.
          </div>
        </div>
      </div>

      {toast && <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  )
}
