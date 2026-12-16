import catalogRaw from '../electron/dns-catalog.json'

export type LogLevel = 'info' | 'ok' | 'warn' | 'error'
export type LogLine = { level: LogLevel; text: string; mark: string }
export type PcInfo = {
  osName: string
  osRelease: string
  ramGb: number
  cpuName: string
  cores: number
  isOldPc: boolean
  details: string[]
}
export type RobloxInstall = { playerPath: string; versionDir: string; versionLabel: string }
export type DnsServerInfo = {
  id: string
  name: string
  category: string
  ipv4: string[]
  ipv6: string[]
  doh: string
  dot: string
}
export type DnsCheckResult = {
  id: string
  name?: string
  ok: boolean
  pingMs: number
  ip: string
  note: string
}
export type DnsStatus = {
  pinned: boolean
  lines: number
  active?: boolean
  serverName?: string
  serverId?: string
}
export type Settings = {
  profile: 'old' | 'balanced' | 'new' | 'none'
  autoUpdate: boolean
  watchdog: boolean
  hosts?: boolean
  adapter: string
  serverId: string
}
export type InitData = {
  version: string
  pcInfo: PcInfo
  installs: RobloxInstall[]
  adapters?: { name: string; description: string }[]
  settings: Partial<Settings>
  log: LogLine[]
  logFile: string | null
  hostsStatus: DnsStatus
}
export type LaunchResult = {
  ok: boolean
  needsDownload?: boolean
  outdated?: boolean
  install?: RobloxInstall | null
  pid?: number | null
  logFile?: string | null
  error?: string
}
export type UpdateReport = {
  upToDate: boolean | null
  installed: string
  expected: string
  note: string
}

export type RbxBridge = {
  isDesktop: true
  platform: string
  init: () => Promise<InitData>
  saveSettings: (patch: Partial<Settings>) => Promise<Settings>
  launch: (payload: {
    profile: string
    autoUpdate: boolean
    watchdog: boolean
    placeUrl?: string | null
  }) => Promise<LaunchResult>
  update: () => Promise<{ ok: boolean; needsDownload: boolean }>
  checkUpdate: () => Promise<UpdateReport>
  downloadRoblox: () => Promise<{ ok: boolean; error?: string; url?: string; installerPath?: string }>
  resetFastFlags: () => Promise<{ ok: boolean; error?: string }>
  openRobloxFolder: () => Promise<{ ok: boolean; error?: string }>
  dnsCatalog: () => Promise<{
    categories: { id: string; title: string; count: number }[]
    recommended: string[]
    servers: DnsServerInfo[]
  }>
  dnsCheck: (payload: { serverId: string; timeout?: number }) => Promise<DnsCheckResult>
  dnsCheckMany: (payload: { ids: string[]; timeout?: number }) => Promise<Record<string, DnsCheckResult>>
  dnsApply: (payload: {
    serverId: string
    adapter: string
    hosts?: boolean
  }) => Promise<{ ok: boolean; error?: string; pinned?: number; server?: string; mode?: string }>
  dnsStopClear: (payload: { adapter?: string }) => Promise<{ ok: boolean; error?: string; hostsCleared?: boolean }>
  dnsReset: (payload: { adapter?: string; clearHosts?: boolean }) => Promise<{ ok: boolean; error?: string }>
  dnsCurrent: (payload: { adapter: string }) => Promise<{ ok: boolean; addresses: string[]; error?: string }>
  dnsAdapters: () => Promise<{ name: string; description: string }[]>
  dnsStatus: () => Promise<DnsStatus>
  hostsStatus: () => Promise<DnsStatus>
  hostsClear: () => Promise<{ ok: boolean; error?: string }>
  openDnsTestWindow: () => Promise<{ ok: boolean; focused?: boolean }>
  copyText: (text: string) => Promise<{ ok: boolean }>
  watchdogKill: () => Promise<{ killed: number }>
  watchdogStop: () => Promise<{ ok: boolean }>
  openLogsFolder: () => Promise<{ ok: boolean; error?: string }>
  openExternal: (url: string) => Promise<{ ok: boolean }>
  getLog: () => Promise<{ lines: LogLine[]; logFile: string | null; logDir: string }>
  onLogLine: (cb: (line: LogLine) => void) => () => void
}

declare global {
  interface Window {
    rbx?: RbxBridge
  }
}

const MARKS: Record<LogLevel, string> = { info: '[i]', ok: '[+]', warn: '[!]', error: '[X]' }

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '-')
    .replace(/^-+|-+$/g, '')
}

export const CATALOG = catalogRaw as {
  categories: { id: string; title: string; count: number }[]
  recommended: string[]
  servers: Omit<DnsServerInfo, 'id'>[]
}

export const CATALOG_SERVERS: DnsServerInfo[] = CATALOG.servers.map((srv, index) => ({
  id: `${slugify(srv.name)}-${index}`,
  ...srv,
}))

export const ROBLOX_IMAGE_URL = 'https://www.roblox.com/Thumbs/Avatar.ashx?x=420&y=420&username=Roblox'

const DEMO_PING: Record<string, number> = {
  'comss.one game dns': 8,
  'comss.one': 11,
  'yandex basic': 14,
  'cloudflare': 22,
  'google public dns': 27,
  'quad9': 31,
  'adguard dns': 35,
}

function demoPingFor(server: DnsServerInfo) {
  const lower = server.name.toLowerCase()
  for (const [key, value] of Object.entries(DEMO_PING)) {
    if (lower.includes(key)) return value
  }
  return 18 + (server.id.charCodeAt(server.id.length - 1) % 40)
}

export const ROBLOX_DOWNLOAD_URL = 'https://setup.rbxcdn.com/RobloxPlayerInstaller.exe'

function createBrowserBridge(): RbxBridge {
  const lines: LogLine[] = []
  const listeners = new Set<(line: LogLine) => void>()
  const add = (level: LogLevel, text: string) => {
    const line = { level, text, mark: MARKS[level] }
    lines.push(line)
    listeners.forEach((fn) => fn(line))
    return line
  }
  const loadSettings = (): Partial<Settings> => {
    try {
      return JSON.parse(localStorage.getItem('rbx-helper-settings') || '{}')
    } catch {
      return {}
    }
  }
  const servers = CATALOG_SERVERS
  const firstRecommended =
    servers.find((s) => s.name.toLowerCase().includes('comss.one game')) || servers[0]
  let demoPinned = false
  let demoServer: string | null = null

  return {
    isDesktop: true,
    platform: 'web-preview',
    async init() {
      add('warn', 'Открыт веб-предпросмотр: это демонстрация интерфейса, а не Windows-приложение.')
      add('info', 'Скачайте RBXHelper.exe из GitHub Releases, чтобы запускать Roblox и менять DNS по-настоящему.')
      return {
        version: '1.0.0 (веб-предпросмотр)',
        pcInfo: {
          osName: 'Веб-предпросмотр',
          osRelease: navigator.userAgent.slice(0, 60),
          ramGb: 0,
          cpuName: '',
          cores: navigator.hardwareConcurrency || 4,
          isOldPc: false,
          details: ['Это браузерный предпросмотр интерфейса. Полные данные о ПК доступны в приложении EXE.'],
        },
        installs: [],
        settings: loadSettings(),
        log: [...lines],
        logFile: null,
        hostsStatus: { pinned: false, lines: 0, active: false, serverName: '' },
      }
    },
    async saveSettings(patch) {
      const next = { ...loadSettings(), ...patch }
      try {
        localStorage.setItem('rbx-helper-settings', JSON.stringify(next))
      } catch {
        // ignore
      }
      return next as Settings
    },
    async launch(payload) {
      add('info', `Запуск Roblox (профиль: ${payload.profile})...`)
      add('info', `Проверка обновлений: ${payload.autoUpdate ? 'включена' : 'выключена'}`)
      add('error', 'Roblox не найден на этом компьютере (стандартные папки пусты).')
      add('info', `Скачать Roblox: ${ROBLOX_DOWNLOAD_URL}`)
      return { ok: false, needsDownload: true, logFile: null }
    },
    async update() {
      add('error', 'Roblox не найден на этом компьютере — обновлять нечего.')
      add('info', `Скачать Roblox: ${ROBLOX_DOWNLOAD_URL}`)
      return { ok: false, needsDownload: true }
    },
    async checkUpdate() {
      const report = {
        upToDate: null,
        installed: '',
        expected: '',
        note: 'Roblox не найден (веб-предпросмотр).',
      }
      add('info', report.note)
      return report
    },
    async downloadRoblox() {
      add('info', `Скачивание Roblox: ${ROBLOX_DOWNLOAD_URL}`)
      add('warn', 'В веб-предпросмотре установщик не запускается — откройте ссылку вручную или запустите EXE.')
      return { ok: false, error: 'Веб-предпросмотр', url: ROBLOX_DOWNLOAD_URL }
    },
    async resetFastFlags() {
      add('ok', 'Демо: FastFlags Roblox сброшены.')
      return { ok: true }
    },
    async openRobloxFolder() {
      return { ok: false, error: 'Веб-предпросмотр' }
    },
    async dnsCatalog() {
      return { categories: CATALOG.categories, recommended: CATALOG.recommended, servers }
    },
    async dnsCheck(payload) {
      const server = servers.find((s) => s.id === payload.serverId)
      if (!server) return { id: payload.serverId, ok: false, pingMs: 0, ip: '', note: 'сервер не найден' }
      const pingMs = demoPingFor(server)
      return {
        id: server.id,
        name: server.name,
        ok: true,
        pingMs,
        ip: server.ipv4[0] || server.ipv6[0] || '',
        note: 'демо-замер',
      }
    },
    async dnsCheckMany(payload) {
      const results: Record<string, DnsCheckResult> = {}
      for (const id of payload.ids) {
        results[id] = await this.dnsCheck({ serverId: id, timeout: payload.timeout })
      }
      return results
    },
    async dnsApply(payload) {
      const server = servers.find((s) => s.id === payload.serverId)
      if (!server) return { ok: false, error: 'Сервер не найден в каталоге.' }
      add(
        'ok',
        `Демо: DNS ${server.name} (${server.ipv4[0] || ''}) применён только для Roblox — старые записи удалены, закреплено доменов Roblox: 30.`,
      )
      demoPinned = true
      demoServer = server.name
      return { ok: true, pinned: 30, server: server.name, mode: 'roblox-only' }
    },
    async dnsStopClear() {
      add('ok', 'Демо: DNS остановлен, следы старого DNS удалены (hosts и настройки адаптера очищены).')
      demoPinned = false
      demoServer = null
      return { ok: true, hostsCleared: true }
    },
    async dnsReset() {
      return this.dnsStopClear({})
    },
    async dnsCurrent() {
      return { ok: true, addresses: [] }
    },
    async dnsAdapters() {
      return [{ name: 'Wi-Fi', description: 'Демо-адаптер веб-предпросмотра' }]
    },
    async dnsStatus() {
      return { pinned: demoPinned, lines: demoPinned ? 30 : 0, active: demoPinned, serverName: demoServer || '' }
    },
    async hostsStatus() {
      return { pinned: demoPinned, lines: demoPinned ? 30 : 0, active: demoPinned, serverName: demoServer || '' }
    },
    async hostsClear() {
      return this.dnsStopClear({})
    },
    async openDnsTestWindow() {
      window.open('/dns-test', '_blank', 'width=470,height=640,noopener')
      return { ok: true }
    },
    async copyText(text) {
      try {
        await navigator.clipboard.writeText(text)
        return { ok: true }
      } catch {
        return { ok: false }
      }
    },
    async watchdogKill() {
      add('info', 'Демо: фоновых процессов Roblox не найдено.')
      return { killed: 0 }
    },
    async watchdogStop() {
      add('info', 'Демо: сторож процессов остановлен.')
      return { ok: true }
    },
    async openLogsFolder() {
      return { ok: false, error: 'Веб-предпросмотр' }
    },
    async openExternal(url) {
      window.open(url, '_blank', 'noopener')
      return { ok: true }
    },
    async getLog() {
      return { lines: [...lines], logFile: null, logDir: '' }
    },
    onLogLine(cb) {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
  }
}

let cached: RbxBridge | null = null

export function getBridge(): RbxBridge {
  if (!cached) {
    cached = window.rbx || createBrowserBridge()
  }
  return cached
}

export function isDesktopBridge(): boolean {
  return Boolean(window.rbx)
}
