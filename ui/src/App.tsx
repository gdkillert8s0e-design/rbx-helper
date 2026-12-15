import { useState } from 'react'

import { GlassBadge } from './components/liquid-glass/glass-badge'
import { GlassButton } from './components/liquid-glass/glass-button'
import { GlassCard } from './components/liquid-glass/glass-card'
import { GlassTabs } from './components/liquid-glass/glass-tabs'
import { Switch } from './components/liquid-glass/controls/Switch'
import {
  DEMO_LOG,
  DNS_SERVERS,
  PC_SPECS,
  PROFILES,
  RUSSIA_PRESET,
  type DnsServer,
  type LogEntry,
  type Profile,
} from './data'

const TABS = [
  { value: 'launch', label: 'Запуск' },
  { value: 'dns', label: 'DNS для Roblox' },
  { value: 'log', label: 'Лог' },
] as const

type Tab = (typeof TABS)[number]['value']

const LOG_MARK: Record<LogEntry['level'], string> = {
  info: '[i]',
  ok: '[+]',
  warn: '[!]',
  error: '[X]',
}

const LOG_COLOR: Record<LogEntry['level'], string> = {
  info: 'text-sky-100',
  ok: 'text-emerald-100',
  warn: 'text-amber-100',
  error: 'text-rose-100',
}

function pingTone(ms: number | null) {
  if (ms === null) return 'text-slate-400'
  if (ms < 30) return 'text-emerald-300'
  if (ms < 70) return 'text-amber-300'
  return 'text-rose-300'
}

function SectionTitle({ children, note }: { children: string; note?: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="text-[15px] font-medium tracking-tight text-white/90">{children}</h2>
      {note ? <span className="text-[12px] text-white/75">{note}</span> : null}
    </div>
  )
}

function SpecRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <span className="text-[13px] text-white/75">{label}</span>
      <span className="text-[13px] text-white/90">{value}</span>
    </div>
  )
}

function LaunchPanel({
  profile,
  setProfile,
  autoUpdate,
  setAutoUpdate,
  watchdog,
  setWatchdog,
}: {
  profile: Profile
  setProfile: (value: Profile) => void
  autoUpdate: boolean
  setAutoUpdate: (value: boolean) => void
  watchdog: boolean
  setWatchdog: (value: boolean) => void
}) {
  const current = PROFILES.find((item) => item.value === profile)!
  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
      <GlassCard className="p-5" tint={0.82} optics={{ tintColor: '#0b1120' }}>
        <SectionTitle note="FastFlags">Профиль производительности</SectionTitle>
        <div className="flex flex-col gap-2">
          {PROFILES.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setProfile(item.value)}
              className={`rounded-2xl border px-4 py-3 text-left transition ${
                item.value === profile
                  ? 'border-white/35 bg-white/15 text-white'
                  : 'border-white/10 bg-white/5 text-white/70 hover:border-white/20 hover:bg-white/10'
              }`}
            >
              <span className="block text-[14px] font-medium">{item.label}</span>
              <span className="mt-0.5 block text-[12px] text-white/75">{item.hint}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-[12px] text-white/70">
          Выбрано: {current.label}. Флаги пишутся в ClientSettings\ClientAppSettings.json.
        </p>
      </GlassCard>

      <div className="flex flex-col gap-4">
        <GlassCard className="p-5" tint={0.82} optics={{ tintColor: '#0b1120' }}>
          <SectionTitle note="Intel HD 4400">Ваш компьютер</SectionTitle>
          <div className="divide-y divide-white/10">
            {PC_SPECS.map((spec) => (
              <SpecRow key={spec.label} label={spec.label} value={spec.value} />
            ))}
          </div>
          <p className="mt-3 text-[12px] text-amber-100/90">
            ПК слабый: рекомендуется профиль «Старый ПК».
          </p>
        </GlassCard>

        <GlassCard className="p-5" tint={0.82} optics={{ tintColor: '#0b1120' }}>
          <SectionTitle>Опции запуска</SectionTitle>
          <div className="flex flex-col gap-3">
            <Switch
              checked={autoUpdate}
              onChange={setAutoUpdate}
              label="Авто-обновление Roblox"
              description="Проверять версию при запуске"
            />
            <Switch
              checked={watchdog}
              onChange={setWatchdog}
              label="Сторож процессов"
              description="Закрывать Roblox после закрытия окна"
            />
          </div>
        </GlassCard>
      </div>

      <div className="flex flex-col gap-2 lg:col-span-2 sm:flex-row">
        <GlassButton material="tinted" className="bg-emerald-500 text-white" size="lg">
          Запустить Roblox
        </GlassButton>
        <GlassButton size="lg">Обновить</GlassButton>
        <GlassButton size="lg">Скачать Roblox</GlassButton>
      </div>
    </div>
  )
}

function DnsPanel({
  server,
  setServer,
  hosts,
  setHosts,
  russiaOnly,
  setRussiaOnly,
}: {
  server: DnsServer
  setServer: (value: DnsServer) => void
  hosts: boolean
  setHosts: (value: boolean) => void
  russiaOnly: boolean
  setRussiaOnly: (value: boolean) => void
}) {
  const list = russiaOnly ? RUSSIA_PRESET : DNS_SERVERS
  return (
    <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
      <GlassCard className="p-5" tint={0.82} optics={{ tintColor: '#0b1120' }}>
        <SectionTitle note={`${list.length} из ${DNS_SERVERS.length}`}>
          DNS-серверы
        </SectionTitle>
        <div className="mb-3">
          <Switch
            size="sm"
            checked={russiaOnly}
            onChange={setRussiaOnly}
            label="Только рекомендованные для РФ"
          />
        </div>
        <div className="flex max-h-[320px] flex-col gap-1 overflow-y-auto pr-1">
          {list.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setServer(item)}
              className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition ${
                item.id === server.id
                  ? 'bg-white/15 text-white'
                  : 'text-white/70 hover:bg-white/8'
              }`}
            >
              <span className="min-w-0">
                <span className="block truncate text-[13px]">{item.name}</span>
                <span className="block truncate text-[11px] text-white/65">
                  {item.ipv4.join(' · ')}
                </span>
              </span>
              <span className={`shrink-0 text-[12px] tabular-nums ${pingTone(item.pingMs)}`}>
                {item.pingMs ?? '—'} мс
              </span>
            </button>
          ))}
        </div>
      </GlassCard>

      <div className="flex flex-col gap-4">
        <GlassCard className="p-5" tint={0.82} optics={{ tintColor: '#0b1120' }}>
          <SectionTitle note={server.category}>Выбранный сервер</SectionTitle>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[18px] font-medium text-white">{server.name}</h3>
            <span className={`text-[13px] tabular-nums ${pingTone(server.pingMs)}`}>
              {server.pingMs ?? '—'} мс
            </span>
          </div>
          <div className="mt-3 divide-y divide-white/10">
            <SpecRow label="IPv4" value={server.ipv4.join(', ')} />
            {server.ipv6 ? <SpecRow label="IPv6" value={server.ipv6.join(', ')} /> : null}
            <SpecRow label="DoH" value={server.doh ? 'поддерживается' : 'нет'} />
          </div>
          <p className="mt-3 text-[12px] text-white/70">
            Программа проверит сервер пингом и применит его через PowerShell с правами
            администратора. Для РФ чаще всего работает Comss.one и Yandex.
          </p>
        </GlassCard>

        <GlassCard className="p-5" tint={0.82} optics={{ tintColor: '#0b1120' }}>
          <SectionTitle>Дополнительно</SectionTitle>
          <Switch
            checked={hosts}
            onChange={setHosts}
            label="Закрепить домены Roblox в hosts"
            description="Помогает, когда смены DNS мало"
          />
          <div className="mt-4 flex flex-wrap gap-2">
            <GlassButton material="tinted" className="bg-sky-500 text-white">
              Применить DNS
            </GlassButton>
            <GlassButton>Сбросить на автоматический</GlassButton>
          </div>
        </GlassCard>
      </div>
    </div>
  )
}

function LogPanel() {
  return (
    <GlassCard className="p-5">
      <SectionTitle note="%APPDATA%\RBXHelper\logs">Лог запуска</SectionTitle>
      <div className="max-h-[360px] overflow-y-auto rounded-xl bg-[#080d19] p-4 font-mono text-[12px] leading-6">
        {DEMO_LOG.map((line, index) => (
          <div key={index} className={LOG_COLOR[line.level]}>
            <span className="mr-2 text-white/60">{LOG_MARK[line.level]}</span>
            {line.text}
          </div>
        ))}
      </div>
      <p className="mt-3 text-[12px] text-white/70">
        Если Roblox не запустился, здесь будет причина и путь к файлу с подробностями.
      </p>
    </GlassCard>
  )
}

export default function App() {
  const [tab, setTab] = useState<Tab>('launch')
  const [profile, setProfile] = useState<Profile>('old')
  const [autoUpdate, setAutoUpdate] = useState(true)
  const [watchdog, setWatchdog] = useState(true)
  const [hosts, setHosts] = useState(false)
  const [russiaOnly, setRussiaOnly] = useState(true)
  const [server, setServer] = useState<DnsServer>(DNS_SERVERS[0])

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-10 h-80 w-80 rounded-full bg-indigo-600/45" />
        <div className="absolute right-[-60px] top-40 h-96 w-96 rounded-full bg-cyan-500/30" />
        <div className="absolute bottom-[-120px] left-1/3 h-96 w-96 rounded-full bg-emerald-500/25" />
        <div className="absolute bottom-10 right-1/4 h-52 w-52 rounded-full bg-fuchsia-600/30" />
      </div>

      <main className="relative mx-auto flex max-w-[1020px] flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-[26px] font-medium tracking-tight text-white">RBX Helper</h1>
            <GlassBadge>v1.0.0</GlassBadge>
          </div>
          <p className="text-[12px] text-white/75">Windows 10 · 8 ГБ · Intel HD 4400</p>
        </header>

        <GlassTabs
          aria-label="Разделы"
          size="lg"
          options={TABS.map((item) => ({ value: item.value, label: item.label }))}
          value={tab}
          onValueChange={(value) => setTab(value as Tab)}
        />

        {tab === 'launch' ? (
          <LaunchPanel
            profile={profile}
            setProfile={setProfile}
            autoUpdate={autoUpdate}
            setAutoUpdate={setAutoUpdate}
            watchdog={watchdog}
            setWatchdog={setWatchdog}
          />
        ) : null}

        {tab === 'dns' ? (
          <DnsPanel
            server={server}
            setServer={setServer}
            hosts={hosts}
            setHosts={setHosts}
            russiaOnly={russiaOnly}
            setRussiaOnly={setRussiaOnly}
          />
        ) : null}

        {tab === 'log' ? <LogPanel /> : null}

        <footer className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/60">
          <span>Интерфейс на Liquid Glass · данные пока демонстрационные</span>
          <span>Следующий шаг: подключение к Python-бэкенду RBX Helper</span>
        </footer>
      </main>
    </div>
  )
}
