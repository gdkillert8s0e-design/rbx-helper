import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  CATALOG,
  CATALOG_SERVERS,
  ROBLOX_IMAGE_URL,
  getBridge,
  isDesktopBridge,
  type DnsServerInfo,
} from './api'
import { GlassBadge } from './components/liquid-glass/glass-badge'
import { GlassButton } from './components/liquid-glass/glass-button'
import { GlassCard } from './components/liquid-glass/glass-card'

type ImageState = 'idle' | 'loading' | 'ok' | 'fail'

export default function DnsTestPage() {
  const bridge = useMemo(() => getBridge(), [])
  const desktop = isDesktopBridge()
  const servers = useMemo(() => CATALOG_SERVERS, [])
  const recommended = useMemo(() => new Set(CATALOG.recommended), [])

  const firstRecommended =
    servers.find((s) => s.name === CATALOG.recommended[0]) ||
    servers.find((s) => s.name.toLowerCase().includes('comss.one game')) ||
    servers[0]

  const [serverId, setServerId] = useState(firstRecommended ? firstRecommended.id : '')
  const [adapter, setAdapter] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [imageState, setImageState] = useState<ImageState>('idle')
  const [appliedNote, setAppliedNote] = useState('')
  const [message, setMessage] = useState('Выберите DNS-сервер и нажмите «Применить для Roblox и проверить».')
  const [busy, setBusy] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const data = await bridge.init()
        if (!active) return
        if (data.settings.serverId && servers.some((s) => s.id === data.settings.serverId)) {
          setServerId(data.settings.serverId)
        }
        const adapters = data.adapters || (await bridge.dnsAdapters())
        if (!active) return
        const adapterName = data.settings.adapter || (adapters[0] ? adapters[0].name : '')
        if (adapterName) setAdapter(adapterName)
      } catch {
        // ignore
      }
    })()
    return () => {
      active = false
      if (timerRef.current) window.clearTimeout(timerRef.current)
    }
  }, [bridge, servers])

  const server: DnsServerInfo | undefined = servers.find((s) => s.id === serverId)

  const loadImage = useCallback(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current)
    setImageState('loading')
    setMessage('Загружаю картинку Roblox через DNS...')
    setImageUrl(`${ROBLOX_IMAGE_URL}&t=${Date.now()}`)
    timerRef.current = window.setTimeout(() => {
      setImageState((prev) => {
        if (prev === 'loading') {
          setMessage('Картинка Roblox не загрузилась за 12 секунд — DNS для Roblox не работает или нет сети.')
          return 'fail'
        }
        return prev
      })
    }, 12000)
  }, [])

  const onImageLoad = useCallback(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current)
    setImageState('ok')
    setMessage(
      server
        ? `Картинка Roblox загрузилась — DNS «${server.name}» работает для Roblox.`
        : 'Картинка Roblox загрузилась — DNS работает для Roblox.',
    )
  }, [server])

  const onImageError = useCallback(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current)
    setImageState('fail')
    setMessage('Картинка Roblox не загрузилась — DNS для Roblox не работает или нет сети.')
  }, [])

  const applyAndCheck = useCallback(async () => {
    if (!server) return
    setBusy(true)
    setMessage(`Применяю DNS «${server.name}» только для Roblox...`)
    try {
      const res = await bridge.dnsApply({ serverId: server.id, adapter })
      if (!res.ok) {
        setImageState('fail')
        setAppliedNote('')
        setMessage(res.error || 'Не удалось применить DNS.')
        return
      }
      setAppliedNote(
        `DNS «${server.name}» применён только для Roblox (доменов: ${res.pinned ?? 0}), старые записи удалены.`,
      )
      setMessage('Проверяю картинку Roblox...')
      loadImage()
    } finally {
      setBusy(false)
    }
  }, [bridge, server, adapter, loadImage])

  const stopAndClear = useCallback(async () => {
    setBusy(true)
    try {
      const res = await bridge.dnsStopClear({ adapter })
      if (res.ok) {
        setAppliedNote('')
        setMessage('DNS остановлен, следы старого DNS удалены.')
      } else {
        setMessage(res.error || 'Не удалось очистить DNS.')
      }
    } finally {
      setBusy(false)
    }
  }, [bridge, adapter])

  const statusClass =
    imageState === 'ok'
      ? 'border-emerald-400/60 bg-emerald-500/20'
      : imageState === 'fail'
        ? 'border-rose-400/60 bg-rose-500/20'
        : 'border-white/15 bg-white/5'

  const orderedServers = useMemo(() => {
    const rec = servers.filter((s) => recommended.has(s.name))
    const rest = servers.filter((s) => !recommended.has(s.name))
    return [...rec, ...rest]
  }, [servers, recommended])

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#060915] text-white">
      <div className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-indigo-600/40 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 bottom-0 h-64 w-64 rounded-full bg-emerald-500/30 blur-3xl" />
      <main className="relative mx-auto flex max-w-[460px] flex-col gap-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GlassBadge>v1.0</GlassBadge>
            <span className="text-sm font-semibold">Проверка DNS картинкой</span>
          </div>
          {!desktop && <span className="text-[11px] text-white">демо-режим</span>}
        </div>

        <GlassCard className="p-4" tint={0.82}>
          <label className="block">
            <span className="text-xs font-medium uppercase tracking-wider text-white">DNS-сервер</span>
            <select
              value={serverId}
              onChange={(e) => setServerId(e.target.value)}
              className="mt-2 w-full rounded-2xl border border-white/15 bg-[#111827] px-3 py-2.5 text-sm text-white outline-none"
            >
              {orderedServers.map((s) => (
                <option key={s.id} value={s.id}>
                  {recommended.has(s.name) ? '★ ' : ''}
                  {s.name} — {s.ipv4[0] || s.ipv6[0] || 'нет IP'}
                </option>
              ))}
            </select>
          </label>
          {adapter && (
            <p className="mt-2 text-xs text-white">Адаптер: {adapter} · DNS меняется только для доменов Roblox</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <GlassButton
              material="tinted"
              className="bg-emerald-500 text-white"
              size="sm"
              onClick={() => void applyAndCheck()}
              disabled={busy || !server}
            >
              {busy ? 'Применяю...' : 'Применить для Roblox и проверить'}
            </GlassButton>
            <GlassButton size="sm" onClick={loadImage} disabled={busy}>
              Проверить картинку
            </GlassButton>
            <GlassButton size="sm" onClick={() => void stopAndClear()} disabled={busy}>
              Очистить DNS
            </GlassButton>
          </div>
        </GlassCard>

        <GlassCard className="p-4" tint={0.82}>
          <div className="mx-auto flex h-52 w-52 items-center justify-center overflow-hidden rounded-3xl border border-white/15 bg-white/5">
            {imageUrl ? (
              <img
                key={imageUrl}
                src={imageUrl}
                alt="Картинка Roblox"
                onLoad={onImageLoad}
                onError={onImageError}
                className={`h-full w-full object-contain transition ${
                  imageState === 'loading' ? 'opacity-40' : 'opacity-100'
                }`}
              />
            ) : (
              <span className="px-4 text-center text-xs text-white">
                Здесь появится картинка с roblox.com
              </span>
            )}
          </div>
          {appliedNote && (
            <p className="mt-4 rounded-2xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-2.5 text-xs text-white">
              {appliedNote}
            </p>
          )}
          <p
            role="status"
            className={`mt-3 rounded-2xl border px-3 py-2.5 text-sm text-white ${statusClass}`}
          >
            {message}
          </p>
          <p className="mt-3 text-xs text-white">
            Картинка загружается с roblox.com через выбранный DNS. Видна картинка — DNS для Roblox
            работает; не видна — не работает.
          </p>
          {imageState === 'fail' && (
            <div className="mt-3">
              <GlassButton size="sm" onClick={() => void bridge.openExternal(ROBLOX_IMAGE_URL)}>
                Открыть картинку в браузере
              </GlassButton>
            </div>
          )}
        </GlassCard>
      </main>
    </div>
  )
}
