import React, { useEffect } from 'react'

export default function Toast({ message, type = 'success', onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 4000)
    return () => clearTimeout(t)
  }, [onClose])

  return (
    <div className={`toast${type === 'error' ? ' error' : ''}`} onClick={onClose}>
      <span style={{ marginRight: 8 }}>{type === 'error' ? '✖' : '✔'}</span>
      {message}
    </div>
  )
}
