import https from 'https'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { createWriteStream } from 'fs'
import { pipeline } from 'stream/promises'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ffmpegDir = path.join(__dirname, '..', 'ffmpeg')

if (!fs.existsSync(ffmpegDir)) {
  fs.mkdirSync(ffmpegDir, { recursive: true })
}

// ffmpeg builds de la gyan.dev - versiune essentials pentru Windows
const FFMPEG_URL = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip'

async function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const file = createWriteStream(dest)
    const request = (u) => {
      https.get(u, (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
          file.close()
          return request(res.headers.location)
        }
        if (res.statusCode !== 200) {
          file.close()
          fs.unlink(dest, () => {})
          return reject(new Error(`HTTP ${res.statusCode}`))
        }
        const total = parseInt(res.headers['content-length'] || '0')
        let downloaded = 0
        res.on('data', (chunk) => {
          downloaded += chunk.length
          if (total > 0) {
            const pct = Math.floor((downloaded / total) * 100)
            process.stdout.write(`\rDescarcare ffmpeg: ${pct}%`)
          }
        })
        pipeline(res, file).then(() => { console.log('\nDescarcate cu succes!'); resolve() }).catch(reject)
      }).on('error', reject)
    }
    request(url)
  })
}

async function extractFFmpeg(zipPath) {
  console.log('Extrag ffmpeg.exe si ffprobe.exe...')
  const { execSync } = await import('child_process')
  const tempDir = path.join(ffmpegDir, '_temp')
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true })

  try {
    execSync(`powershell -Command "Expand-Archive -Path '${zipPath}' -DestinationPath '${tempDir}' -Force"`)

    const walk = (dir) => {
      const files = fs.readdirSync(dir, { withFileTypes: true })
      for (const f of files) {
        const full = path.join(dir, f.name)
        if (f.isDirectory()) walk(full)
        else if (f.name === 'ffmpeg.exe' || f.name === 'ffprobe.exe') {
          fs.copyFileSync(full, path.join(ffmpegDir, f.name))
          console.log(`Copiat: ${f.name}`)
        }
      }
    }
    walk(tempDir)
    fs.rmSync(tempDir, { recursive: true, force: true })
    fs.unlinkSync(zipPath)
    console.log('FFmpeg instalat cu succes in folderul ffmpeg/')
  } catch (e) {
    console.error('Eroare la extractie:', e.message)
    console.log('Incearca sa descarci manual ffmpeg.exe si ffprobe.exe de la https://ffmpeg.org/download.html')
    console.log('si pune-le in folderul: ' + ffmpegDir)
  }
}

async function main() {
  const ffmpegExe = path.join(ffmpegDir, 'ffmpeg.exe')
  const ffprobeExe = path.join(ffmpegDir, 'ffprobe.exe')

  if (fs.existsSync(ffmpegExe) && fs.existsSync(ffprobeExe)) {
    console.log('FFmpeg este deja instalat.')
    return
  }

  console.log('Descarc FFmpeg pentru Windows...')
  const zipPath = path.join(ffmpegDir, 'ffmpeg.zip')

  try {
    await downloadFile(FFMPEG_URL, zipPath)
    await extractFFmpeg(zipPath)
  } catch (e) {
    console.error('Eroare la descarcare:', e.message)
    console.log('Incearca manual: pune ffmpeg.exe si ffprobe.exe in folderul ffmpeg/')
  }
}

main()
