import React, { useState, useRef } from 'react'

export const AUDIO_CURVES = [
  { value: 'tri', label: 'Liniar (simplu)' },
  { value: 'qsin', label: 'Sinusoidal pătratic' },
  { value: 'hsin', label: 'Sinusoidal smooth' },
  { value: 'esin', label: 'Sinusoidal exponențial' },
  { value: 'exp', label: 'Exponențial' },
  { value: 'log', label: 'Logaritmic' },
  { value: 'qua', label: 'Pătratic (accelerat)' },
  { value: 'cub', label: 'Cubic (progresiv)' },
  { value: 'squ', label: 'Rădăcină pătrată (moale)' },
  { value: 'par', label: 'Parabolă clasică' },
  { value: 'ipar', label: 'Parabolă inversă' },
  { value: 'desi', label: 'Sigmoid dublu-exponențial' },
  { value: 'losi', label: 'Sigmoid logistic (S-curve)' },
  { value: 'sinc', label: 'Sinc (crisp, precis)' },
  { value: 'chi', label: 'Chi-pătrat (natural)' },
]

export const VIDEO_TRANSITIONS = [
  { group: 'Clasice', items: [
    { value: 'fade', label: '⬛ Fade (estompare)' },
    { value: 'fadeblack', label: '⬛ Fade prin negru' },
    { value: 'fadewhite', label: '⬜ Fade prin alb' },
    { value: 'dissolve', label: '🌫 Dizolvare' }
  ]},
  { group: 'Glisare', items: [
    { value: 'slideleft', label: '◀ Glisare stânga' },
    { value: 'slideright', label: '▶ Glisare dreapta' },
    { value: 'slideup', label: '▲ Glisare sus' },
    { value: 'slidedown', label: '▼ Glisare jos' }
  ]},
  { group: 'Ștergere', items: [
    { value: 'wipeleft', label: '◀ Ștergere stânga' },
    { value: 'wiperight', label: '▶ Ștergere dreapta' },
    { value: 'wipeup', label: '▲ Ștergere sus' },
    { value: 'wipedown', label: '▼ Ștergere jos' }
  ]},
  { group: 'Cerc / Radial', items: [
    { value: 'circleopen', label: '⭕ Deschidere cerc' },
    { value: 'circleclose', label: '⭕ Închidere cerc' },
    { value: 'circlecrop', label: '🔵 Decupaj cerc' },
    { value: 'radial', label: '🔄 Rotire radială' }
  ]},
  { group: 'Deschidere / Închidere', items: [
    { value: 'horzopen', label: '↔ Deschidere orizontal' },
    { value: 'horzclose', label: '↔ Închidere orizontal' },
    { value: 'vertopen', label: '↕ Deschidere vertical' },
    { value: 'vertclose', label: '↕ Închidere vertical' }
  ]},
  { group: 'Diagonal', items: [
    { value: 'diagtl', label: '↖ Diagonal stânga-sus' },
    { value: 'diagtr', label: '↗ Diagonal dreapta-sus' },
    { value: 'diagbl', label: '↙ Diagonal stânga-jos' },
    { value: 'diagbr', label: '↘ Diagonal dreapta-jos' }
  ]},
  { group: 'Efecte speciale', items: [
    { value: 'pixelize', label: '🟦 Pixelizare' },
    { value: 'distance', label: '🌊 Distanță' },
    { value: 'squeezeh', label: '↔ Comprimare orizontal' },
    { value: 'squeezev', label: '↕ Comprimare vertical' },
    { value: 'zoomin', label: '🔍 Zoom in' }
  ]}
]

export default function TransitionModal({ transition, clipA, clipB, clipAPath, clipBPath, isVideo, onSave, onClose }) {
  const [enabled, setEnabled] = useState(transition?.enabled !== false)
  const [duration, setDuration] = useState(transition?.duration ?? (isVideo ? 1 : 2))
  const [curve, setCurve] = useState(transition?.curve || 'tri')
  const [videoType, setVideoType] = useState(transition?.videoType || 'fade')
  const [beatAlign, setBeatAlign] = useState(transition?.beatAlign || false)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [previewError, setPreviewError] = useState(null)
  const playerRef = useRef(null)

  const selectedVideoLabel = VIDEO_TRANSITIONS.flatMap(g => g.items).find(i => i.value === videoType)?.label || videoType
  const canPreview = !!(clipAPath && clipBPath)

  const handlePreview = async () => {
    if (!canPreview) return
    setPreviewLoading(true)
    setPreviewUrl(null)
    setPreviewError(null)
    try {
      const result = await window.api.previewTransition({ clipAPath, clipBPath, duration, curve, videoType, isVideo })
      const fileUrl = 'file:///' + result.filePath.replace(/\\/g, '/')
      setPreviewUrl(fileUrl)
      setTimeout(() => { if (playerRef.current) playerRef.current.play().catch(() => {}) }, 200)
    } catch (e) {
      setPreviewError('Eroare la generarea preview: ' + e.message)
    } finally {
      setPreviewLoading(false)
    }
  }

  const resetPreview = () => setPreviewUrl(null)

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ minWidth: 500, maxWidth: 660 }} onClick={e => e.stopPropagation()}>
        <div className="modal-title">
          {isVideo ? '🎬 Tranziție Video' : '🎵 Tranziție Audio'}
        </div>

        {clipA && clipB && (
          <div style={{
            fontSize: 12, color: 'var(--text2)', marginBottom: 16,
            background: 'var(--panel2)', padding: '8px 14px', borderRadius: 'var(--radius-sm)',
            borderLeft: '3px solid var(--purple)'
          }}>
            <span style={{ color: 'var(--cyan)' }}>{clipA}</span>
            <span style={{ margin: '0 8px', color: 'var(--purple-light)' }}>⟶</span>
            <span style={{ color: 'var(--cyan)' }}>{clipB}</span>
          </div>
        )}

        <div className="settings-row" style={{ marginBottom: 14 }}>
          <span className="settings-label">Activează tranziția:</span>
          <div className="toggle" onClick={() => setEnabled(!enabled)}>
            <div className={`toggle-switch${enabled ? ' on' : ''}`}><div className="toggle-thumb" /></div>
            <span className="toggle-label">{enabled ? 'Activă' : 'Dezactivată (tăiere directă)'}</span>
          </div>
        </div>

        {enabled && (
          <>
            <div className="settings-row" style={{ marginBottom: 14 }}>
              <span className="settings-label">Durată (secunde):</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
                <input
                  type="range" min="0.5" max={isVideo ? 5 : 10} step="0.5"
                  value={duration}
                  onChange={e => { setDuration(parseFloat(e.target.value)); resetPreview() }}
                  style={{ flex: 1, accentColor: 'var(--purple)' }}
                />
                <span style={{ minWidth: 38, color: 'var(--purple-light)', fontWeight: 700, fontSize: 15 }}>{duration}s</span>
              </div>
            </div>

            {isVideo && (
              <div className="settings-row" style={{ marginBottom: 14, alignItems: 'flex-start' }}>
                <span className="settings-label" style={{ paddingTop: 6 }}>Tip tranziție video:</span>
                <select
                  className="select"
                  value={videoType}
                  onChange={e => { setVideoType(e.target.value); resetPreview() }}
                >
                  {VIDEO_TRANSITIONS.map(group => (
                    <optgroup key={group.group} label={'── ' + group.group + ' ──'}>
                      {group.items.map(item => (
                        <option key={item.value} value={item.value}>{item.label}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            )}

            <div className="settings-row" style={{ marginBottom: 14 }}>
              <span className="settings-label">Crossfade audio ({AUDIO_CURVES.length} tipuri):</span>
              <select className="select" value={curve} onChange={e => { setCurve(e.target.value); resetPreview() }}>
                {AUDIO_CURVES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>

            {!isVideo && (
              <div className="settings-row" style={{ marginBottom: 14 }}>
                <span className="settings-label">Aliniere pe beat:</span>
                <div className="toggle" onClick={() => setBeatAlign(!beatAlign)}>
                  <div className={`toggle-switch${beatAlign ? ' on' : ''}`}><div className="toggle-thumb" /></div>
                  <span className="toggle-label" style={{ fontSize: 12 }}>
                    {beatAlign ? 'Activ — tranziția începe pe beat' : 'Dezactivat'}
                  </span>
                </div>
              </div>
            )}

            {/* Secțiunea preview */}
            <div style={{ marginBottom: 14 }}>
              {canPreview ? (
                <button
                  className="btn btn-purple"
                  onClick={handlePreview}
                  disabled={previewLoading}
                  style={{ width: '100%', opacity: previewLoading ? 0.7 : 1 }}
                >
                  {previewLoading
                    ? '⏳ Se generează preview (câteva secunde)...'
                    : '▶ Preview tranziție — ascultă / vizualizează'}
                </button>
              ) : (
                <div style={{
                  textAlign: 'center', fontSize: 12, color: 'var(--text3)',
                  padding: '8px', background: 'var(--panel2)', borderRadius: 6
                }}>
                  Preview disponibil după ce adaugi clipurile în lista de unire
                </div>
              )}

              {previewError && (
                <div style={{
                  marginTop: 8, fontSize: 12, color: 'var(--red)',
                  padding: '8px 12px', background: 'rgba(239,68,68,0.1)',
                  borderRadius: 6, borderLeft: '3px solid var(--red)'
                }}>
                  {previewError}
                </div>
              )}

              {previewUrl && !previewLoading && (
                <div style={{
                  marginTop: 10, borderRadius: 8, overflow: 'hidden',
                  border: '2px solid var(--purple-dim)',
                  background: 'var(--panel2)'
                }}>
                  {isVideo ? (
                    <video
                      ref={playerRef}
                      src={previewUrl}
                      controls
                      style={{ width: '100%', display: 'block', maxHeight: 220 }}
                    />
                  ) : (
                    <audio
                      ref={playerRef}
                      src={previewUrl}
                      controls
                      style={{ width: '100%', display: 'block', padding: '8px 0' }}
                    />
                  )}
                  <div style={{ fontSize: 11, color: 'var(--text3)', padding: '6px 12px', textAlign: 'center' }}>
                    Preview: ultimele {isVideo ? '2s' : '3s'} din clip A + primele {isVideo ? '2s' : '3s'} din clip B
                  </div>
                </div>
              )}
            </div>

            <div style={{
              background: 'var(--panel2)', borderRadius: 'var(--radius-sm)', padding: '12px 14px',
              fontSize: 12, color: 'var(--text2)', borderLeft: '3px solid var(--purple-dim)',
              lineHeight: 1.6
            }}>
              {isVideo ? (
                <>
                  🎬 <strong style={{ color: 'var(--purple-light)' }}>{selectedVideoLabel}</strong> — durată <strong style={{ color: 'var(--cyan)' }}>{duration}s</strong>
                  <br />
                  🎵 Audio: crossfade <strong style={{ color: 'var(--cyan)' }}>{AUDIO_CURVES.find(c => c.value === curve)?.label}</strong> pe durata tranziției
                </>
              ) : (
                <>
                  🎵 Cele două clipuri se suprapun pe <strong style={{ color: 'var(--cyan)' }}>{duration} secunde</strong>
                  {' '}cu crossfade <strong style={{ color: 'var(--purple-light)' }}>{AUDIO_CURVES.find(c => c.value === curve)?.label}</strong>
                </>
              )}
            </div>
          </>
        )}

        <div className="modal-footer">
          <button className="btn" onClick={onClose}>Anulează</button>
          <button
            className="btn btn-purple"
            onClick={() => onSave({ enabled, duration, curve, videoType, beatAlign })}
          >
            ✦ Salvează tranziția
          </button>
        </div>
      </div>
    </div>
  )
}
