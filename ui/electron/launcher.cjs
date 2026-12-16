const fs = require('fs')
const os = require('os')
const path = require('path')
const https = require('https')

const {
  APP_VERSION,
  Logger,
  appLogDir,
  applyFastFlags,
  clearFastFlags,
  findRobloxInstalls,
  findBootstrapper,
  launchRoblox,
  profileFastFlags,
  robloxDownloadUrl,
  downloadRobloxInstaller,
  runInstaller,
} = require('./core.cjs')

const CLIENT_VERSION_URL =
  'https://clientsettings.roblox.com/v2/client-version/WindowsPlayer64?channel=production'

function fetchJson(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': `RBXHelper/${APP_VERSION}` }, timeout: timeoutMs }, (res) => {
      if (res.statusCode !== 200) {
        res.resume()
        reject(new Error(`HTTP ${res.statusCode}`))
        return
      }
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk) => {
        body += chunk
      })
      res.on('end', () => {
        try {
          resolve(JSON.parse(body))
        } catch (err) {
          reject(err)
        }
      })
    })
    req.on('timeout', () => req.destroy(new Error('Таймаут проверки обновления')))
    req.on('error', reject)
  })
}

async function checkRobloxUpdate(install, timeoutMs = 8000) {
  const installed = install.versionLabel
  try {
    const data = await fetchJson(CLIENT_VERSION_URL, timeoutMs)
    const expected = String((data && (data.versionIdentifier || data.version)) || '')
    if (!expected) {
      return {
        upToDate: null,
        installed,
        expected: '',
        note: 'Сервер не вернул номер версии.',
      }
    }
    if (installed.includes(expected)) {
      return { upToDate: true, installed, expected, note: `Версия актуальная: ${installed}` }
    }
    return {
      upToDate: false,
      installed,
      expected,
      note: `Установлена ${installed}, актуальная — ${expected}.`,
    }
  } catch (exc) {
    const message = exc && exc.message ? exc.message : String(exc)
    if (exc instanceof SyntaxError) {
      return {
        upToDate: null,
        installed,
        expected: '',
        note: `Не удалось разобрать ответ сервера: ${message}`,
      }
    }
    return {
      upToDate: null,
      installed,
      expected: '',
      note: `Не удалось проверить обновление (сеть): ${message}`,
    }
  }
}

function dumpErrorDetails(logger, exc) {
  try {
    const d = new Date()
    const p = (n) => String(n).padStart(2, '0')
    const name = `error_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.log`
    const errorPath = path.join(appLogDir(), name)
    const stack = exc && exc.stack ? exc.stack : String(exc)
    fs.writeFileSync(errorPath, `${new Date().toISOString()}\n${stack}\n`, 'utf8')
    logger.info(`Подробности ошибки сохранены в ${errorPath}`)
  } catch {
    logger.warn('Не удалось сохранить файл с подробностями ошибки.')
  }
}

function updateRoblox(install, logger) {
  logger = logger || new Logger()
  logger.info('Обновление Roblox до актуальной версии...')
  try {
    const bootstrapper = findBootstrapper()
    if (bootstrapper) {
      try {
        runInstaller(bootstrapper, logger)
        logger.ok('Запущен установщик Roblox — следуйте его окнам, после установки запустите игру снова.')
        return true
      } catch (exc) {
        logger.error(`Установщик не запустился: ${exc && exc.message ? exc.message : exc}`)
        return false
      }
    }
    return downloadRobloxInstaller()
      .then((installerPath) => {
        logger.ok(`Установщик скачан: ${installerPath}`)
        runInstaller(installerPath, logger)
        logger.ok('Запущен установщик Roblox — после установки запустите игру снова.')
        return true
      })
      .catch((exc) => {
        logger.error(`Не удалось скачать установщик Roblox: ${exc && exc.message ? exc.message : exc}`)
        logger.info(`Скачайте вручную: ${robloxDownloadUrl()}`)
        dumpErrorDetails(logger, exc)
        return false
      })
  } catch (exc) {
    logger.error(`Не удалось обновить Roblox: ${exc && exc.message ? exc.message : exc}`)
    logger.info(`Скачайте вручную: ${robloxDownloadUrl()}`)
    dumpErrorDetails(logger, exc)
    return false
  }
}

async function downloadAndInstallRoblox(logger) {
  logger = logger || new Logger()
  logger.info(`Скачивание Roblox: ${robloxDownloadUrl()}`)
  try {
    const installerPath = await downloadRobloxInstaller()
    logger.ok(`Установщик скачан: ${installerPath}`)
    const started = runInstaller(installerPath, logger)
    if (started) {
      logger.ok('Запущен установщик Roblox — после установки нажмите «Запустить Roblox».')
    }
    return { ok: true, installerPath }
  } catch (exc) {
    const message = exc && exc.message ? exc.message : String(exc)
    logger.error(`Не удалось скачать установщик Roblox: ${message}`)
    logger.info(`Скачайте вручную: ${robloxDownloadUrl()}`)
    dumpErrorDetails(logger, exc)
    return { ok: false, error: message, url: robloxDownloadUrl() }
  }
}

async function launchWithLogging(options = {}) {
  const {
    profile = 'old',
    placeUrl = null,
    autoUpdate = true,
    logger = new Logger(),
    onMissingRoblox = null,
    onOutdated = null,
    startWatchdog = null,
  } = options
  const result = {
    ok: false,
    needsDownload: false,
    outdated: false,
    install: null,
    pid: null,
    logFile: logger.filePath,
  }
  try {
    const installs = findRobloxInstalls()
    if (!installs.length) {
      logger.error('Roblox не найден на этом компьютере (стандартные папки пусты).')
      logger.info(`Скачать Roblox: ${robloxDownloadUrl()}`)
      result.needsDownload = true
      if (onMissingRoblox) onMissingRoblox(logger)
      return result
    }

    const install = installs[0]
    result.install = install
    logger.info(`Найден Roblox: ${install.versionLabel} (${install.playerPath})`)

    if (autoUpdate) {
      const report = await checkRobloxUpdate(install)
      logger.info(report.note)
      if (report.upToDate === false) {
        result.outdated = true
        logger.warn('Авто-обновление: запускаю установщик Roblox.')
        if (onOutdated) {
          await onOutdated(install, logger)
        } else {
          await updateRoblox(install, logger)
        }
      } else if (report.upToDate === null) {
        logger.warn('Проверить обновление не удалось — продолжаю запуск с текущей версией.')
      }
    }

    if (profile !== 'none') {
      const flags = profileFastFlags(profile)
      const flagsPath = applyFastFlags(install.playerPath, flags)
      logger.ok(`FastFlags применены (${profile}): ${path.basename(flagsPath)}`)
    } else {
      clearFastFlags(install.playerPath)
      logger.info('Профиль «без изменений»: FastFlags не тронуты.')
    }

    const started = launchRoblox(install, placeUrl, logger)
    result.pid = started.pid
    if (startWatchdog) startWatchdog(logger)
    logger.ok(
      `Roblox запущен (PID ${started.pid}). Если игра закроется — фоновые процессы тоже будут закрыты.`,
    )
    result.ok = true
    result.logFile = logger.filePath
    return result
  } catch (exc) {
    const code = exc && exc.code ? exc.code : ''
    const message = exc && exc.message ? exc.message : String(exc)
    if (code === 'ENOENT') {
      logger.error(`Не найден файл Roblox: ${message}`)
      logger.info(`Скачайте Roblox заново: ${robloxDownloadUrl()}`)
      result.needsDownload = true
    } else {
      logger.error(`Ошибка запуска Roblox: ${message}`)
      logger.info('Лог выше отправьте тому, кто помогает, или пришлите файл из папки логов.')
    }
    dumpErrorDetails(logger, exc)
    result.error = message
    result.logFile = logger.filePath
    return result
  }
}

module.exports = {
  CLIENT_VERSION_URL,
  checkRobloxUpdate,
  updateRoblox,
  downloadAndInstallRoblox,
  launchWithLogging,
  dumpErrorDetails,
}
