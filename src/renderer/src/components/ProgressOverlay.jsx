import React from 'react'

export default function ProgressOverlay({ progress }) {
  return (
    <div className="progress-overlay">
      <div className="progress-box">
        <div className="progress-message">{progress.message}</div>
        <div className="progress-bar-wrap">
          <div className="progress-bar-fill" style={{ width: progress.percent + '%' }} />
        </div>
        <div className="progress-percent">{progress.percent}%</div>
        <div style={{ marginTop: 12, fontSize: 12, color: 'var(--text3)' }}>Te rugăm să aștepți...</div>
      </div>
    </div>
  )
}
