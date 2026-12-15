import { GlassBadge } from './components/liquid-glass/glass-badge'
import { GlassCard } from './components/liquid-glass/glass-card'
import { Link } from './router'

const SECTIONS: { title: string; items: { term: string; text: string }[] }[] = [
  {
    title: 'Запуск',
    items: [
      {
        term: 'Профили производительности',
        text: '«Старый ПК» выключает тени и постобработку и ставит 45 fps, «Баланс» — 60 fps, «Новый ПК» — 120 fps. Флаги пишутся в ClientSettings\\ClientAppSettings.json установленного Roblox.',
      },
      {
        term: 'Логи запуска',
        text: 'Если Roblox не запустился, причина попадает на вкладку «Лог» и в файл %APPDATA%\\RBXHelper\\logs: там же путь к подробной трассировке ошибки.',
      },
      {
        term: 'Авто-обновление',
        text: 'При запуске программа сравнивает установленную версию с актуальной и предлагает обновить её официальным установщиком.',
      },
      {
        term: 'Если Roblox не найден',
        text: 'Появляется предложение скачать официальный установщик одним нажатием; ссылка на файл всегда есть в логе.',
      },
    ],
  },
  {
    title: 'DNS для Roblox',
    items: [
      {
        term: 'Каталог серверов',
        text: 'Серверы разбиты по категориям: общие, семейные, без рекламы, для России, быстрые, приватные. Для каждого указаны IPv4, IPv6, поддержка DoH и хост для «Частного DNS» на Android.',
      },
      {
        term: 'Проверка пингом',
        text: 'Перед применением программа отправляет настоящий DNS-запрос и показывает время ответа в миллисекундах: мёртвый сервер выбрать не получится.',
      },
      {
        term: 'Применение и откат',
        text: 'На Windows DNS ставится через PowerShell с правами администратора, при поддержке включается DNS-over-HTTPS. Кнопка сброса возвращает автоматические DNS провайдера.',
      },
      {
        term: 'hosts',
        text: 'Дополнительно домены Roblox можно закрепить в файле hosts — помогает, когда смены DNS недостаточно. Закрепление снимается одной кнопкой.',
      },
    ],
  },
  {
    title: 'Сторож процессов',
    items: [
      {
        term: 'Закрытие в фоне',
        text: 'После запуска игры сторож проверяет процессы Roblox. Если окно игры закрыто, а процессы остались, они завершаются — память и трафик не тратятся впустую.',
      },
      {
        term: 'Ручная очистка',
        text: 'Кнопка «Закрыть фоновые процессы Roblox» делает то же самое сразу, без ожидания.',
      },
    ],
  },
]

export default function DocsPage() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-10 h-80 w-80 rounded-full bg-indigo-600/45" />
        <div className="absolute right-[-60px] top-40 h-96 w-96 rounded-full bg-cyan-500/30" />
        <div className="absolute bottom-[-120px] left-1/3 h-96 w-96 rounded-full bg-emerald-500/25" />
      </div>

      <main className="relative mx-auto flex max-w-[900px] flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/start" className="text-[20px] text-slate-200 hover:text-white">
              ← RBX Helper
            </Link>
            <GlassBadge>документация</GlassBadge>
          </div>
          <Link to="/start" className="text-[13px] text-slate-300 hover:text-white">
            Открыть программу
          </Link>
        </header>

        <h1 className="text-[28px] font-medium tracking-tight text-white">Как работает RBX Helper</h1>
        <p className="max-w-[70ch] text-[14px] text-slate-300">
          Программа помогает запустить Roblox на слабом и на новом компьютере, подсказывает DNS-серверы
          для игроков из России и не даёт Roblox остаться в фоне после закрытия окна игры.
        </p>

        {SECTIONS.map((section) => (
          <GlassCard key={section.title} className="p-5" tint={0.82}>
            <h2 className="mb-3 text-[16px] font-medium text-white">{section.title}</h2>
            <dl className="flex flex-col gap-3">
              {section.items.map((item) => (
                <div key={item.term}>
                  <dt className="text-[14px] text-slate-100">{item.term}</dt>
                  <dd className="mt-0.5 text-[13px] leading-6 text-slate-300">{item.text}</dd>
                </div>
              ))}
            </dl>
          </GlassCard>
        ))}

        <GlassCard className="p-5" tint={0.82}>
          <h2 className="mb-3 text-[16px] font-medium text-white">Где что лежит</h2>
          <dl className="flex flex-col gap-3">
            <div>
              <dt className="text-[14px] text-slate-100">Оконная версия</dt>
              <dd className="mt-0.5 text-[13px] leading-6 text-slate-300">
                Python-приложение в папке rbx_helper: запуск «Запуск RBX Helper.bat», сборка EXE —
                «Сборка EXE.bat».
              </dd>
            </div>
            <div>
              <dt className="text-[14px] text-slate-100">Этот интерфейс</dt>
              <dd className="mt-0.5 text-[13px] leading-6 text-slate-300">
                Папка ui на React 19, Tailwind 4 и компонентах liquid-glass. Данные пока
                демонстрационные, подключение к Python-ядру — следующий шаг.
              </dd>
            </div>
            <div>
              <dt className="text-[14px] text-slate-100">Логи</dt>
              <dd className="mt-0.5 text-[13px] leading-6 text-slate-300">
                %APPDATA%\RBXHelper\logs — журнал запусков и отдельные файлы с трассировкой ошибок.
              </dd>
            </div>
          </dl>
        </GlassCard>

        <footer className="text-[12px] text-slate-400">
          Интерфейс на Liquid Glass · MIT
        </footer>
      </main>
    </div>
  )
}
