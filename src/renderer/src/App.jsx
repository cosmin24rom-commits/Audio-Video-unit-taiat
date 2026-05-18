import React, { useState, useCallback, useEffect, useRef } from 'react'
import TabTaiere from './components/TabTaiere'
import TabUnire from './components/TabUnire'
import TabConversie from './components/TabConversie'
import ContextMenu from './components/ContextMenu'
import ProgressOverlay from './components/ProgressOverlay'

export const AppContext = React.createContext(null)

export default function App() {
  const [activeTab, setActiveTab] = useState('taiere')
  const [progress, setProgress] = useState(null)
  const [contextMenu, setContextMenu] = useState(null)
  const [recentFiles, setRecentFiles] = useState(() => {
    try { return JSON.parse(localStorage.getItem('recentFiles') || '[]') } catch { return [] }
  })
  const [defaultSaveDir, setDefaultSaveDirRaw] = useState(() => localStorage.getItem('defaultSaveDir') || '')

  const setDefaultSaveDir = (dir) => {
    if (dir) localStorage.setItem('defaultSaveDir', dir)
    else localStorage.removeItem('defaultSaveDir')
    setDefaultSaveDirRaw(dir || '')
  }

  useEffect(() => {
    const cleanup = window.api.onExportProgress((pct) => {
      setProgress(prev => prev ? { ...prev, percent: pct } : null)
    })
    return cleanup
  }, [])

  useEffect(() => {
    localStorage.setItem('recentFiles', JSON.stringify(recentFiles))
  }, [recentFiles])

  const addRecentFile = useCallback((filePath, name) => {
    setRecentFiles(prev => {
      const filtered = prev.filter(f => f.path !== filePath)
      return [{ path: filePath, name }, ...filtered].slice(0, 10)
    })
  }, [])

  const showProgress = useCallback((message) => {
    setProgress({ percent: 0, message, active: true })
  }, [])

  const hideProgress = useCallback(() => {
    setProgress(null)
  }, [])

  const showContextMenu = useCallback((e, items) => {
    e.preventDefault()
    e.stopPropagation()
    setContextMenu({ x: e.clientX, y: e.clientY, items })
  }, [])

  const hideContextMenu = useCallback(() => {
    setContextMenu(null)
  }, [])

  useEffect(() => {
    const handler = () => hideContextMenu()
    window.addEventListener('click', handler)
    window.addEventListener('contextmenu', handler)
    return () => {
      window.removeEventListener('click', handler)
      window.removeEventListener('contextmenu', handler)
    }
  }, [hideContextMenu])

  const contextValue = {
    activeTab, setActiveTab,
    progress, showProgress, hideProgress,
    contextMenu, showContextMenu, hideContextMenu,
    recentFiles, addRecentFile,
    defaultSaveDir, setDefaultSaveDir
  }

  return (
    <AppContext.Provider value={contextValue}>
      <div className="app" onContextMenu={(e) => e.preventDefault()}>
        <header className="app-header">
          <div className="app-logo">
            <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
              <circle cx="14" cy="14" r="13" stroke="#58a6ff" strokeWidth="2"/>
              <polygon points="11,9 21,14 11,19" fill="#58a6ff"/>
              <line x1="6" y1="9" x2="6" y2="19" stroke="#3fb950" strokeWidth="2" strokeLinecap="round"/>
              <line x1="9" y1="9" x2="9" y2="19" stroke="#3fb950" strokeWidth="2" strokeLinecap="round"/>
            </svg>
            <span className="app-title">Audio-Video Cutter & Merger</span>
          </div>
          <nav className="app-tabs">
            <button
              data-tab="taiere"
              className={`tab-btn ${activeTab === 'taiere' ? 'active' : ''}`}
              onClick={() => setActiveTab('taiere')}
            >
              ✂ TAIE
            </button>
            <button
              data-tab="unire"
              className={`tab-btn ${activeTab === 'unire' ? 'active' : ''}`}
              onClick={() => setActiveTab('unire')}
            >
              ⊞ UNEȘTE
            </button>
            <button
              data-tab="conversie"
              className={`tab-btn ${activeTab === 'conversie' ? 'active' : ''}`}
              onClick={() => setActiveTab('conversie')}
            >
              ✦ EXTRA
            </button>
          </nav>
          <div className="app-version">v1.0</div>
        </header>

        <main className="app-main">
          {activeTab === 'taiere' && <TabTaiere />}
          {activeTab === 'unire' && <TabUnire />}
          {activeTab === 'conversie' && <TabConversie />}
        </main>

        {contextMenu && (
          <ContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            items={contextMenu.items}
            onClose={hideContextMenu}
          />
        )}

        {progress && <ProgressOverlay progress={progress} />}
      </div>
    </AppContext.Provider>
  )
}
