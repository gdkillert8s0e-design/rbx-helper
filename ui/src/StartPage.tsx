import { GlassBadge } from './components/liquid-glass/glass-badge'
import { GlassButton } from './components/liquid-glass/glass-button'
import { GlassCard } from './components/liquid-glass/glass-card'
import { Link } from './router'

const STEPS: { title: string; text: string }[] = [
  {
    title: '1. Скачайте RBXHelper',
    text: 'Готовый файл RBXHelper.exe лежит в папке bin этого репозитория (и в артефактах сборки GitHub Actions). Файл собирается из открытого кода, без установщика: просто запустите его.',
  },
  {
    title: '2. Запустите от имени администратора',
    text: 'Смена DNS и запись в hosts требуют прав администратора: Windows покажет запрос контроля учётных записей — это нормально. Для профилей производительности и логов достаточно обычного запуска.',
  },
  {
    title: '3. Выберите профиль и нажмите «Запустить Roblox»',
    text: 'Профиль «Старый ПК» подходит слабым машинам: тени и постобработка выключаются, FPS ограничен 45. «Баланс» — 60 fps, «Новый ПК» — 120 fps и полное качество.',
  },
  {
    title: '4. Если Roblox не открывается',
    text: 'Откройте вкладку «Лог»: там будет причина и путь к подробному файлу лога в %APPDATA%\\RBXHelper\\logs. Если Roblox не установлен, программа предложит скачать официальный установщик.',
  },
]

export default function StartPage() {
  return (
    <main className="relative min-h-dvh overflow-hidden bg-[#070b17] text-white">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-indigo-900/40 via-[#070b17] to-emerald-950/40" />
      <div className="relative mx-auto w-full max-w-3xl px-5 py-12 sm:px-8">
        <GlassBadge>Быстрый старт</GlassBadge>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">
          Как начать пользоваться RBX Helper
        </h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-slate-200">
          Четыре шага от скачивания до запуска Roblox. Подробности про DNS, FastFlags
          и сторож процессов — на странице документации.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/">
            <GlassButton>Открыть программу</GlassButton>
          </Link>
          <Link to="/docs">
            <GlassButton>Документация</GlassButton>
          </Link>
          <a
            href="https://github.com/gdkillert8s0e-design/rbx-helper/tree/main/bin"
            target="_blank"
            rel="noreferrer"
          >
            <GlassButton>Скачать RBXHelper.exe</GlassButton>
          </a>
        </div>

        <div className="mt-10 space-y-4">
          {STEPS.map((step) => (
            <GlassCard key={step.title} className="p-5" tint={0.85}>
              <h2 className="text-base font-semibold text-white">{step.title}</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-slate-200">{step.text}</p>
            </GlassCard>
          ))}
        </div>

        <p className="mt-10 text-[13px] text-slate-300">
          <Link to="/docs" className="hover:text-white">
            ← Как работает RBX Helper
          </Link>
        </p>
      </div>
    </main>
  )
}
