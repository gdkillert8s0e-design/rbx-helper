import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import {
  CATALOG,
  CATALOG_SERVERS,
  ROBLOX_DOWNLOAD_URL,
  getBridge,
  isDesktopBridge,
  type DnsCheckResult,
  type DnsServerInfo,
  type InitData,
  type LogLine,
  type Settings,
} from './api'
import { GlassBadge } from './components/liquid-glass/glass-badge'
import { GlassButton } from './components/liquid-glass/glass-button'
import { GlassCard } from './components/liquid-glass/glass-card'
import { Switch } from './components/liquid-glass/controls/Switch'

type Tab = 'launch' | 'dns' | 'log' | 'settings'
type DnsFilter = 'all' | 'russia' | 'recommended'
type PingState = DnsCheckResult | 'checking'

const PROFILES: { id: Settings['profile']; name: string; note: string }[] = [
  { id: 'old', name: 'Старый ПК', note: '45 fps · тени выключены · лёгкая графика' },
  { id: 'balanced', name: 'Баланс', note: '60 fps · среднее качество' },
  { id: 'new', name: 'Новый ПК', note: '120 fps · полное качество' },
  { id: 'none', name: 'Без изменений', note: 'не трогать настройки Roblox' },
]

const NAV: { id: Tab; label: string }[] = [
  { id: 'launch', label: 'Запуск' },
  { id: 'dns', label: 'DNS для Roblox' },
  { id: 'log', label: 'Лог' },
  { id: 'settings', label: 'Настройки' },
]

const DEFAULT_SETTINGS: Settings = {
  profile: 'old',
  autoUpdate: true,
  watchdog: true,
  hosts: false,
  adapter: '',
  serverId: '',
}

function Bg({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-dvh w-full overflow-hidden bg-[#060915] text-white">
      <div className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-indigo-600/40 blur-3xl" />
      <div className="pointer-events-none absolute -right-32 top-1/3 h-[480px] w-[480px] rounded-full bg-emerald-500/30 blur-3xl" />
      <div className="pointer-events-none absolute bottom-[-160px] left-1/3 h-[420px] w-[420px] rounded-full bg-fuchsia-600/25 blur-3xl" />
      <div className="relative">{children}</div>
    </div>
  )
}

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <GlassBadge>v1.0</GlassBadge>
      <span className="text-base font-semibold">RBX Helper</span>
    </div>
  )
}

function markClass(level: LogLine['level']) {
  if (level === 'ok') return 'bg-emerald-700 text-white'
  if (level === 'warn') return 'bg-amber-700 text-white'
  if (level === 'error') return 'bg-rose-700 text-white'
  return 'bg-sky-700 text-white'
}

function LogRow({ line }: { line: LogLine }) {
  return (
    <div className="flex items-start gap-2 font-mono text-xs leading-relaxed">
      <span className={`shrink-0 rounded px-1 font-semibold ${markClass(line.level)}`}>{line.mark}</span>
      <span className="break-all text-white">{line.text}</span>
    </div>
  )
}

function FieldLabel({ children }: { children: ReactNode }) {
  return <span className="text-xs font-medium uppercase tracking-wider text-white">{children}</span>
}

export default function App() {
  const bridge = useMemo(() => getBridge(), [])
  const desktop = isDesktopBridge()

  const servers = CATALOG_SERVERS
  const recommendedNames = CATALOG.recommended

  const [booted, setBooted] = useState(false)
  const [initData, setInitData] = useState<InitData | null>(null)
  const [tab, setTab] = useState<Tab>('launch')
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [log, setLog] = useState<LogLine[]>([])
  const [filter, setFilter] = useState<DnsFilter>('all')
  const [search, setSearch] = useState('')
  const [selectedServerId, setSelectedServerId] = useState(() => {
    const first =
      servers.find((s) => s.name === CATALOG.recommended[0]) ||
      servers.find((s) => s.name.toLowerCase().includes('comss.one game')) ||
      servers[0]
    return first ? first.id : ''
  })
  const [pings, setPings] = useState<Record<string, PingState>>({})
  const [checkingAll, setCheckingAll] = useState(false)
  const [adapters, setAdapters] = useState<{ name: string; description: string }[]>([])
  const [currentDns, setCurrentDns] = useState<string[]>([])
  const [status, setStatus] = useState<{ tone: 'ok' | 'warn' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [placeUrl, setPlaceUrl] = useState('')
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null)
  const [hostsPinned, setHostsPinned] = useState(false)
  const [activeDnsName, setActiveDnsName] = useState('')
  const [updateNote, setUpdateNote] = useState<string | null>(null)
  const logEndRef = useRef<HTMLDivElement | null>(null)

  const refreshCurrentDns = useCallback(
    async (adapterName: string) => {
      if (!adapterName) return
      const res = await bridge.dnsCurrent({ adapter: adapterName })
      if (res.ok) setCurrentDns(res.addresses)
    },
    [bridge],
  )

  useEffect(() => {
    let active = true
    const unsubscribe = bridge.onLogLine((line) => {
      if (!active) return
      setLog((prev) => [...prev, line])
    })
    ;(async () => {
      try {
        const data = await bridge.init()
        if (!active) return
        setInitData(data)
        setLog(data.log)
        const merged: Settings = { ...DEFAULT_SETTINGS, ...data.settings }
        setSettings(merged)
        setHostsPinned(data.hostsStatus.pinned)
        setActiveDnsName(data.hostsStatus.serverName || '')
        if (merged.serverId && servers.some((s) => s.id === merged.serverId)) {
          setSelectedServerId(merged.serverId)
        } else if (data.hostsStatus.serverId && servers.some((s) => s.id === data.hostsStatus.serverId)) {
          setSelectedServerId(data.hostsStatus.serverId)
        }
        setBooted(true)

        // Медленные части — после отрисовки окна, без блокировки старта.
        const adaptersPromise = (data.adapters ? Promise.resolve(data.adapters) : bridge.dnsAdapters()).then(
          (list) => {
            if (!active) return
            setAdapters(list)
            const adapterName = merged.adapter || (list[0] ? list[0].name : '')
            if (adapterName) {
              setSettings((prev) => (prev.adapter ? prev : { ...prev, adapter: adapterName }))
              void refreshCurrentDns(adapterName)
            }
          },
        )
        void adaptersPromise.catch(() => {})

        const ids = servers
          .filter((s) => recommendedNames.includes(s.name))
          .slice(0, 6)
          .map((s) => s.id)
        if (ids.length) {
          setPings((prev) => {
            const next = { ...prev }
            for (const id of ids) next[id] = 'checking'
            return next
          })
          bridge
            .dnsCheckMany({ ids, timeout: 2.0 })
            .then((results) => {
              if (active) setPings((prev) => ({ ...prev, ...results }))
            })
            .catch(() => {})
        }
      } finally {
        if (active) setBooted(true)
      }
    })()
    return () => {
      active = false
      unsubscribe()
    }
  }, [bridge, refreshCurrentDns, servers, recommendedNames])

  useEffect(() => {
    if (tab === 'log') logEndRef.current?.scrollIntoView({ block: 'end' })
  }, [tab, log.length])

  const savePatch = useCallback(
    (patch: Partial<Settings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch }
        void bridge.saveSettings(patch)
        return next
      })
    },
    [bridge],
  )

  const recommendedSet = useMemo(() => new Set(recommendedNames), [recommendedNames])

  const visibleServers = useMemo(() => {
    const query = search.trim().toLowerCase()
    return servers.filter((srv) => {
      if (filter === 'russia' && srv.category !== 'russia') return false
      if (filter === 'recommended' && !recommendedSet.has(srv.name)) return false
      if (query) {
        const hay = `${srv.name} ${srv.ipv4.join(' ')} ${srv.ipv6.join(' ')}`.toLowerCase()
        if (!hay.includes(query)) return false
      }
      return true
    })
  }, [servers, filter, search, recommendedSet])

  const selectedServer = useMemo(
    () => servers.find((s) => s.id === selectedServerId) || null,
    [servers, selectedServerId],
  )

  const selectedPing = selectedServer ? pings[selectedServer.id] : undefined

  const checkVisiblePings = useCallback(async () => {
    if (!visibleServers.length) return
    setCheckingAll(true)
    const ids = visibleServers.map((s) => s.id)
    setPings((prev) => {
      const next = { ...prev }
      for (const id of ids) next[id] = 'checking'
      return next
    })
    try {
      const results = await bridge.dnsCheckMany({ ids, timeout: 2.0 })
      setPings((prev) => ({ ...prev, ...results }))
      const okCount = Object.values(results).filter((r) => r.ok).length
      setStatus({ tone: 'ok', text: `Проверено серверов: ${ids.length}, ответили: ${okCount}.` })
    } catch (exc) {
      setStatus({ tone: 'error', text: `Ошибка проверки пинга: ${String(exc)}` })
    } finally {
      setCheckingAll(false)
    }
  }, [bridge, visibleServers])

  const selectServer = useCallback(
    (srv: DnsServerInfo) => {
      setSelectedServerId(srv.id)
      savePatch({ serverId: srv.id })
    },
    [savePatch],
  )

  const applySelectedDns = useCallback(async () => {
    if (!selectedServer) {
      setStatus({ tone: 'warn', text: 'Сначала выберите DNS-сервер.' })
      return
    }
    if (!settings.adapter) {
      setStatus({ tone: 'warn', text: 'Не выбран сетевой адаптер.' })
      return
    }
    setBusy('apply')
    setStatus(null)
    try {
      const res = await bridge.dnsApply({
        serverId: selectedServer.id,
        adapter: settings.adapter,
      })
      if (res.ok) {
        setStatus({
          tone: 'ok',
          text: `DNS «${selectedServer.name}» применён только для Roblox${
            res.pinned ? ` (доменов: ${res.pinned})` : ''
          }, следы старого DNS удалены.`,
        })
        if (res.pinned) setHostsPinned(true)
        setActiveDnsName(selectedServer.name)
        await refreshCurrentDns(settings.adapter)
      } else {
        setStatus({ tone: 'error', text: res.error || 'Не удалось применить DNS.' })
      }
    } catch (exc) {
      setStatus({ tone: 'error', text: `Ошибка применения DNS: ${String(exc)}` })
    } finally {
      setBusy(null)
    }
  }, [bridge, selectedServer, settings.adapter, refreshCurrentDns])

  const stopAndClearDns = useCallback(async () => {
    setBusy('reset')
    setStatus(null)
    try {
      const res = await bridge.dnsStopClear({ adapter: settings.adapter || undefined })
      if (res.ok) {
        setStatus({
          tone: 'ok',
          text: 'DNS остановлен и очищен: записи Roblox удалены из hosts, следы старого DNS стёрты, кэш сброшен.',
        })
        setHostsPinned(false)
        setActiveDnsName('')
        if (settings.adapter) await refreshCurrentDns(settings.adapter)
      } else {
        setStatus({ tone: 'error', text: res.error || 'Не удалось очистить DNS.' })
      }
    } catch (exc) {
      setStatus({ tone: 'error', text: `Ошибка очистки DNS: ${String(exc)}` })
    } finally {
      setBusy(null)
    }
  }, [bridge, settings.adapter, refreshCurrentDns])

  const pickBestDns = useCallback(async () => {
    setCheckingAll(true)
    setStatus({ tone: 'warn', text: 'Ищу самый быстрый DNS-сервер...' })
    try {
      const ids = visibleServers.length ? visibleServers.map((s) => s.id) : servers.map((s) => s.id)
      setPings((prev) => {
        const next = { ...prev }
        for (const id of ids) next[id] = 'checking'
        return next
      })
      const results = await bridge.dnsCheckMany({ ids, timeout: 2.0 })
      setPings((prev) => ({ ...prev, ...results }))
      const best = Object.values(results)
        .filter((r) => r.ok)
        .sort((a, b) => a.pingMs - b.pingMs)[0]
      if (best) {
        setSelectedServerId(best.id)
        savePatch({ serverId: best.id })
        const bestServer = servers.find((s) => s.id === best.id)
        setStatus({
          tone: 'ok',
          text: `Лучший DNS: ${bestServer ? bestServer.name : best.name || best.id} — ${best.pingMs} мс.`,
        })
      } else {
        setStatus({ tone: 'error', text: 'Ни один сервер не ответил. Проверьте подключение к сети.' })
      }
    } finally {
      setCheckingAll(false)
    }
  }, [bridge, visibleServers, servers, savePatch])

  const launchRoblox = useCallback(async () => {
    setBusy('launch')
    setStatus(null)
    setDownloadUrl(null)
    try {
      const res = await bridge.launch({
        profile: settings.profile,
        autoUpdate: settings.autoUpdate,
        watchdog: settings.watchdog,
        placeUrl: placeUrl.trim() || null,
      })
      if (res.ok) {
        setStatus({ tone: 'ok', text: `Roblox запущен (PID ${res.pid ?? '—'}).` })
      } else if (res.needsDownload) {
        setDownloadUrl(ROBLOX_DOWNLOAD_URL)
        setStatus({
          tone: 'error',
          text: 'Roblox не найден. Скачайте установщик кнопкой «Скачать Roblox» — подробности в логе.',
        })
      } else {
        setStatus({ tone: 'error', text: res.error || 'Не удалось запустить Roblox. Подробности в логе.' })
      }
    } catch (exc) {
      setStatus({ tone: 'error', text: `Ошибка запуска: ${String(exc)}` })
    } finally {
      setBusy(null)
    }
  }, [bridge, settings.profile, settings.autoUpdate, settings.watchdog, placeUrl])

  const updateRoblox = useCallback(async () => {
    setBusy('update')
    setStatus(null)
    setUpdateNote(null)
    try {
      const res = await bridge.update()
      if (res.ok) {
        setStatus({ tone: 'ok', text: 'Установщик обновления Roblox запущен.' })
      } else if (res.needsDownload) {
        setDownloadUrl(ROBLOX_DOWNLOAD_URL)
        setStatus({ tone: 'warn', text: 'Roblox не найден — сначала скачайте установщик.' })
      } else {
        setStatus({ tone: 'error', text: 'Не удалось обновить Roblox. Подробности в логе.' })
      }
    } finally {
      setBusy(null)
    }
  }, [bridge])

  const checkUpdate = useCallback(async () => {
    setBusy('check')
    try {
      const report = await bridge.checkUpdate()
      setUpdateNote(report.note)
    } finally {
      setBusy(null)
    }
  }, [bridge])

  const downloadRoblox = useCallback(async () => {
    setBusy('download')
    setStatus(null)
    try {
      const res = await bridge.downloadRoblox()
      if (res.ok) {
        setDownloadUrl(null)
        setStatus({ tone: 'ok', text: 'Установщик Roblox скачан и запущен.' })
      } else {
        if (res.url) setDownloadUrl(res.url)
        setStatus({ tone: 'warn', text: `Не удалось скачать автоматически: ${res.error || 'ошибка'}.` })
      }
    } finally {
      setBusy(null)
    }
  }, [bridge])

  const killBackground = useCallback(async () => {
    setBusy('watchdog')
    try {
      const res = await bridge.watchdogKill()
      setStatus({
        tone: 'ok',
        text: res.killed ? `Закрыто фоновых процессов: ${res.killed}.` : 'Фоновых процессов Roblox не найдено.',
      })
    } finally {
      setBusy(null)
    }
  }, [bridge])

  const copyLog = useCallback(async () => {
    const text = log.map((line) => `${line.mark} ${line.text}`).join('\n')
    const res = await bridge.copyText(text)
    setStatus({
      tone: res.ok ? 'ok' : 'warn',
      text: res.ok ? 'Лог скопирован в буфер обмена.' : 'Не удалось скопировать лог.',
    })
  }, [bridge, log])

  const resetFastFlags = useCallback(async () => {
    setBusy('flags')
    try {
      const res = await bridge.resetFastFlags()
      setStatus({
        tone: res.ok ? 'ok' : 'error',
        text: res.ok ? 'FastFlags Roblox сброшены.' : res.error || 'Не удалось сбросить FastFlags.',
      })
    } finally {
      setBusy(null)
    }
  }, [bridge])

  const openRobloxFolder = useCallback(async () => {
    const res = await bridge.openRobloxFolder()
    if (!res.ok) {
      setStatus({ tone: 'warn', text: res.error || 'Папка Roblox не найдена.' })
    }
  }, [bridge])

  const openDnsPictureWindow = useCallback(async () => {
    const res = await bridge.openDnsTestWindow()
    if (!res.ok) {
      setStatus({ tone: 'warn', text: 'Не удалось открыть окно проверки картинкой.' })
    }
  }, [bridge])

  const openExternal = useCallback(
    (url: string) => {
      void bridge.openExternal(url)
    },
    [bridge],
  )

  const install = initData?.installs?.[0] || null
  const pc = initData?.pcInfo
  const currentServer = selectedServer
  const currentPingText =
    selectedPing && selectedPing !== 'checking'
      ? selectedPing.ok
        ? `${selectedPing.pingMs} мс`
        : 'нет ответа'
      : null

  return (
    <Bg>
      <div className="flex min-h-dvh">
        <aside className="hidden w-[220px] shrink-0 flex-col border-r border-white/10 bg-white/5 p-5 backdrop-blur-xl md:flex">
          <Logo />
          <nav className="mt-7 space-y-1.5" aria-label="Разделы">
            {NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-current={tab === item.id ? 'page' : undefined}
                className={`w-full rounded-2xl px-4 py-2.5 text-left text-sm transition ${
                  tab === item.id ? 'bg-white/20 font-medium text-white' : 'text-white hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
          <div className="mt-7 space-y-2 rounded-2xl border border-white/10 bg-white/5 p-3 text-xs">
            <p className="text-white">DNS для Roblox</p>
            <p className="text-sm font-medium text-white">
              {hostsPinned
                ? `${activeDnsName || (currentServer ? currentServer.name : 'активен')} · включён`
                : currentServer
                  ? `выбран: ${currentServer.name}${currentPingText ? ` · ${currentPingText}` : ''}`
                  : 'не выбран'}
            </p>
            <p className="text-white">Авто-обновление · {settings.autoUpdate ? 'вкл' : 'выкл'}</p>
            <p className="text-white">Сторож · {settings.watchdog ? 'вкл' : 'выкл'}</p>
          </div>
          <div className="mt-auto space-y-2 pt-6 text-xs">
            <Link to="/docs" className="block text-white underline-offset-4 hover:underline">
              Документация
            </Link>
            <Link to="/start" className="block text-white underline-offset-4 hover:underline">
              Быстрый старт
            </Link>
            <p className="text-white">{initData?.version ? `Версия ${initData.version}` : ''}</p>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-white/5 p-4 backdrop-blur-xl md:hidden">
            <Logo />
            <nav className="mt-2 flex w-full flex-wrap gap-1.5" aria-label="Разделы">
              {NAV.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  aria-current={tab === item.id ? 'page' : undefined}
                  className={`rounded-2xl px-3 py-2 text-xs ${
                    tab === item.id ? 'bg-white/20 font-medium text-white' : 'text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          <main className="flex-1 p-4 md:p-8">
            {!desktop && (
              <div className="mb-5 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-sm text-white">
                Веб-предпросмотр: интерфейс настоящий, а запуск Roblox и смена DNS работают только в
                приложении RBXHelper.exe на Windows. Пинг здесь демонстрационный.
              </div>
            )}

            {!booted && (
              <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white">
                Загрузка данных о компьютере...
              </div>
            )}

            {tab === 'dns' && (
              <section aria-label="DNS для Roblox">
                <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-widest text-white">DNS для Roblox</p>
                    <h1 className="mt-1 text-2xl font-semibold">Выберите сервер</h1>
                    <p className="mt-2 text-sm text-white">
                      DNS применяется только к Roblox: домены Roblox закрепляются в hosts, остальные
                      сайты не затрагиваются. При смене сервера старые записи удаляются. Серверов в
                      каталоге: {servers.length}.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Фильтр серверов">
                      {(
                        [
                          ['all', 'Все'],
                          ['russia', 'РФ'],
                          ['recommended', 'Проверенные'],
                        ] as [DnsFilter, string][]
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setFilter(id)}
                          aria-pressed={filter === id}
                          className={`rounded-full border px-3 py-1.5 text-xs transition ${
                            filter === id
                              ? 'border-white/60 bg-white/20 font-medium text-white'
                              : 'border-white/15 bg-white/5 text-white hover:bg-white/10'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <GlassButton size="sm" onClick={() => void checkVisiblePings()} disabled={checkingAll}>
                      {checkingAll ? 'Проверяю...' : 'Проверить пинг'}
                    </GlassButton>
                    <GlassButton size="sm" onClick={() => void pickBestDns()} disabled={checkingAll}>
                      Лучший DNS
                    </GlassButton>
                    <GlassButton size="sm" onClick={() => void openDnsPictureWindow()}>
                      Окно с картинкой
                    </GlassButton>
                  </div>
                </div>

                <div className="mb-5 flex flex-wrap items-center gap-3">
                  <label className="flex min-w-[220px] flex-1 items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm">
                    <span className="sr-only">Поиск сервера</span>
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Поиск по названию или IP..."
                      className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/60"
                    />
                  </label>
                  <label className="flex flex-wrap items-center gap-2 text-xs text-white">
                    <FieldLabel>Адаптер</FieldLabel>
                    <select
                      value={settings.adapter}
                      onChange={(e) => {
                        const adapterName = e.target.value
                        savePatch({ adapter: adapterName })
                        void refreshCurrentDns(adapterName)
                      }}
                      className="rounded-xl border border-white/15 bg-[#111827] px-3 py-2 text-sm text-white outline-none"
                    >
                      {adapters.length === 0 && <option value="">не найден</option>}
                      {adapters.map((a) => (
                        <option key={a.name} value={a.name}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {visibleServers.length === 0 ? (
                  <GlassCard className="p-6 text-sm text-white">
                    Ничего не найдено. Измените фильтр или строку поиска.
                  </GlassCard>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {visibleServers.map((srv) => {
                      const ping = pings[srv.id]
                      const selected = srv.id === selectedServerId
                      const pingResult = ping && ping !== 'checking' ? ping : null
                      const pingText =
                        ping === 'checking'
                          ? '...'
                          : pingResult
                            ? pingResult.ok
                              ? `${pingResult.pingMs} мс`
                              : 'нет ответа'
                            : '—'
                      const barWidth =
                        pingResult && pingResult.ok ? Math.max(8, Math.min(100, 100 - pingResult.pingMs)) : 0
                      return (
                        <div
                          key={srv.id}
                          role="button"
                          tabIndex={0}
                          aria-pressed={selected}
                          aria-label={`${srv.name} ${srv.ipv4[0] || srv.ipv6[0] || ''} ${pingText}`}
                          onClick={() => selectServer(srv)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              selectServer(srv)
                            }
                          }}
                          className="cursor-pointer rounded-[28px] outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                        >
                          <GlassCard
                            className={`p-5 transition ${selected ? 'ring-2 ring-white/60' : 'hover:ring-1 hover:ring-white/30'}`}
                            tint={selected ? 0.9 : 0.78}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate text-base font-medium text-white">{srv.name}</p>
                                <p className="mt-1 font-mono text-sm text-white">
                                  {srv.ipv4.length ? srv.ipv4.join(' · ') : srv.ipv6.join(' · ')}
                                </p>
                              </div>
                              <span className="shrink-0 text-xl font-semibold text-white">{pingText}</span>
                            </div>
                            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                              <div
                                className="h-full rounded-full bg-emerald-400 transition-all"
                                style={{ width: `${barWidth}%` }}
                              />
                            </div>
                            <div className="mt-2 flex items-center justify-between gap-2 text-xs text-white">
                              <span>
                                {srv.category === 'russia'
                                  ? 'Для России'
                                  : srv.category === 'general'
                                    ? 'Общий'
                                    : srv.category === 'family'
                                      ? 'Семейный'
                                      : srv.category === 'no-ads'
                                        ? 'Без рекламы'
                                        : srv.category === 'low-latency'
                                          ? 'Быстрый'
                                          : srv.category === 'privacy'
                                            ? 'Приватный'
                                            : 'IPv6'}
                              </span>
                              <span>{selected ? 'выбран' : 'нажмите, чтобы выбрать'}</span>
                            </div>
                          </GlassCard>
                        </div>
                      )
                    })}
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <GlassButton
                    material="tinted"
                    className="bg-emerald-500 text-white"
                    size="lg"
                    onClick={() => void applySelectedDns()}
                    disabled={busy === 'apply'}
                  >
                    {busy === 'apply' ? 'Применяю...' : 'Применить DNS для Roblox'}
                  </GlassButton>
                  <GlassButton size="lg" onClick={() => void stopAndClearDns()} disabled={busy === 'reset'}>
                    {busy === 'reset' ? 'Очищаю...' : 'Очистить и остановить DNS'}
                  </GlassButton>
                  <GlassButton size="lg" onClick={() => void openDnsPictureWindow()}>
                    Проверить картинкой
                  </GlassButton>
                  <span className="text-xs text-white">
                    {selectedServer
                      ? `Выбран: ${selectedServer.name} · ${selectedServer.ipv4[0] || selectedServer.ipv6[0] || ''}`
                      : 'Сервер не выбран'}
                    {hostsPinned ? ` · активен для Roblox: ${activeDnsName || 'да'}` : ' · DNS не активен'}
                  </span>
                </div>
              </section>
            )}

            {tab === 'launch' && (
              <section aria-label="Запуск Roblox">
                <div className="mb-6">
                  <p className="text-xs uppercase tracking-widest text-white">Запуск</p>
                  <h1 className="mt-1 text-2xl font-semibold">Запуск Roblox</h1>
                  <p className="mt-2 text-sm text-white">
                    Профиль графики под ваш ПК, авто-обновление, лог ошибок и сторож процессов.
                  </p>
                </div>

                {booted && !install && (
                  <GlassCard className="mb-5 border border-amber-400/40 p-5" tint={0.85}>
                    <p className="text-base font-medium text-white">Roblox не найден на этом компьютере</p>
                    <p className="mt-1 text-sm text-white">
                      Стандартные папки Roblox пусты. Скачайте установщик — после установки вернитесь и
                      нажмите «Запустить Roblox».
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <GlassButton
                        material="tinted"
                        className="bg-emerald-500 text-white"
                        onClick={() => void downloadRoblox()}
                        disabled={busy === 'download'}
                      >
                        {busy === 'download' ? 'Скачиваю...' : 'Скачать Roblox'}
                      </GlassButton>
                      <GlassButton size="sm" onClick={() => openExternal(ROBLOX_DOWNLOAD_URL)}>
                        Открыть ссылку на скачивание
                      </GlassButton>
                    </div>
                    {downloadUrl && (
                      <p className="mt-3 break-all font-mono text-xs text-white">{downloadUrl}</p>
                    )}
                  </GlassCard>
                )}

                {booted && install && (
                  <GlassCard className="mb-5 p-5" tint={0.82}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-white">Roblox найден</p>
                        <p className="mt-1 break-all font-mono text-xs text-white">{install.playerPath}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <GlassButton size="sm" onClick={() => void checkUpdate()} disabled={busy === 'check'}>
                          {busy === 'check' ? 'Проверяю...' : 'Проверить обновление'}
                        </GlassButton>
                        <GlassButton size="sm" onClick={() => void updateRoblox()} disabled={busy === 'update'}>
                          {busy === 'update' ? 'Обновляю...' : 'Обновить'}
                        </GlassButton>
                        <GlassButton size="sm" onClick={() => void openRobloxFolder()}>
                          Открыть папку Roblox
                        </GlassButton>
                        <GlassButton size="sm" onClick={() => void resetFastFlags()} disabled={busy === 'flags'}>
                          {busy === 'flags' ? 'Сбрасываю...' : 'Сбросить FastFlags'}
                        </GlassButton>
                      </div>
                    </div>
                    {updateNote && <p className="mt-3 text-xs text-white">{updateNote}</p>}
                  </GlassCard>
                )}

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                  <GlassCard className="p-5 xl:col-span-2" tint={0.8}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-base font-medium text-white">Профиль FastFlags</h2>
                      {pc?.isOldPc && <GlassBadge>Слабый ПК</GlassBadge>}
                    </div>
                    <div className="mt-4 space-y-2">
                      {PROFILES.map((p) => {
                        const active = settings.profile === p.id
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => savePatch({ profile: p.id })}
                            aria-pressed={active}
                            className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-left transition ${
                              active
                                ? 'border-white/60 bg-white/20'
                                : 'border-white/10 bg-white/5 hover:bg-white/10'
                            }`}
                          >
                            <span className="text-sm font-medium text-white">{p.name}</span>
                            <span className="text-xs text-white">{p.note}</span>
                          </button>
                        )
                      })}
                    </div>

                    <div className="mt-5 space-y-3">
                      <Switch
                        checked={settings.autoUpdate}
                        onChange={(value) => savePatch({ autoUpdate: value })}
                        label="Авто-обновление Roblox"
                        description="Проверять версию при запуске и предлагать обновление"
                      />
                      <Switch
                        checked={settings.watchdog}
                        onChange={(value) => savePatch({ watchdog: value })}
                        label="Сторож процессов"
                        description="Когда окно Roblox закрыто — закрывать оставшиеся фоновые процессы"
                      />
                    </div>

                    <label className="mt-5 block">
                      <FieldLabel>Ссылка на игру (необязательно)</FieldLabel>
                      <input
                        value={placeUrl}
                        onChange={(e) => setPlaceUrl(e.target.value)}
                        placeholder="https://www.roblox.com/games/..."
                        className="mt-2 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/60"
                      />
                    </label>

                    <div className="mt-5 flex flex-wrap gap-3">
                      <GlassButton
                        material="tinted"
                        className="bg-emerald-500 text-white"
                        size="lg"
                        onClick={() => void launchRoblox()}
                        disabled={busy === 'launch'}
                      >
                        {busy === 'launch' ? 'Запускаю...' : 'Запустить Roblox'}
                      </GlassButton>
                      <GlassButton size="lg" onClick={() => void updateRoblox()} disabled={busy === 'update'}>
                        Обновить
                      </GlassButton>
                      <GlassButton size="lg" onClick={() => void downloadRoblox()} disabled={busy === 'download'}>
                        Скачать Roblox
                      </GlassButton>
                    </div>
                  </GlassCard>

                  <div className="space-y-4">
                    <GlassCard className="p-5" tint={0.78}>
                      <h2 className="text-base font-medium text-white">Ваш компьютер</h2>
                      <div className="mt-3 space-y-2 text-sm">
                        <div className="flex justify-between gap-3">
                          <span className="text-white">Система</span>
                          <span className="text-right text-white">
                            {pc ? `${pc.osName} ${pc.osRelease}` : '—'}
                          </span>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span className="text-white">Процессор</span>
                          <span className="max-w-[60%] truncate text-right text-white">
                            {pc?.cpuName || '—'}
                          </span>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span className="text-white">Ядра</span>
                          <span className="text-white">{pc?.cores ?? '—'}</span>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span className="text-white">Память</span>
                          <span className="text-white">{pc?.ramGb ? `${pc.ramGb} ГБ` : '—'}</span>
                        </div>
                      </div>
                      {pc?.details?.map((d) => (
                        <p key={d} className="mt-2 text-xs text-white">
                          {d}
                        </p>
                      ))}
                    </GlassCard>

                    <GlassCard className="p-5" tint={0.78}>
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-base font-medium text-white">Последние записи лога</h2>
                        <GlassButton size="sm" onClick={() => setTab('log')}>
                          Весь лог
                        </GlassButton>
                      </div>
                      <div className="mt-3 max-h-48 space-y-1.5 overflow-auto pr-1">
                        {log.length === 0 ? (
                          <p className="text-xs text-white">Записей пока нет.</p>
                        ) : (
                          log.slice(-6).map((line, i) => <LogRow key={i} line={line} />)
                        )}
                      </div>
                    </GlassCard>
                  </div>
                </div>
              </section>
            )}

            {tab === 'log' && (
              <section aria-label="Лог">
                <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-widest text-white">Лог</p>
                    <h1 className="mt-1 text-2xl font-semibold">Лог запуска и ошибок</h1>
                    <p className="mt-2 break-all font-mono text-xs text-white">
                      {initData?.logFile || 'Файл лога создаётся при первой записи (в веб-предпросмотре не сохраняется)'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <GlassButton size="sm" onClick={() => void copyLog()}>
                      Копировать лог
                    </GlassButton>
                    <GlassButton size="sm" onClick={() => void bridge.openLogsFolder()}>
                      Открыть папку логов
                    </GlassButton>
                    <GlassButton size="sm" onClick={() => void killBackground()} disabled={busy === 'watchdog'}>
                      {busy === 'watchdog' ? 'Закрываю...' : 'Закрыть фоновые процессы'}
                    </GlassButton>
                  </div>
                </div>
                <GlassCard className="p-5" tint={0.82}>
                  {log.length === 0 ? (
                    <p className="text-sm text-white">
                      Лог пуст. Нажмите «Запустить Roblox» или «Проверить пинг» — все шаги и ошибки
                      появятся здесь.
                    </p>
                  ) : (
                    <div className="max-h-[60vh] space-y-2 overflow-auto pr-1">
                      {log.map((line, i) => (
                        <LogRow key={i} line={line} />
                      ))}
                      <div ref={logEndRef} />
                    </div>
                  )}
                </GlassCard>
              </section>
            )}

            {tab === 'settings' && (
              <section aria-label="Настройки">
                <div className="mb-6">
                  <p className="text-xs uppercase tracking-widest text-white">Настройки</p>
                  <h1 className="mt-1 text-2xl font-semibold">Настройки</h1>
                  <p className="mt-2 text-sm text-white">
                    Сеть, DNS, hosts и поведение приложения. Всё сохраняется автоматически.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <GlassCard className="p-5" tint={0.8}>
                    <h2 className="text-base font-medium text-white">Сеть и DNS</h2>
                    <label className="mt-4 block">
                      <FieldLabel>Сетевой адаптер</FieldLabel>
                      <select
                        value={settings.adapter}
                        onChange={(e) => {
                          const adapterName = e.target.value
                          savePatch({ adapter: adapterName })
                          void refreshCurrentDns(adapterName)
                        }}
                        className="mt-2 w-full rounded-2xl border border-white/15 bg-[#111827] px-3 py-2.5 text-sm text-white outline-none"
                      >
                        {adapters.length === 0 && <option value="">не найден</option>}
                        {adapters.map((a) => (
                          <option key={a.name} value={a.name}>
                            {a.name} — {a.description}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p className="mt-4 text-xs text-white">
                      DNS применяется только к Roblox: домены Roblox закрепляются в hosts, остальные
                      сайты не затрагиваются. При смене сервера старые записи и следы прошлого DNS
                      удаляются автоматически.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <GlassButton size="sm" onClick={() => void stopAndClearDns()} disabled={busy === 'reset'}>
                        {busy === 'reset' ? 'Очищаю...' : 'Очистить и остановить DNS'}
                      </GlassButton>
                      <GlassButton size="sm" onClick={() => void openDnsPictureWindow()}>
                        Окно проверки картинкой
                      </GlassButton>
                      <span className="text-xs text-white">
                        DNS для Roblox: {hostsPinned ? `включён (${activeDnsName || 'активен'})` : 'выключен'}
                      </span>
                    </div>
                    <p className="mt-4 text-xs text-white">
                      Системный DNS адаптера: {currentDns.length ? currentDns.join(', ') : 'не изменялся'}
                    </p>
                  </GlassCard>

                  <GlassCard className="p-5" tint={0.8}>
                    <h2 className="text-base font-medium text-white">Запуск и обновление</h2>
                    <div className="mt-4 space-y-3">
                      <Switch
                        checked={settings.autoUpdate}
                        onChange={(value) => savePatch({ autoUpdate: value })}
                        label="Авто-обновление Roblox"
                        description="При запуске проверять версию и запускать установщик обновления"
                      />
                      <Switch
                        checked={settings.watchdog}
                        onChange={(value) => savePatch({ watchdog: value })}
                        label="Сторож процессов"
                        description="Закрывать фоновые процессы Roblox, когда окно игры уже закрыто"
                      />
                    </div>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <GlassButton
                        size="sm"
                        onClick={() => void bridge.watchdogStop()}
                        disabled={busy === 'watchdog'}
                      >
                        Остановить сторож
                      </GlassButton>
                      <GlassButton size="sm" onClick={() => void killBackground()} disabled={busy === 'watchdog'}>
                        Закрыть фоновые процессы сейчас
                      </GlassButton>
                    </div>
                  </GlassCard>

                  <GlassCard className="p-5 lg:col-span-2" tint={0.8}>
                    <h2 className="text-base font-medium text-white">О программе</h2>
                    <p className="mt-2 text-sm text-white">
                      RBX Helper {initData?.version || ''} — приложение для запуска Roblox на старых и
                      новых ПК, настройки DNS и быстрого восстановления после сбоев. Работает без
                      Python: интерфейс и логика собраны на Electron (Node.js).
                    </p>
                    <div className="mt-3 flex flex-wrap gap-4 text-sm">
                      <Link to="/docs" className="text-white underline underline-offset-4">
                        Документация
                      </Link>
                      <Link to="/start" className="text-white underline underline-offset-4">
                        Быстрый старт
                      </Link>
                      <button
                        type="button"
                        onClick={() => openExternal('https://github.com/gdkillert8s0e-design/rbx-helper/releases/latest')}
                        className="text-white underline underline-offset-4"
                      >
                        Скачать обновление
                      </button>
                    </div>
                  </GlassCard>
                </div>
              </section>
            )}

            {status && (
              <div
                role="status"
                className={`mt-5 rounded-2xl border px-4 py-3 text-sm text-white ${
                  status.tone === 'ok'
                    ? 'border-emerald-400/50 bg-emerald-500/15'
                    : status.tone === 'warn'
                      ? 'border-amber-400/50 bg-amber-500/15'
                      : 'border-rose-400/50 bg-rose-500/15'
                }`}
              >
                {status.text}
              </div>
            )}
          </main>
        </div>
      </div>
    </Bg>
  )
}
