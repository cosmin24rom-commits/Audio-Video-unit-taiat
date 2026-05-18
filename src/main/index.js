'use strict'

const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron')
const path = require('path')
const { spawn } = require('child_process')
const fs = require('fs')
const os = require('os')

// Portabilitate: salvăm datele lângă exe, nu în AppData
app.on('will-finish-launching', function() {
  if (app.isPackaged) {
    const exeDir = path.dirname(app.getPath('exe'))
    app.setPath('userData', path.join(exeDir, 'data'))
  }
})

function getFFmpegPath() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'ffmpeg', 'ffmpeg.exe')
  return path.join(__dirname, '../../ffmpeg/ffmpeg.exe')
}

function getFFprobePath() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'ffmpeg', 'ffprobe.exe')
  return path.join(__dirname, '../../ffmpeg/ffprobe.exe')
}

function spawnFFmpeg(args, onProgress, totalDuration) {
  return new Promise((resolve, reject) => {
    const ffmpeg = getFFmpegPath()
    if (!fs.existsSync(ffmpeg)) {
      return reject(new Error('FFmpeg nu a fost găsit. Pune ffmpeg.exe în folderul resources/ffmpeg/'))
    }
    const proc = spawn(ffmpeg, args)
    let stderr = ''
    proc.stderr.on('data', (data) => {
      const chunk = data.toString()
      stderr += chunk
      if (onProgress && totalDuration) {
        const match = chunk.match(/time=(\d+):(\d+):(\d+\.?\d*)/)
        if (match) {
          const secs = parseInt(match[1]) * 3600 + parseInt(match[2]) * 60 + parseFloat(match[3])
          const pct = Math.min(99, Math.floor((secs / totalDuration) * 100))
          onProgress(pct)
        }
      }
    })
    proc.on('close', (code) => {
      if (code === 0) resolve({ success: true })
      else reject(new Error('FFmpeg eroare (cod ' + code + '): ' + stderr.slice(-500)))
    })
    proc.on('error', (e) => reject(new Error('Nu pot porni FFmpeg: ' + e.message)))
  })
}

function spawnFFprobe(args) {
  return new Promise((resolve, reject) => {
    const ffprobe = getFFprobePath()
    if (!fs.existsSync(ffprobe)) return reject(new Error('FFprobe nu a fost găsit'))
    const proc = spawn(ffprobe, args)
    let out = ''
    proc.stdout.on('data', (d) => { out += d.toString() })
    proc.on('close', (code) => {
      if (code === 0) resolve(out)
      else reject(new Error('FFprobe eroare'))
    })
    proc.on('error', (e) => reject(new Error('Nu pot porni FFprobe: ' + e.message)))
  })
}

let mainWindow = null
let previewTempDir = null

function createWindow() {
  const preloadPath = path.join(__dirname, '../preload/index.js')
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1050,
    minHeight: 700,
    webPreferences: {
      preload: preloadPath,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false
    },
    title: 'Audio-Video Cutter & Merger',
    backgroundColor: '#0d1117',
    show: false,
    frame: true
  })

  mainWindow.once('ready-to-show', function() {
    mainWindow.show()
  })

  mainWindow.on('closed', function() {
    mainWindow = null
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

app.on('ready', function() {
  createWindow()
})

app.on('window-all-closed', function() {
  app.quit()
})

// ─── IPC: Dialog deschidere fișier ────────────────────────────────────────
ipcMain.handle('dialog-open-file', async (_, opts) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: opts && opts.title ? opts.title : 'Selectează fișier',
    filters: [
      { name: 'Audio/Video', extensions: ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'ts', 'm2ts', '3gp', 'mp2', 'mp3', 'wav', 'aac', 'flac', 'ogg', 'm4a', 'wma', 'opus', 'aiff'] },
      { name: 'Video', extensions: ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'ts', 'm2ts', '3gp'] },
      { name: 'Audio', extensions: ['mp3', 'wav', 'aac', 'flac', 'ogg', 'm4a', 'wma', 'opus', 'aiff'] },
      { name: 'Toate fișierele', extensions: ['*'] }
    ],
    properties: opts && opts.multiple ? ['openFile', 'multiSelections'] : ['openFile']
  })
  return result.canceled ? null : (opts && opts.multiple ? result.filePaths : result.filePaths[0])
})

// ─── IPC: Dialog salvare fișier ────────────────────────────────────────────
ipcMain.handle('dialog-save-file', async (_, opts) => {
  const ext = (opts && opts.ext) ? opts.ext : 'mp4'
  const result = await dialog.showSaveDialog(mainWindow, {
    title: (opts && opts.title) ? opts.title : 'Salvează fișier',
    defaultPath: (opts && opts.defaultPath) ? opts.defaultPath : path.join(os.homedir(), 'output.' + ext),
    filters: [{ name: (opts && opts.filterName) ? opts.filterName : 'Fișier media', extensions: [ext] }]
  })
  return result.canceled ? null : result.filePath
})

// ─── IPC: Informații fișier ────────────────────────────────────────────────
ipcMain.handle('get-media-info', async (_, filePath) => {
  const out = await spawnFFprobe([
    '-v', 'quiet', '-print_format', 'json',
    '-show_format', '-show_streams', filePath
  ])
  const data = JSON.parse(out)
  const format = data.format || {}
  const streams = data.streams || []
  const videoStream = streams.find(function(s) { return s.codec_type === 'video' })
  const audioStream = streams.find(function(s) { return s.codec_type === 'audio' })
  const fpsCalc = function(r) {
    const p = (r || '').split('/')
    return p.length === 2 ? parseFloat(p[0]) / parseFloat(p[1]) : parseFloat(p[0]) || 0
  }

  return {
    path: filePath,
    name: path.basename(filePath),
    duration: parseFloat(format.duration || 0),
    size: parseInt(format.size || 0),
    bitrate: parseInt(format.bit_rate || 0),
    format: format.format_name,
    video: videoStream ? {
      codec: videoStream.codec_name,
      width: videoStream.width,
      height: videoStream.height,
      fps: fpsCalc(videoStream.r_frame_rate),
      bitrate: parseInt(videoStream.bit_rate || 0)
    } : null,
    audio: audioStream ? {
      codec: audioStream.codec_name,
      sampleRate: parseInt(audioStream.sample_rate || 0),
      channels: audioStream.channels,
      bitrate: parseInt(audioStream.bit_rate || 0)
    } : null,
    isVideo: !!videoStream,
    isAudio: !videoStream && !!audioStream
  }
})

// ─── IPC: Generare thumbnailuri video ──────────────────────────────────────
ipcMain.handle('generate-thumbnails', async (_, params) => {
  const filePath = params.filePath
  const count = params.count || 10
  const tmpDir = path.join(os.tmpdir(), 'avc_thumbs_' + Date.now())
  fs.mkdirSync(tmpDir, { recursive: true })

  const infoOut = await spawnFFprobe([
    '-v', 'quiet', '-print_format', 'json', '-show_format', filePath
  ])
  const duration = parseFloat(JSON.parse(infoOut).format && JSON.parse(infoOut).format.duration ? JSON.parse(infoOut).format.duration : 0)
  const interval = duration / (count + 1)
  const thumbs = []

  for (let i = 1; i <= count; i++) {
    const t = interval * i
    const outFile = path.join(tmpDir, 'thumb_' + i + '.jpg')
    try {
      await spawnFFmpeg([
        '-ss', t.toString(), '-i', filePath,
        '-vframes', '1', '-q:v', '5', '-vf', 'scale=160:-1',
        '-y', outFile
      ], null, null)
      if (fs.existsSync(outFile)) {
        const imgData = fs.readFileSync(outFile)
        thumbs.push({
          time: t,
          dataUrl: 'data:image/jpeg;base64,' + imgData.toString('base64')
        })
      }
    } catch (_) {}
  }
  fs.rmSync(tmpDir, { recursive: true, force: true })
  return thumbs
})

// ─── IPC: Tăiere media ─────────────────────────────────────────────────────
ipcMain.handle('cut-media', async (event, params) => {
  const { inputPath, outputPath, startTime, endTime, lossless, quality, resolution, fadeIn, fadeOut } = params
  const duration = endTime - startTime

  if (lossless) {
    await spawnFFmpeg([
      '-y', '-ss', startTime.toString(), '-to', endTime.toString(),
      '-i', inputPath, '-c', 'copy', outputPath
    ], function(pct) { event.sender.send('export-progress', pct) }, duration)
    return { success: true }
  }

  const isVideo = /\.(mp4|avi|mkv|mov|wmv|flv|webm|ts|m2ts|3gp)$/i.test(inputPath)
  const crfMap = { lossless: 0, high: 18, medium: 23, low: 28 }
  const crf = crfMap[quality] || 23

  const args = ['-y', '-ss', startTime.toString(), '-to', endTime.toString(), '-i', inputPath]
  const videoFilters = []
  const audioFilters = []

  if (isVideo && resolution && resolution !== 'original') {
    const resMap = { '1080p': '1920:-2', '720p': '1280:-2', '480p': '854:-2' }
    if (resMap[resolution]) videoFilters.push('scale=' + resMap[resolution])
  }

  if (fadeIn > 0) {
    if (isVideo) videoFilters.push('fade=t=in:st=0:d=' + fadeIn)
    audioFilters.push('afade=t=in:st=0:d=' + fadeIn)
  }
  if (fadeOut > 0) {
    if (isVideo) videoFilters.push('fade=t=out:st=' + (duration - fadeOut) + ':d=' + fadeOut)
    audioFilters.push('afade=t=out:st=' + (duration - fadeOut) + ':d=' + fadeOut)
  }

  if (isVideo) {
    if (videoFilters.length > 0) args.push('-vf', videoFilters.join(','))
    args.push('-crf', crf.toString(), '-preset', 'medium')
  } else {
    args.push('-vn')
  }

  if (audioFilters.length > 0) args.push('-af', audioFilters.join(','))
  args.push(outputPath)

  await spawnFFmpeg(args, function(pct) { event.sender.send('export-progress', pct) }, duration)
  return { success: true }
})

// ─── IPC: Unire media cu tranziții ─────────────────────────────────────────
ipcMain.handle('merge-media', async (event, params) => {
  const { clips, outputPath, globalNormalize, globalFadeIn, globalFadeOut, transitions } = params
  if (!clips || clips.length === 0) throw new Error('Niciun clip selectat')

  const isVideoRegex = /\.(mp4|avi|mkv|mov|wmv|flv|webm|ts|m2ts|3gp)$/i
  const isVideo = clips.some(function(c) { return c.isVideo !== undefined ? c.isVideo : isVideoRegex.test(c.path) })
  const tempDir = path.join(os.tmpdir(), 'avc_merge_' + Date.now())
  fs.mkdirSync(tempDir, { recursive: true })

  try {
    const processedPaths = []
    const clipDurations = []
    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i]
      const clipIsVideo = clip.isVideo !== undefined ? clip.isVideo : isVideoRegex.test(clip.path)
      const clipHasAudio = clip.hasAudio !== undefined ? clip.hasAudio : true
      const ext = isVideo ? '.mp4' : '.wav'
      const tempOut = path.join(tempDir, 'clip_' + i + ext)
      const audioFilters = []

      if (clip.volume !== undefined && clip.volume !== 1.0) {
        audioFilters.push('volume=' + clip.volume)
      }
      if (globalNormalize && clipHasAudio) {
        audioFilters.push('loudnorm=I=-16:TP=-1.5:LRA=11')
      }
      if (i === 0 && globalFadeIn > 0 && clipHasAudio) {
        audioFilters.push('afade=t=in:st=0:d=' + globalFadeIn)
      }

      if (isVideo) {
        if (clipIsVideo) {
          const args = ['-y', '-i', clip.path]
          if (audioFilters.length > 0 && clipHasAudio) args.push('-af', audioFilters.join(','))
          if (clipHasAudio) {
            args.push('-c:v', 'libx264', '-crf', '18', '-preset', 'fast', '-c:a', 'aac', '-b:a', '192k')
          } else {
            args.push('-c:v', 'libx264', '-crf', '18', '-preset', 'fast', '-an')
          }
          args.push(tempOut)
          await spawnFFmpeg(args, null, null)
        } else {
          // clip audio în playlist video — convertim la mp4 cu video negru
          const args = ['-y', '-f', 'lavfi', '-i', 'color=c=black:size=1280x720:rate=25']
          args.push('-i', clip.path)
          if (audioFilters.length > 0) args.push('-af', audioFilters.join(','))
          args.push('-c:v', 'libx264', '-crf', '18', '-preset', 'fast', '-c:a', 'aac', '-b:a', '192k')
          args.push('-shortest', tempOut)
          await spawnFFmpeg(args, null, null)
        }
      } else {
        const args = ['-y', '-i', clip.path]
        if (audioFilters.length > 0) args.push('-af', audioFilters.join(','))
        args.push('-ar', '44100', '-ac', '2', tempOut)
        await spawnFFmpeg(args, null, null)
      }
      processedPaths.push(tempOut)

      const durInfo = await spawnFFprobe(['-v', 'quiet', '-print_format', 'json', '-show_format', tempOut])
      clipDurations.push(parseFloat(JSON.parse(durInfo).format.duration || 0))
      event.sender.send('export-progress', Math.floor((i / clips.length) * 40))
    }

    if (!isVideo && processedPaths.length > 1) {
      let currentInput = processedPaths[0]
      for (let i = 0; i < processedPaths.length - 1; i++) {
        const nextInput = processedPaths[i + 1]
        const transKey = i + '-' + (i + 1)
        const trans = (transitions && transitions[transKey]) ? transitions[transKey] : {}
        const rawDuration = trans.duration !== undefined ? trans.duration : 2
        const crossfadeDuration = Math.min(rawDuration, clipDurations[i] * 0.9, clipDurations[i + 1] * 0.9)
        const useCrossfade = trans.enabled !== false && crossfadeDuration > 0.05

        const tempOut = path.join(tempDir, 'merged_' + i + '.wav')
        if (useCrossfade) {
          const curve = trans.curve || 'tri'
          await spawnFFmpeg([
            '-y', '-i', currentInput, '-i', nextInput,
            '-filter_complex', '[0][1]acrossfade=d=' + crossfadeDuration + ':c1=' + curve + ':c2=' + curve,
            tempOut
          ], null, null)
        } else {
          const listFile = path.join(tempDir, 'list_' + i + '.txt')
          fs.writeFileSync(listFile, "file '" + currentInput.replace(/\\/g, '/') + "'\nfile '" + nextInput.replace(/\\/g, '/') + "'")
          await spawnFFmpeg([
            '-y', '-f', 'concat', '-safe', '0', '-i', listFile,
            '-c', 'copy', tempOut
          ], null, null)
        }
        currentInput = tempOut
        event.sender.send('export-progress', 40 + Math.floor((i / (processedPaths.length - 1)) * 40))
      }

      if (globalFadeOut > 0) {
        const infoOut = await spawnFFprobe(['-v', 'quiet', '-print_format', 'json', '-show_format', currentInput])
        const dur = parseFloat(JSON.parse(infoOut).format && JSON.parse(infoOut).format.duration ? JSON.parse(infoOut).format.duration : 0)
        const tempFinal = path.join(tempDir, 'final_fade.wav')
        await spawnFFmpeg([
          '-y', '-i', currentInput,
          '-af', 'afade=t=out:st=' + (dur - globalFadeOut) + ':d=' + globalFadeOut,
          tempFinal
        ], null, null)
        currentInput = tempFinal
      }

      await spawnFFmpeg(['-y', '-i', currentInput, outputPath], function(pct) { event.sender.send('export-progress', 85 + Math.floor(pct / 7)) }, null)
    } else if (isVideo) {
      // Construim lista de tranziții
      const transList = []
      for (let i = 0; i < processedPaths.length - 1; i++) {
        const transKey = i + '-' + (i + 1)
        const trans = (transitions && transitions[transKey]) ? transitions[transKey] : {}
        const enabled = trans.enabled !== false
        const dur = Math.min(trans.duration !== undefined ? parseFloat(trans.duration) : 1, clipDurations[i] * 0.9, clipDurations[i + 1] * 0.9)
        transList.push({
          enabled: enabled && dur > 0,
          duration: Math.max(0.04, dur),
          videoType: trans.videoType || 'fade',
          audioCurve: trans.curve || 'tri'
        })
      }

      const anyTransition = transList.some(function(t) { return t.enabled })

      if (anyTransition && processedPaths.length > 1) {
        // Lanț de filtre xfade (video) + acrossfade (audio)
        const inputArgs = []
        processedPaths.forEach(function(p) { inputArgs.push('-i', p) })

        const filterParts = []
        let prevVLabel = '[0:v]'
        let prevALabel = '[0:a]'
        let timeOffset = clipDurations[0]

        for (let i = 0; i < processedPaths.length - 1; i++) {
          const t = transList[i]
          const isLast = i === processedPaths.length - 2
          const vOut = isLast ? '[vout]' : '[v' + i + ']'
          const aOut = isLast ? '[aout]' : '[a' + i + ']'

          if (t.enabled) {
            const xOffset = Math.max(0, timeOffset - t.duration).toFixed(3)
            filterParts.push(prevVLabel + '[' + (i + 1) + ':v]xfade=transition=' + t.videoType + ':duration=' + t.duration + ':offset=' + xOffset + vOut)
            filterParts.push(prevALabel + '[' + (i + 1) + ':a]acrossfade=d=' + t.duration + ':c1=' + t.audioCurve + ':c2=' + t.audioCurve + aOut)
            timeOffset = parseFloat(xOffset) + clipDurations[i + 1]
          } else {
            const xOffset = timeOffset.toFixed(3)
            filterParts.push(prevVLabel + '[' + (i + 1) + ':v]xfade=transition=fade:duration=0.04:offset=' + xOffset + vOut)
            filterParts.push(prevALabel + '[' + (i + 1) + ':a]acrossfade=d=0.04:c1=tri:c2=tri' + aOut)
            timeOffset += clipDurations[i + 1] - 0.04
          }

          prevVLabel = vOut
          prevALabel = aOut
        }

        await spawnFFmpeg(
          ['-y'].concat(inputArgs).concat([
            '-filter_complex', filterParts.join(';'),
            '-map', '[vout]', '-map', '[aout]',
            '-crf', '18', '-preset', 'medium', outputPath
          ]),
          function(pct) { event.sender.send('export-progress', 40 + Math.floor(pct * 0.6)) }, null
        )
      } else {
        // Fără tranziții — concat simplu
        const inputArgs = []
        processedPaths.forEach(function(p) { inputArgs.push('-i', p) })
        const filterConcat = processedPaths.map(function(_, i) { return '[' + i + ':v][' + i + ':a]' }).join('')
        await spawnFFmpeg(
          ['-y'].concat(inputArgs).concat([
            '-filter_complex', filterConcat + 'concat=n=' + processedPaths.length + ':v=1:a=1[v][a]',
            '-map', '[v]', '-map', '[a]',
            '-crf', '18', '-preset', 'medium', outputPath
          ]),
          function(pct) { event.sender.send('export-progress', 40 + Math.floor(pct * 0.6)) }, null
        )
      }
    } else {
      await spawnFFmpeg(['-y', '-i', processedPaths[0], outputPath], null, null)
    }

    event.sender.send('export-progress', 100)
    return { success: true }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true })
  }
})

// ─── IPC: Conversie format ─────────────────────────────────────────────────
ipcMain.handle('convert-media', async (event, params) => {
  const { inputPath, outputPath, quality, resolution } = params
  const isVideo = /\.(mp4|avi|mkv|mov|wmv|flv|webm|ts|m2ts|3gp)$/i.test(inputPath)
  const crfMap = { lossless: 0, high: 18, medium: 23, low: 28 }
  const infoOut = await spawnFFprobe(['-v', 'quiet', '-print_format', 'json', '-show_format', inputPath])
  const duration = parseFloat(JSON.parse(infoOut).format && JSON.parse(infoOut).format.duration ? JSON.parse(infoOut).format.duration : 0)

  const args = ['-y', '-i', inputPath]
  if (isVideo) {
    if (resolution && resolution !== 'original') {
      const resMap = { '1080p': '1920:-2', '720p': '1280:-2', '480p': '854:-2' }
      if (resMap[resolution]) args.push('-vf', 'scale=' + resMap[resolution])
    }
    args.push('-crf', (crfMap[quality] || 23).toString(), '-preset', 'medium')
  }
  args.push(outputPath)
  await spawnFFmpeg(args, function(pct) { event.sender.send('export-progress', pct) }, duration)
  return { success: true }
})

// ─── IPC: Extragere audio ──────────────────────────────────────────────────
ipcMain.handle('extract-audio', async (event, params) => {
  const { inputPath, outputPath } = params
  const infoOut = await spawnFFprobe(['-v', 'quiet', '-print_format', 'json', '-show_format', inputPath])
  const duration = parseFloat(JSON.parse(infoOut).format && JSON.parse(infoOut).format.duration ? JSON.parse(infoOut).format.duration : 0)
  await spawnFFmpeg([
    '-y', '-i', inputPath, '-vn', '-acodec', 'libmp3lame', '-q:a', '2', outputPath
  ], function(pct) { event.sender.send('export-progress', pct) }, duration)
  return { success: true }
})

// ─── IPC: Mute video ───────────────────────────────────────────────────────
ipcMain.handle('mute-video', async (event, params) => {
  const { inputPath, outputPath } = params
  const infoOut = await spawnFFprobe(['-v', 'quiet', '-print_format', 'json', '-show_format', inputPath])
  const duration = parseFloat(JSON.parse(infoOut).format && JSON.parse(infoOut).format.duration ? JSON.parse(infoOut).format.duration : 0)
  await spawnFFmpeg([
    '-y', '-i', inputPath, '-c:v', 'copy', '-an', outputPath
  ], function(pct) { event.sender.send('export-progress', pct) }, duration)
  return { success: true }
})

// ─── IPC: Screenshot din video ─────────────────────────────────────────────
ipcMain.handle('take-screenshot', async (_, params) => {
  const { inputPath, timeSeconds, outputPath } = params
  await spawnFFmpeg([
    '-y', '-ss', timeSeconds.toString(), '-i', inputPath,
    '-vframes', '1', '-q:v', '2', outputPath
  ], null, null)
  return { success: true, outputPath: outputPath }
})

// ─── IPC: Detectare BPM ────────────────────────────────────────────────────
ipcMain.handle('detect-bpm', async (_, params) => {
  const inputPath = params.inputPath
  const tempWav = path.join(os.tmpdir(), 'bpm_detect_' + Date.now() + '.wav')
  try {
    await spawnFFmpeg([
      '-y', '-i', inputPath,
      '-t', '60',
      '-ar', '8000', '-ac', '1',
      '-acodec', 'pcm_s16le',
      tempWav
    ], null, null)

    const buffer = fs.readFileSync(tempWav)
    const headerSize = 44
    const samples = []
    for (let i = headerSize; i < buffer.length - 1; i += 2) {
      samples.push(buffer.readInt16LE(i) / 32768.0)
    }

    const sampleRate = 8000
    const windowSize = Math.floor(sampleRate / 10)
    const energies = []
    for (let i = 0; i < samples.length - windowSize; i += windowSize) {
      let energy = 0
      for (let j = 0; j < windowSize; j++) energy += samples[i + j] * samples[i + j]
      energies.push(Math.sqrt(energy / windowSize))
    }

    const avgEnergy = energies.reduce(function(a, b) { return a + b }, 0) / energies.length
    const peaks = []
    for (let i = 1; i < energies.length - 1; i++) {
      if (energies[i] > avgEnergy * 1.5 && energies[i] > energies[i - 1] && energies[i] > energies[i + 1]) {
        peaks.push(i * 0.1)
      }
    }

    if (peaks.length < 2) return { bpm: 0 }

    const intervals = []
    for (let i = 1; i < Math.min(peaks.length, 20); i++) {
      intervals.push(peaks[i] - peaks[i - 1])
    }
    const avgInterval = intervals.reduce(function(a, b) { return a + b }, 0) / intervals.length
    const bpm = Math.round(60 / avgInterval)
    const clampedBpm = Math.max(60, Math.min(200, bpm))
    return { bpm: clampedBpm }
  } catch (e) {
    return { bpm: 0, error: e.message }
  } finally {
    if (fs.existsSync(tempWav)) fs.unlinkSync(tempWav)
  }
})

// ─── IPC: Time stretch ─────────────────────────────────────────────────────
ipcMain.handle('time-stretch', async (event, params) => {
  const { inputPath, outputPath, tempoFactor } = params
  const clampedFactor = Math.max(0.5, Math.min(2.0, tempoFactor))
  const infoOut = await spawnFFprobe(['-v', 'quiet', '-print_format', 'json', '-show_format', inputPath])
  const duration = parseFloat(JSON.parse(infoOut).format && JSON.parse(infoOut).format.duration ? JSON.parse(infoOut).format.duration : 0)
  await spawnFFmpeg([
    '-y', '-i', inputPath,
    '-filter:a', 'atempo=' + clampedFactor,
    outputPath
  ], function(pct) { event.sender.send('export-progress', pct) }, duration / clampedFactor)
  return { success: true }
})

// ─── IPC: Proiect ──────────────────────────────────────────────────────────
ipcMain.handle('save-project', async (_, params) => {
  fs.writeFileSync(params.filePath, JSON.stringify(params.projectData, null, 2), 'utf-8')
  return { success: true }
})

ipcMain.handle('load-project', async (_, params) => {
  const data = fs.readFileSync(params.filePath, 'utf-8')
  return JSON.parse(data)
})

ipcMain.handle('dialog-save-project', async () => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Salvează proiect',
    defaultPath: path.join(os.homedir(), 'proiect.avc'),
    filters: [{ name: 'Proiect AVC', extensions: ['avc'] }]
  })
  return result.canceled ? null : result.filePath
})

ipcMain.handle('dialog-open-project', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Deschide proiect',
    filters: [{ name: 'Proiect AVC', extensions: ['avc'] }],
    properties: ['openFile']
  })
  return result.canceled ? null : result.filePaths[0]
})

// ─── IPC: Preview tranziție ───────────────────────────────────────────────
ipcMain.handle('preview-transition', async (_, params) => {
  const { clipAPath, clipBPath, duration, curve, videoType, isVideo } = params

  if (previewTempDir && fs.existsSync(previewTempDir)) {
    try { fs.rmSync(previewTempDir, { recursive: true, force: true }) } catch (_e) {}
  }
  const tempDir = path.join(os.tmpdir(), 'avc_preview_' + Date.now())
  fs.mkdirSync(tempDir, { recursive: true })
  previewTempDir = tempDir

  try {
    const durA_raw = await spawnFFprobe(['-v', 'quiet', '-print_format', 'json', '-show_format', clipAPath])
    const durA = parseFloat(JSON.parse(durA_raw).format.duration || 0)

    const transDur = Math.min(duration, 2)
    const segDur = Math.min(transDur + 1.5, Math.min(durA, 4))
    const startA = Math.max(0, durA - segDur)

    if (isVideo) {
      const segA = path.join(tempDir, 'seg_a.mp4')
      const segB = path.join(tempDir, 'seg_b.mp4')

      await spawnFFmpeg([
        '-y', '-ss', startA.toFixed(3), '-t', segDur.toFixed(3), '-i', clipAPath,
        '-vf', 'scale=640:-2', '-c:v', 'libx264', '-crf', '28', '-preset', 'ultrafast',
        '-c:a', 'aac', '-b:a', '96k', '-y', segA
      ], null, null)

      await spawnFFmpeg([
        '-y', '-t', segDur.toFixed(3), '-i', clipBPath,
        '-vf', 'scale=640:-2', '-c:v', 'libx264', '-crf', '28', '-preset', 'ultrafast',
        '-c:a', 'aac', '-b:a', '96k', '-y', segB
      ], null, null)

      const durSegA_raw = await spawnFFprobe(['-v', 'quiet', '-print_format', 'json', '-show_format', segA])
      const durSegA = parseFloat(JSON.parse(durSegA_raw).format.duration || segDur)
      const clampedDur = Math.min(transDur, durSegA * 0.9)
      const xOffset = Math.max(0, durSegA - clampedDur).toFixed(3)

      const previewOut = path.join(tempDir, 'preview.mp4')
      await spawnFFmpeg([
        '-y', '-i', segA, '-i', segB,
        '-filter_complex',
        '[0:v][1:v]xfade=transition=' + videoType + ':duration=' + clampedDur + ':offset=' + xOffset + '[vout];' +
        '[0:a][1:a]acrossfade=d=' + clampedDur + ':c1=' + curve + ':c2=' + curve + '[aout]',
        '-map', '[vout]', '-map', '[aout]',
        '-c:v', 'libx264', '-crf', '28', '-preset', 'ultrafast',
        '-y', previewOut
      ], null, null)

      return { filePath: previewOut }
    } else {
      const segA = path.join(tempDir, 'seg_a.wav')
      const segB = path.join(tempDir, 'seg_b.wav')

      await spawnFFmpeg([
        '-y', '-ss', startA.toFixed(3), '-t', segDur.toFixed(3), '-i', clipAPath,
        '-ar', '44100', '-ac', '2', '-y', segA
      ], null, null)

      await spawnFFmpeg([
        '-y', '-t', segDur.toFixed(3), '-i', clipBPath,
        '-ar', '44100', '-ac', '2', '-y', segB
      ], null, null)

      const clampedDur = Math.min(transDur, segDur * 0.9)
      const previewOut = path.join(tempDir, 'preview.mp3')
      await spawnFFmpeg([
        '-y', '-i', segA, '-i', segB,
        '-filter_complex', '[0][1]acrossfade=d=' + clampedDur + ':c1=' + curve + ':c2=' + curve,
        '-y', previewOut
      ], null, null)

      return { filePath: previewOut }
    }
  } catch (e) {
    try { fs.rmSync(tempDir, { recursive: true, force: true }) } catch (_e) {}
    previewTempDir = null
    throw e
  }
})

// ─── IPC: Browse folder ────────────────────────────────────────────────────
ipcMain.handle('browse-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Selectează folderul de salvare implicit',
    properties: ['openDirectory', 'createDirectory']
  })
  return result.canceled ? null : result.filePaths[0]
})

// ─── IPC: Utilitare ────────────────────────────────────────────────────────
ipcMain.handle('open-folder', async (_, folderPath) => {
  shell.openPath(folderPath)
  return { success: true }
})

ipcMain.handle('file-exists', async (_, filePath) => {
  return fs.existsSync(filePath)
})

ipcMain.handle('get-default-output-dir', async (_, inputPath) => {
  return inputPath ? path.dirname(inputPath) : os.homedir()
})

ipcMain.handle('get-file-path-info', async (_, filePath) => {
  return {
    dir: path.dirname(filePath),
    name: path.basename(filePath, path.extname(filePath)),
    ext: path.extname(filePath),
    base: path.basename(filePath)
  }
})
