import React, { useEffect, useRef } from 'react'

export default function ContextMenu({ x, y, items, onClose }) {
  const ref = useRef(null)

  useEffect(() => {
    if (!ref.current) return
    const rect = ref.current.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    if (x + rect.width > vw) ref.current.style.left = (vw - rect.width - 8) + 'px'
    if (y + rect.height > vh) ref.current.style.top = (vh - rect.height - 8) + 'px'
  }, [x, y])

  const handle = (item) => {
    if (item.disabled) return
    onClose()
    item.action?.()
  }

  return (
    <div
      ref={ref}
      className="context-menu"
      style={{ left: x, top: y }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
    >
      {items.map((item, i) => {
        if (item.type === 'sep') return <div key={i} className="context-menu-sep" />
        if (item.type === 'group') return <div key={i} className="context-menu-group">{item.label}</div>
        return (
          <div
            key={i}
            className={`context-menu-item${item.danger ? ' danger' : ''}${item.disabled ? ' disabled' : ''}`}
            onClick={() => handle(item)}
            style={item.disabled ? { opacity: 0.4, cursor: 'not-allowed' } : {}}
          >
            <span className="icon">{item.icon || ''}</span>
            {item.label}
          </div>
        )
      })}
    </div>
  )
}
