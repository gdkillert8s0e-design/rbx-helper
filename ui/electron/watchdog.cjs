const { execFile } = require('child_process')
const { promisify } = require('util')

const execFileAsync = promisify(execFile)

const PROCESS_NAMES = [
  'RobloxPlayerBeta.exe',
  'RobloxCrashHandler.exe',
  'RobloxBrowser.exe',
  'RobloxQuitNotifier.exe',
]

let watchdogTimer = null
let watchdogBusy = false

async function listRobloxProcesses() {
  if (process.platform !== 'win32') return []
  const names = PROCESS_NAMES.map((n) => `$_.ProcessName -eq '${n.replace(/\.exe$/i, '')}'`).join(' -or ')
  const script =
    `Get-Process | Where-Object { ${names} } | ForEach-Object { ` +
    '"{0}|{1}|{2}" -f $_.ProcessName, $_.Id, ([bool]$_.MainWindowTitle) }'
  try {
    const { stdout } = await execFileAsync(
      'powershell',
      ['-NoProfile', '-Command', script],
      { timeout: 30000, windowsHide: true },
    )
    const processes = []
    for (const raw of stdout.split(/\r?\n/)) {
      const line = raw.trim()
      const parts = line.split('|')
      if (parts.length === 3 && /^\d+$/.test(parts[1])) {
        processes.push({
          name: `${parts[0]}.exe`,
          pid: Number(parts[1]),
          window: parts[2] === 'True',
        })
      }
    }
    return processes
  } catch {
    return []
  }
}

function hasWindowedProcess(processes) {
  return processes.some((proc) => proc.window)
}

async function killPid(pid) {
  if (process.platform !== 'win32') return
  await execFileAsync('taskkill', ['/F', '/PID', String(pid)], {
    timeout: 15000,
    windowsHide: true,
  })
}

async function cleanupOnce(logger) {
  const processes = await listRobloxProcesses()
  if (!processes.length || hasWindowedProcess(processes)) return 0
  let killed = 0
  for (const proc of processes) {
    try {
      await killPid(proc.pid)
      killed += 1
      if (logger) logger.info(`Фоновый процесс ${proc.name} (PID ${proc.pid}) закрыт.`)
    } catch {
      if (logger) logger.warn(`Не удалось закрыть ${proc.name} (PID ${proc.pid}).`)
    }
  }
  return killed
}

function startWatchdog(logger, intervalMs = 5000) {
  if (watchdogTimer) return watchdogTimer
  if (logger) logger.ok('Сторож процессов запущен: закроет Roblox, если окно игры уже закрыто.')
  watchdogTimer = setInterval(async () => {
    if (watchdogBusy) return
    watchdogBusy = true
    try {
      await cleanupOnce(logger)
    } catch (exc) {
      if (logger) logger.warn(`Сторож: ошибка проверки (${exc && exc.message ? exc.message : exc})`)
    } finally {
      watchdogBusy = false
    }
  }, intervalMs)
  if (typeof watchdogTimer.unref === 'function') watchdogTimer.unref()
  return watchdogTimer
}

function stopWatchdog() {
  if (watchdogTimer) {
    clearInterval(watchdogTimer)
    watchdogTimer = null
  }
}

module.exports = {
  PROCESS_NAMES,
  listRobloxProcesses,
  hasWindowedProcess,
  killPid,
  cleanupOnce,
  startWatchdog,
  stopWatchdog,
}
