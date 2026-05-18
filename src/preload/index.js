import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('api', {
  // Dialoguri
  openFile: (opts) => ipcRenderer.invoke('dialog-open-file', opts),
  saveFile: (opts) => ipcRenderer.invoke('dialog-save-file', opts),
  saveProject: (data, filePath) => ipcRenderer.invoke('save-project', { projectData: data, filePath }),
  loadProject: (filePath) => ipcRenderer.invoke('load-project', { filePath }),
  dialogSaveProject: () => ipcRenderer.invoke('dialog-save-project'),
  dialogOpenProject: () => ipcRenderer.invoke('dialog-open-project'),

  // Media
  getMediaInfo: (filePath) => ipcRenderer.invoke('get-media-info', filePath),
  generateThumbnails: (filePath, count) => ipcRenderer.invoke('generate-thumbnails', { filePath, count }),
  cutMedia: (params) => ipcRenderer.invoke('cut-media', params),
  mergeMedia: (params) => ipcRenderer.invoke('merge-media', params),
  convertMedia: (params) => ipcRenderer.invoke('convert-media', params),
  extractAudio: (params) => ipcRenderer.invoke('extract-audio', params),
  muteVideo: (params) => ipcRenderer.invoke('mute-video', params),
  takeScreenshot: (params) => ipcRenderer.invoke('take-screenshot', params),
  detectBpm: (inputPath) => ipcRenderer.invoke('detect-bpm', { inputPath }),
  timeStretch: (params) => ipcRenderer.invoke('time-stretch', params),
  previewTransition: (params) => ipcRenderer.invoke('preview-transition', params),
  browseFolder: () => ipcRenderer.invoke('browse-folder'),

  // Utilitare
  openFolder: (folderPath) => ipcRenderer.invoke('open-folder', folderPath),
  fileExists: (filePath) => ipcRenderer.invoke('file-exists', filePath),
  getDefaultOutputDir: (inputPath) => ipcRenderer.invoke('get-default-output-dir', inputPath),
  getFilePathInfo: (filePath) => ipcRenderer.invoke('get-file-path-info', filePath),

  // Listeners
  onExportProgress: (cb) => {
    ipcRenderer.on('export-progress', (_, pct) => cb(pct))
    return () => ipcRenderer.removeAllListeners('export-progress')
  }
})
