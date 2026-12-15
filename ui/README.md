# RBX Helper UI — Liquid Glass

Интерфейс RBX Helper на React 19 + Tailwind 4 и компонентах
[liquid-glass](https://github.com/bilalgursen/liquid-glass) (MIT, скопированы в
`src/components/liquid-glass`). Это начало сборки: экран уже собран и собирается
в статику, но данные пока демонстрационные.

## Запуск

```bash
cd ui
npm install
npm run dev      # http://localhost:5173
npm run build    # статика в ui/dist
```

## Что уже есть

- Вкладки «Запуск», «DNS для Roblox», «Лог» на GlassTabs.
- Профили производительности (старый ПК / баланс / новый ПК / без изменений).
- Список DNS-серверов с пингом и фильтром «только для РФ», карточка сервера с IPv4/IPv6/DoH.
- Переключатели авто-обновления, сторожа процессов и закрепления hosts.
- Лог в формате Python-версии: `[i]`, `[+]`, `[!]`, `[X]`.

## Что дальше

1. Подключить Python-бэкенд RBX Helper (запуск, DNS, лог) — сейчас `src/data.ts` содержит демо-данные.
2. Заменить демо-пинг реальной проверкой через `rbx_helper.dns_service`.
3. Упаковать интерфейс в окно (WebView2) и связать с `%APPDATA%\RBXHelper`.

Файлы кита в `src/components/liquid-glass` не редактируются — обновляются копированием
из upstream.
