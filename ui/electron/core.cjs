const fs = require('fs')
const os = require('os')
const path = require('path')
const https = require('https')
const { spawn } = require('child_process')

const APP_NAME = 'RBX Helper'
const APP_VERSION = '1.0.0'
const ROBLOX_DOWNLOAD_URL = 'https://setup.rbxcdn.com/RobloxPlayerInstaller.exe'

function appConfigDir() {
  const base = process.env.APPDATA || path.join(os.homedir(), '.local', 'share')
  const dir = path.join(base, 'RBXHelper')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

function appLogDir() {
  const dir = path.join(appConfigDir(), 'logs')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

const MARKS = { info: '[i]', ok: '[+]', warn: '[!]', error: '[X]' }

function renderLine(line) {
  return `${MARKS[line.level] || '[i]'} ${line.text}`
}

function todayStamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return {
    date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    day: `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`,
    time: `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`,
  }
}

class Logger {
  constructor() {
    this.lines = []
    this.filePath = null
    this.listeners = []
  }

  onLine(fn) {
    this.listeners.push(fn)
    return () => {
      this.listeners = this.listeners.filter((f) => f !== fn)
    }
  }

  add(level, text) {
    const line = { level, text, mark: MARKS[level] || '[i]' }
    this.lines.push(line)
    try {
      const stamp = todayStamp()
      if (!this.filePath) {
        this.filePath = path.join(appLogDir(), `launch_${stamp.day}.log`)
      }
      fs.appendFileSync(this.filePath, `${stamp.date} ${stamp.time} ${renderLine(line)}\n`, 'utf8')
    } catch {
      // лог не должен ломать запуск
    }
    for (const fn of this.listeners) {
      try {
        fn(line)
      } catch {
        // ignore
      }
    }
    return line
  }

  info(text) {
    return this.add('info', text)
  }
  ok(text) {
    return this.add('ok', text)
  }
  warn(text) {
    return this.add('warn', text)
  }
  error(text) {
    return this.add('error', text)
  }
  close() {
    this.filePath = null
  }
  text() {
    return this.lines.map(renderLine).join('\n')
  }
}

function collectPcInfo() {
  const cpus = os.cpus() || []
  const cores = cpus.length || 1
  const ramGb = Math.round((os.totalmem() / 1024 ** 3) * 10) / 10
  const cpuName = cpus[0] && cpus[0].model ? cpus[0].model.trim() : ''
  const osName = process.platform === 'win32' ? 'Windows' : process.platform
  const details = []
  if (process.platform !== 'win32') {
    details.push('Запущено не на Windows: данные о ПК ограничены, оптимизация Windows не применяется.')
  }
  details.push(`Ядер CPU: ${cores}`)
  if (ramGb) details.push(`Оперативная память: ${ramGb} ГБ`)
  return {
    osName,
    osRelease: os.release(),
    ramGb,
    cpuName,
    cores,
    isOldPc: cores <= 4 || (ramGb > 0 && ramGb < 6),
    details,
  }
}

function fastFlagsPath(playerPath) {
  return path.join(path.dirname(playerPath), 'ClientSettings', 'ClientAppSettings.json')
}

function applyFastFlags(playerPath, values) {
  const target = fastFlagsPath(playerPath)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  let current = {}
  try {
    if (fs.existsSync(target)) {
      current = JSON.parse(fs.readFileSync(target, 'utf8'))
      if (!current || typeof current !== 'object' || Array.isArray(current)) current = {}
    }
  } catch {
    current = {}
  }
  const merged = { ...current, ...values }
  fs.writeFileSync(target, JSON.stringify(merged, null, 2), 'utf8')
  return target
}

function clearFastFlags(playerPath) {
  const target = fastFlagsPath(playerPath)
  try {
    if (fs.existsSync(target)) fs.unlinkSync(target)
  } catch {
    // ignore
  }
}

function profileFastFlags(profile) {
  const base = {
    FFlagDebugGraphicsPreferD3D11: 'True',
    DFIntTaskSchedulerTargetFps: 60,
    FIntRenderShadowIntensity: 0,
  }
  if (profile === 'old') {
    return {
      ...base,
      FFlagDebugGraphicsDisableDirect3D11: 'True',
      FFlagDebugGraphicsPreferD3D11: 'False',
      DFIntTaskSchedulerTargetFps: 45,
      FIntRenderShadowmapBias: 75,
      DFIntDebugFRMQualityLevelOverride: 1,
      DFFlagDebugRenderForceTechnologyVoxel: 'True',
      FFlagFastGPULightCulling3: 'True',
      FFlagDisableNewIGMinDUA: 'True',
    }
  }
  if (profile === 'balanced') {
    return { ...base, DFIntTaskSchedulerTargetFps: 60, DFIntDebugFRMQualityLevelOverride: 3 }
  }
  if (profile === 'new') {
    return { ...base, DFIntTaskSchedulerTargetFps: 120, FFlagDebugGraphicsPreferD3D11: 'True' }
  }
  return base
}

function programFilesDirs() {
  const dirs = []
  for (const key of ['PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA']) {
    const val = process.env[key]
    if (val) dirs.push(val)
  }
  const extra = process.env.RBX_ROBLOX_DIRS
  if (extra) {
    for (const item of extra.split(path.delimiter)) {
      if (item.trim()) dirs.push(item.trim())
    }
  }
  if (process.platform === 'win32') {
    dirs.push('C:\\Program Files (x86)', 'C:\\Program Files')
  }
  return [...new Set(dirs)]
}

function findRobloxInstalls() {
  const found = new Map()
  for (const base of programFilesDirs()) {
    const versions = path.join(base, 'Roblox', 'Versions')
    let entries = []
    try {
      if (!fs.statSync(versions).isDirectory()) continue
      entries = fs.readdirSync(versions, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      const versionDir = path.join(versions, entry.name)
      const playerPath = path.join(versionDir, 'RobloxPlayerBeta.exe')
      try {
        if (fs.statSync(playerPath).isFile()) {
          found.set(playerPath, {
            playerPath,
            versionDir,
            versionLabel: entry.name.replace(/^Versions[\\/]/, ''),
          })
        }
      } catch {
        // not a Roblox version folder
      }
    }
  }
  return [...found.values()].sort((a, b) => a.playerPath.localeCompare(b.playerPath))
}

function findBootstrapper() {
  const names = ['RobloxPlayerInstaller.exe', 'RobloxStudioLauncherBeta.exe']
  for (const base of programFilesDirs()) {
    for (const name of names) {
      for (const candidate of [
        path.join(base, 'Roblox', 'Versions', name),
        path.join(base, 'Roblox', name),
      ]) {
        try {
          if (fs.statSync(candidate).isFile()) return candidate
        } catch {
          // continue
        }
      }
    }
  }
  const downloads = path.join(os.homedir(), 'Downloads')
  try {
    const matches = fs
      .readdirSync(downloads)
      .filter((name) => /^RobloxPlayerInstaller.*\.exe$/i.test(name))
      .sort()
      .reverse()
    if (matches.length) return path.join(downloads, matches[0])
  } catch {
    // no Downloads folder
  }
  return null
}

function robloxDownloadUrl() {
  return ROBLOX_DOWNLOAD_URL
}

function downloadFile(url, dest, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) {
      reject(new Error('Слишком много перенаправлений при скачивании'))
      return
    }
    const req = https.get(
      url,
      { headers: { 'User-Agent': `${APP_NAME}/${APP_VERSION}` }, timeout: 120000 },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume()
          const next = new URL(res.headers.location, url).toString()
          downloadFile(next, dest, redirects + 1).then(resolve, reject)
          return
        }
        if (res.statusCode !== 200) {
          res.resume()
          reject(new Error(`HTTP ${res.statusCode}`))
          return
        }
        const out = fs.createWriteStream(dest)
        res.pipe(out)
        out.on('finish', () => out.close(() => resolve(dest)))
        out.on('error', (err) => {
          res.destroy()
          reject(err)
        })
        res.on('error', reject)
      },
    )
    req.on('timeout', () => {
      req.destroy(new Error('Таймаут скачивания'))
    })
    req.on('error', reject)
  })
}

async function downloadRobloxInstaller(destDir) {
  const dir = destDir || path.join(os.tmpdir(), 'RBXHelper')
  fs.mkdirSync(dir, { recursive: true })
  const dest = path.join(dir, 'RobloxPlayerInstaller.exe')
  await downloadFile(ROBLOX_DOWNLOAD_URL, dest)
  const stat = fs.statSync(dest)
  if (!stat.isFile() || stat.size < 1024) {
    throw new Error('Файл установщика скачался пустым или слишком маленьким')
  }
  return dest
}

function runInstaller(installerPath, logger) {
  if (logger) logger.info(`Запуск установщика: ${installerPath}`)
  if (process.platform !== 'win32') {
    if (logger) logger.warn('Установщик .exe запускается только на Windows.')
    return false
  }
  const child = spawn(installerPath, ['/install'], { detached: true, stdio: 'ignore' })
  child.unref()
  return true
}

function launchRoblox(install, placeUrl, logger) {
  const args = placeUrl ? [placeUrl] : []
  const child = spawn(install.playerPath, args, {
    cwd: path.dirname(install.playerPath),
    detached: true,
    stdio: 'ignore',
  })
  child.unref()
  if (logger) logger.ok(`Roblox запущен: ${install.versionLabel} (PID ${child.pid})`)
  return { pid: child.pid, proc: child }
}

module.exports = {
  APP_NAME,
  APP_VERSION,
  ROBLOX_DOWNLOAD_URL,
  appConfigDir,
  appLogDir,
  Logger,
  renderLine,
  collectPcInfo,
  fastFlagsPath,
  applyFastFlags,
  clearFastFlags,
  profileFastFlags,
  findRobloxInstalls,
  findBootstrapper,
  robloxDownloadUrl,
  downloadRobloxInstaller,
  runInstaller,
  launchRoblox,
}
