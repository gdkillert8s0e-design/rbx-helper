const { app, BrowserWindow, ipcMain, shell } = require('electron')
const fs = require('fs')
const path = require('path')

const {
  APP_VERSION,
  appConfigDir,
  appLogDir,
  Logger,
  collectPcInfo,
  findRobloxInstalls,
} = require('./core.cjs')
const {
  checkRobloxUpdate,
  updateRoblox,
  downloadAndInstallRoblox,
  launchWithLogging,
} = require('./launcher.cjs')
const {
  getCatalog,
  getServer,
  checkServer,
  getAdapters,
  getCurrentDns,
  applyDns,
  resetDns,
  getHostsStatus,
  clearHostsBlock,
} = require('./dns-service.cjs')
const { startWatchdog, stopWatchdog, cleanupOnce } = require('./watchdog.cjs')

if (process.argv.includes('--version') || process.argv.includes('--self-check')) {
  process.stdout.write(`${APP_VERSION}\n`)
  app.exit(0)
}

let mainWindow = null
const logger = new Logger()
logger.onLine((line) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('rbx:log-line', line)
  }
})

function settingsPath() {
  return path.join(appConfigDir(), 'settings.json')
}

function loadSettings() {
  try {
    return JSON.parse(fs.readFileSync(settingsPath(), 'utf8')) || {}
  } catch {
    return {}
  }
}

function saveSettings(patch) {
  const next = { ...loadSettings(), ...patch }
  try {
    fs.writeFileSync(settingsPath(), JSON.stringify(next, null, 2), 'utf8')
  } catch {
    // ignore
  }
  return next
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    title: 'RBX Helper',
    backgroundColor: '#060915',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  const devUrl = process.env.VITE_DEV_SERVER_URL
  if (devUrl) {
    mainWindow.loadURL(devUrl)
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }
  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function registerIpc() {
  ipcMain.handle('rbx:init', async () => {
    const installs = findRobloxInstalls()
    const adapters = await getAdapters()
    return {
      version: APP_VERSION,
      pcInfo: collectPcInfo(),
      installs,
      adapters,
      settings: loadSettings(),
      log: logger.lines,
      logFile: logger.filePath,
      hostsStatus: getHostsStatus(),
    }
  })

  ipcMain.handle('rbx:saveSettings', async (_event, patch) => saveSettings(patch || {}))

  ipcMain.handle('rbx:launch', async (_event, payload = {}) => {
    const result = await launchWithLogging({
      profile: payload.profile || 'old',
      placeUrl: payload.placeUrl || null,
      autoUpdate: payload.autoUpdate !== false,
      logger,
      onOutdated: async (install, log) => {
        await updateRoblox(install, log)
      },
      startWatchdog: payload.watchdog !== false ? (log) => startWatchdog(log) : null,
    })
    result.logFile = logger.filePath
    return result
  })

  ipcMain.handle('rbx:update', async () => {
    const installs = findRobloxInstalls()
    if (!installs.length) {
      logger.error('Roblox не найден на этом компьютере — обновлять нечего.')
      return { ok: false, needsDownload: true }
    }
    const ok = await updateRoblox(installs[0], logger)
    return { ok, needsDownload: false }
  })

  ipcMain.handle('rbx:checkUpdate', async () => {
    const installs = findRobloxInstalls()
    if (!installs.length) {
      return { upToDate: null, installed: '', expected: '', note: 'Roblox не найден.' }
    }
    const report = await checkRobloxUpdate(installs[0])
    logger.info(report.note)
    return report
  })

  ipcMain.handle('rbx:downloadRoblox', async () => downloadAndInstallRoblox(logger))

  ipcMain.handle('rbx:dnsCatalog', async () => getCatalog())

  ipcMain.handle('rbx:dnsCheck', async (_event, payload = {}) => {
    const server = getServer(payload.serverId)
    if (!server) return { id: payload.serverId, ok: false, pingMs: 0, ip: '', note: 'сервер не найден' }
    return checkServer(server, payload.timeout || 2.0)
  })

  ipcMain.handle('rbx:dnsCheckMany', async (_event, payload = {}) => {
    const ids = Array.isArray(payload.ids) ? payload.ids : []
    const timeout = payload.timeout || 2.0
    const results = {}
    const queue = [...ids]
    const workers = Array.from({ length: Math.min(6, queue.length || 1) }, async () => {
      while (queue.length) {
        const id = queue.shift()
        const server = getServer(id)
        if (!server) continue
        results[id] = await checkServer(server, timeout)
      }
    })
    await Promise.all(workers)
    return results
  })

  ipcMain.handle('rbx:dnsApply', async (_event, payload = {}) => applyDns(payload))
  ipcMain.handle('rbx:dnsReset', async (_event, payload = {}) => resetDns(payload))
  ipcMain.handle('rbx:dnsCurrent', async (_event, payload = {}) => getCurrentDns(payload.adapter))
  ipcMain.handle('rbx:dnsAdapters', async () => getAdapters())
  ipcMain.handle('rbx:hostsStatus', async () => getHostsStatus())
  ipcMain.handle('rbx:hostsClear', async () => clearHostsBlock())

  ipcMain.handle('rbx:watchdogKill', async () => {
    const killed = await cleanupOnce(logger)
    if (!killed) logger.info('Фоновых процессов Roblox не найдено.')
    return { killed }
  })
  ipcMain.handle('rbx:watchdogStop', async () => {
    stopWatchdog()
    logger.info('Сторож процессов остановлен.')
    return { ok: true }
  })

  ipcMain.handle('rbx:openLogsFolder', async () => {
    const dir = appLogDir()
    const err = await shell.openPath(dir)
    return { ok: !err, error: err || '' }
  })

  ipcMain.handle('rbx:openExternal', async (_event, url) => {
    if (typeof url !== 'string' || !/^https:\/\//i.test(url)) return { ok: false }
    await shell.openExternal(url)
    return { ok: true }
  })

  ipcMain.handle('rbx:getLog', async () => ({
    lines: logger.lines,
    logFile: logger.filePath,
    logDir: appLogDir(),
  }))
}

app.whenReady().then(() => {
  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  stopWatchdog()
})

app.on('window-all-closed', () => {
  stopWatchdog()
  if (process.platform !== 'darwin') app.quit()
})
