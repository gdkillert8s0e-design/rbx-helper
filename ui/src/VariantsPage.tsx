import { useState, type ReactNode } from 'react'

import { GlassBadge } from './components/liquid-glass/glass-badge'
import { GlassButton } from './components/liquid-glass/glass-button'
import { GlassCard } from './components/liquid-glass/glass-card'
import { GlassTabs } from './components/liquid-glass/glass-tabs'
import { Switch } from './components/liquid-glass/controls/Switch'

const TABS = [
  { value: 'launch', label: 'Запуск' },
  { value: 'dns', label: 'DNS для Roblox' },
  { value: 'log', label: 'Лог' },
] as const

const PROFILES = [
  { name: 'Старый ПК', note: '45 fps · тени выключены' },
  { name: 'Баланс', note: '60 fps · среднее качество' },
  { name: 'Новый ПК', note: '120 fps · полное качество' },
  { name: 'Без изменений', note: 'не трогать настройки' },
]

const DNS = [
  { name: 'Cloudflare', ip: '1.1.1.1', ms: '12 мс' },
  { name: 'Google', ip: '8.8.8.8', ms: '18 мс' },
  { name: 'Quad9', ip: '9.9.9.9', ms: '24 мс' },
  { name: 'AdGuard', ip: '94.140.14.14', ms: '31 мс' },
  { name: 'Yandex', ip: '77.88.8.8', ms: '8 мс' },
  { name: 'Comss', ip: '83.220.169.155', ms: '15 мс' },
]

const LOG = [
  ['[+]', 'Roblox найден: C:\\Users\\Player\\AppData\\Local\\Roblox'],
  ['[i]', 'Профиль «Старый ПК»: 6 флагов записаны'],
  ['[i]', 'DNS 1.1.1.1 — 12 мс, применён'],
  ['[!]', 'Авто-обновление: проверяю версию...'],
  ['[+]', 'Запуск Roblox...'],
]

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

function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <GlassBadge>v1.0</GlassBadge>
      <span className={small ? 'text-base font-semibold' : 'text-xl font-semibold'}>RBX Helper</span>
    </div>
  )
}

function LogLines({ n = 5 }: { n?: number }) {
  const tone: Record<string, string> = {
    '[+]': 'text-emerald-300',
    '[i]': 'text-sky-300',
    '[!]': 'text-amber-300',
  }
  return (
    <div className="space-y-1.5 font-mono text-[12px]">
      {LOG.slice(0, n).map(([mark, text]) => (
        <div key={text} className="flex gap-2">
          <span className={tone[mark]}>{mark}</span>
          <span className="text-white">{text}</span>
        </div>
      ))}
    </div>
  )
}

function ProfilesList({ compact = false }: { compact?: boolean }) {
  return (
    <div className="space-y-2">
      {PROFILES.map((p, i) => (
        <div
          key={p.name}
          className={`flex items-center justify-between rounded-2xl border px-4 ${compact ? 'py-2' : 'py-3'} ${
            i === 0 ? 'border-white/50 bg-white/20' : 'border-white/10 bg-white/5'
          }`}
        >
          <span className="text-sm font-medium">{p.name}</span>
          <span className="text-xs text-white">{p.note}</span>
        </div>
      ))}
    </div>
  )
}

function Specs() {
  const rows = [
    ['Система', 'Windows 10 22H2'],
    ['Процессор', 'Intel Core i3-4160'],
    ['Память', '8 ГБ'],
    ['Видеокарта', 'Intel HD 4400'],
  ]
  return (
    <div className="space-y-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4">
          <span className="text-slate-300">{k}</span>
          <span>{v}</span>
        </div>
      ))}
    </div>
  )
}

function Options() {
  const [a, setA] = useState(true)
  const [b, setB] = useState(true)
  return (
    <div className="space-y-3">
      <Switch checked={a} onChange={setA} label="Авто-обновление" description="Проверять версию при запуске" />
      <Switch checked={b} onChange={setB} label="Сторож процессов" description="Закрывать Roblox после закрытия окна" />
    </div>
  )
}

/* 1. Классика: шапка, горизонтальные вкладки, две колонки */
function V1() {
  const [tab, setTab] = useState<string>('launch')
  return (
    <Bg>
      <div className="mx-auto max-w-[1120px] px-8 py-8">
        <header className="mb-6 flex items-center justify-between">
          <Logo />
          <span className="text-sm text-white">Windows 10 · 8 ГБ · Intel HD 4400</span>
        </header>
        <GlassTabs options={TABS} value={tab} onValueChange={setTab} aria-label="Разделы" className="mb-6" />
        {tab === 'launch' ? (
          <div className="grid grid-cols-[1.4fr_1fr] gap-5">
            <GlassCard className="p-5" tint={0.82}>
              <h2 className="mb-3 text-[15px] font-medium">Профиль производительности</h2>
              <ProfilesList />
            </GlassCard>
            <div className="space-y-5">
              <GlassCard className="p-5" tint={0.82}>
                <h2 className="mb-3 text-[15px] font-medium">Ваш компьютер</h2>
                <Specs />
              </GlassCard>
              <GlassCard className="p-5" tint={0.82}>
                <h2 className="mb-3 text-[15px] font-medium">Опции запуска</h2>
                <Options />
              </GlassCard>
            </div>
            <div className="col-span-2 flex gap-3">
              <GlassButton material="tinted" size="lg" className="bg-emerald-500 text-white">Запустить Roblox</GlassButton>
              <GlassButton size="lg">Обновить</GlassButton>
              <GlassButton size="lg">Скачать Roblox</GlassButton>
            </div>
          </div>
        ) : tab === 'dns' ? (
          <GlassCard className="p-5" tint={0.82}>
            <h2 className="mb-3 text-[15px] font-medium">DNS для Roblox</h2>
            <div className="grid grid-cols-2 gap-2">
              {DNS.map((d, i) => (
                <div key={d.ip} className={`flex justify-between rounded-2xl border px-4 py-3 ${i === 0 ? 'border-white/50 bg-white/20' : 'border-white/10 bg-white/5'}`}>
                  <span className="text-sm">{d.name} · {d.ip}</span>
                  <span className="text-sm text-emerald-300">{d.ms}</span>
                </div>
              ))}
            </div>
          </GlassCard>
        ) : (
          <GlassCard className="p-5" tint={0.82}>
            <h2 className="mb-3 text-[15px] font-medium">Лог запуска</h2>
            <LogLines />
          </GlassCard>
        )}
      </div>
    </Bg>
  )
}

/* 2. Сайдбар слева */
function V2() {
  const items = ['Запуск', 'DNS', 'Лог', 'Настройки']
  return (
    <Bg>
      <div className="flex min-h-dvh">
        <aside className="w-[240px] shrink-0 border-r border-white/10 bg-white/5 p-6 backdrop-blur-xl">
          <Logo small />
          <nav className="mt-8 space-y-2">
            {items.map((it, i) => (
              <div key={it} className={`rounded-2xl px-4 py-2.5 text-sm ${i === 0 ? 'bg-white/20 font-medium' : 'text-slate-200'}`}>{it}</div>
            ))}
          </nav>
          <div className="mt-8">
            <Options />
          </div>
        </aside>
        <main className="flex-1 p-8">
          <div className="mb-6 flex items-center justify-between">
            <h1 className="text-2xl font-semibold">Запуск Roblox</h1>
            <GlassButton material="tinted" size="lg" className="bg-emerald-500 text-white">Запустить</GlassButton>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {PROFILES.map((p, i) => (
              <GlassCard key={p.name} className="p-5" tint={0.8}>
                <div className="flex items-center justify-between">
                  <span className="text-base font-medium">{p.name}</span>
                  {i === 0 ? <GlassBadge>выбран</GlassBadge> : null}
                </div>
                <p className="mt-2 text-sm text-slate-200">{p.note}</p>
              </GlassCard>
            ))}
          </div>
          <GlassCard className="mt-4 p-5" tint={0.8}>
            <h2 className="mb-2 text-sm font-medium">Ваш компьютер</h2>
            <Specs />
          </GlassCard>
        </main>
      </div>
    </Bg>
  )
}

/* 3. Бенто-сетка */
function V3() {
  return (
    <Bg>
      <div className="mx-auto max-w-[1120px] px-8 py-8">
        <div className="mb-5 flex items-center justify-between">
          <Logo />
          <GlassBadge>Готов к запуску</GlassBadge>
        </div>
        <div className="grid grid-cols-4 grid-rows-2 gap-4">
          <GlassCard className="col-span-2 row-span-2 flex flex-col justify-between p-6" tint={0.85}>
            <div>
              <h1 className="text-3xl font-semibold">Старый ПК</h1>
              <p className="mt-2 text-sm text-white">45 fps · тени и постобработка выключены</p>
            </div>
            <GlassButton material="tinted" size="xl" className="w-full bg-emerald-500 text-lg text-white">Запустить Roblox</GlassButton>
          </GlassCard>
          <GlassCard className="col-span-2 p-5" tint={0.82}>
            <h2 className="mb-2 text-sm font-medium">Профили</h2>
            <div className="grid grid-cols-2 gap-2">
              {PROFILES.map((p, i) => (
                <div key={p.name} className={`rounded-xl border px-3 py-2 text-sm ${i === 0 ? 'border-white/50 bg-white/20' : 'border-white/10 bg-white/5'}`}>{p.name}</div>
              ))}
            </div>
          </GlassCard>
          <GlassCard className="p-5" tint={0.82}>
            <h2 className="mb-2 text-sm font-medium">DNS</h2>
            <p className="text-2xl font-semibold">12 мс</p>
            <p className="text-xs text-slate-200">Cloudflare 1.1.1.1</p>
          </GlassCard>
          <GlassCard className="p-5" tint={0.82}>
            <h2 className="mb-2 text-sm font-medium">Лог</h2>
            <LogLines n={3} />
          </GlassCard>
        </div>
      </div>
    </Bg>
  )
}

/* 4. Пульт по центру */
function V4() {
  return (
    <Bg>
      <div className="flex min-h-dvh items-center justify-center p-8">
        <GlassCard className="w-[560px] p-8 text-center" tint={0.86}>
          <div className="flex justify-center"><Logo /></div>
          <p className="mt-6 text-sm text-slate-200">Профиль производительности</p>
          <h1 className="mt-1 text-3xl font-semibold">Старый ПК</h1>
          <div className="mt-5 flex justify-center gap-2">
            {['Старый ПК', 'Баланс', 'Новый ПК'].map((p, i) => (
              <span key={p} className={`rounded-full border px-3 py-1 text-xs ${i === 0 ? 'border-white/60 bg-white/25' : 'border-white/15 bg-white/5'}`}>{p}</span>
            ))}
          </div>
          <div className="mt-7">
            <GlassButton material="tinted" size="xl" className="w-full bg-emerald-500 text-lg text-white">Запустить Roblox</GlassButton>
          </div>
          <div className="mt-4 flex justify-center gap-3">
            <GlassButton size="sm">Обновить</GlassButton>
            <GlassButton size="sm">DNS 1.1.1.1 · 12 мс</GlassButton>
          </div>
          <div className="mt-6 text-left"><Options /></div>
        </GlassCard>
      </div>
    </Bg>
  )
}

/* 5. Дашборд с виджетами */
function V5() {
  const kpis = [
    ['FPS-цель', '45'],
    ['Пинг DNS', '12 мс'],
    ['Roblox', 'Найден'],
    ['Сторож', 'Включён'],
  ]
  return (
    <Bg>
      <div className="mx-auto max-w-[1160px] px-8 py-7">
        <div className="mb-5 flex items-center justify-between">
          <Logo />
          <div className="flex gap-2">
            <GlassButton size="sm">Обновить</GlassButton>
            <GlassButton material="tinted" size="sm" className="bg-emerald-500 text-white">Запустить Roblox</GlassButton>
          </div>
        </div>
        <div className="mb-4 grid grid-cols-4 gap-4">
          {kpis.map(([k, v]) => (
            <GlassCard key={k} className="p-4" tint={0.8}>
              <p className="text-xs text-slate-200">{k}</p>
              <p className="mt-1 text-2xl font-semibold">{v}</p>
            </GlassCard>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-4">
          <GlassCard className="col-span-2 p-5" tint={0.82}>
            <h2 className="mb-3 text-sm font-medium">Профили</h2>
            <div className="grid grid-cols-2 gap-2">
              {PROFILES.map((p, i) => (
                <div key={p.name} className={`rounded-2xl border p-3 ${i === 0 ? 'border-white/50 bg-white/20' : 'border-white/10 bg-white/5'}`}>
                  <div className="text-sm font-medium">{p.name}</div>
                  <div className="text-xs text-slate-200">{p.note}</div>
                </div>
              ))}
            </div>
          </GlassCard>
          <GlassCard className="p-5" tint={0.82}>
            <h2 className="mb-3 text-sm font-medium">Лог</h2>
            <LogLines n={4} />
          </GlassCard>
        </div>
      </div>
    </Bg>
  )
}

/* 6. Сплит 50/50: запуск слева, лог справа */
function V6() {
  return (
    <Bg>
      <div className="grid min-h-dvh grid-cols-2">
        <div className="flex flex-col justify-between p-9">
          <Logo />
          <div>
            <p className="text-sm text-slate-200">Профиль</p>
            <h1 className="mt-1 text-4xl font-semibold">Старый ПК</h1>
            <p className="mt-2 text-sm text-white">45 fps · тени выключены</p>
            <div className="mt-6 flex gap-3">
              <GlassButton material="tinted" size="xl" className="bg-emerald-500 text-white">Запустить</GlassButton>
              <GlassButton size="xl">Обновить</GlassButton>
            </div>
          </div>
          <div className="flex gap-2">
            {PROFILES.slice(0, 3).map((p, i) => (
              <span key={p.name} className={`rounded-full border px-3 py-1 text-xs ${i === 0 ? 'border-white/60 bg-white/25' : 'border-white/15 bg-white/5'}`}>{p.name}</span>
            ))}
          </div>
        </div>
        <GlassCard className="m-6 flex flex-col p-6" tint={0.85}>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-medium">Журнал запуска</h2>
            <GlassBadge>live</GlassBadge>
          </div>
          <LogLines n={5} />
          <div className="mt-auto rounded-2xl border border-white/10 bg-black/30 p-4 font-mono text-xs text-white">
            C:\Users\Player\AppData\Roaming\RBXHelper\logs\launch.log
          </div>
        </GlassCard>
      </div>
    </Bg>
  )
}

/* 7. Вертикальный рейл вкладок */
function V7() {
  const [tab, setTab] = useState<string>('dns')
  return (
    <Bg>
      <div className="mx-auto flex max-w-[1100px] gap-6 px-8 py-8">
        <GlassCard className="flex w-[180px] shrink-0 flex-col p-4" tint={0.8}>
          <Logo small />
          <div className="mt-6">
            <GlassTabs options={TABS} value={tab} onValueChange={setTab} aria-label="Разделы" orientation="vertical" className="w-full" />
          </div>
        </GlassCard>
        <div className="flex-1">
          {tab === 'dns' ? (
            <GlassCard className="p-6" tint={0.84}>
              <div className="mb-4 flex items-center justify-between">
                <h1 className="text-xl font-semibold">DNS для Roblox</h1>
                <GlassBadge>только РФ</GlassBadge>
              </div>
              <div className="space-y-2">
                {DNS.map((d, i) => (
                  <div key={d.ip} className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${i === 0 ? 'border-white/50 bg-white/20' : 'border-white/10 bg-white/5'}`}>
                    <span className="text-sm">{d.name}</span>
                    <span className="text-xs text-slate-200">{d.ip}</span>
                    <span className="text-sm text-emerald-300">{d.ms}</span>
                  </div>
                ))}
              </div>
              <div className="mt-5 flex gap-3">
                <GlassButton material="tinted" className="bg-sky-500 text-white">Применить DNS</GlassButton>
                <GlassButton>Сбросить</GlassButton>
              </div>
            </GlassCard>
          ) : tab === 'log' ? (
            <GlassCard className="p-6" tint={0.84}>
              <h1 className="mb-4 text-xl font-semibold">Лог</h1>
              <LogLines />
            </GlassCard>
          ) : (
            <GlassCard className="p-6" tint={0.84}>
              <h1 className="mb-4 text-xl font-semibold">Запуск</h1>
              <ProfilesList />
              <div className="mt-5">
                <GlassButton material="tinted" size="lg" className="bg-emerald-500 text-white">Запустить Roblox</GlassButton>
              </div>
            </GlassCard>
          )}
        </div>
      </div>
    </Bg>
  )
}

/* 8. Минимализм: одна большая кнопка */
function V8() {
  return (
    <Bg>
      <div className="flex min-h-dvh flex-col items-center justify-center gap-6 p-8 text-center">
        <Logo />
        <GlassButton material="tinted" size="xl" className="bg-emerald-500 px-12 text-2xl text-white">
          Запустить Roblox
        </GlassButton>
        <div className="flex gap-2">
          {['Старый ПК', 'DNS 1.1.1.1', 'Авто-обновление'].map((c, i) => (
            <span key={c} className={`rounded-full border px-4 py-1.5 text-xs ${i === 0 ? 'border-white/60 bg-white/25' : 'border-white/15 bg-white/5'}`}>{c}</span>
          ))}
        </div>
        <p className="max-w-md text-sm text-white">Профиль «Старый ПК»: 45 fps, тени выключены. Roblox найден, версия актуальна.</p>
      </div>
    </Bg>
  )
}

/* 9. DNS-плитки как главный экран */
function V9() {
  return (
    <Bg>
      <div className="mx-auto max-w-[1120px] px-8 py-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-widest text-slate-200">DNS для Roblox</p>
            <h1 className="mt-1 text-3xl font-semibold">Выберите сервер</h1>
          </div>
          <div className="flex gap-2">
            <GlassBadge>только РФ</GlassBadge>
            <GlassButton size="sm">Проверить пинг</GlassButton>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-4">
          {DNS.map((d, i) => (
            <GlassCard key={d.ip} className={`p-5 ${i === 0 ? 'ring-2 ring-white/50' : ''}`} tint={i === 0 ? 0.9 : 0.78}>
              <div className="flex items-center justify-between">
                <span className="text-base font-medium">{d.name}</span>
                <span className="text-sm text-emerald-300">{d.ms}</span>
              </div>
              <p className="mt-3 font-mono text-lg">{d.ip}</p>
              <p className="mt-1 text-xs text-slate-200">{i === 0 ? 'выбран' : 'нажмите, чтобы выбрать'}</p>
            </GlassCard>
          ))}
        </div>
        <div className="mt-6 flex gap-3">
          <GlassButton material="tinted" size="lg" className="bg-sky-500 text-white">Применить DNS</GlassButton>
          <GlassButton size="lg">Сбросить на автоматический</GlassButton>
        </div>
      </div>
    </Bg>
  )
}

/* 10. Консоль: лог на весь экран */
function V10() {
  return (
    <Bg>
      <div className="mx-auto max-w-[1120px] px-8 py-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Logo small />
          <div className="flex flex-wrap gap-2">
            <GlassButton size="sm">Обновить</GlassButton>
            <GlassButton size="sm">DNS</GlassButton>
            <GlassButton material="tinted" size="sm" className="bg-emerald-500 text-white">Запустить Roblox</GlassButton>
          </div>
        </div>
        <GlassCard className="p-6" tint={0.88}>
          <div className="mb-4 flex items-center justify-between">
            <h1 className="text-lg font-semibold">Консоль</h1>
            <span className="font-mono text-xs text-slate-200">launch.log</span>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/40 p-5">
            <div className="space-y-2 font-mono text-[13px]">
              <div className="text-slate-300">$ RBXHelper --profile old-pc --dns 1.1.1.1</div>
              <LogLines n={5} />
              <div className="text-emerald-300">[+] Готово: Roblox запущен, сторож активен</div>
            </div>
          </div>
        </GlassCard>
        <div className="mt-4 grid grid-cols-3 gap-4">
          <GlassCard className="p-4" tint={0.78}><p className="text-xs text-slate-200">Профиль</p><p className="text-lg font-medium">Старый ПК</p></GlassCard>
          <GlassCard className="p-4" tint={0.78}><p className="text-xs text-slate-200">DNS</p><p className="text-lg font-medium">1.1.1.1 · 12 мс</p></GlassCard>
          <GlassCard className="p-4" tint={0.78}><p className="text-xs text-slate-200">Сторож процессов</p><p className="text-lg font-medium">Включён</p></GlassCard>
        </div>
      </div>
    </Bg>
  )
}

const VARIANTS = [V1, V2, V3, V4, V5, V6, V7, V8, V9, V10]

export default function VariantsPage() {
  const n = Number(new URLSearchParams(window.location.search).get('v') || '1')
  const Current = VARIANTS[Math.min(Math.max(n, 1), 10) - 1]
  return <Current />
}
