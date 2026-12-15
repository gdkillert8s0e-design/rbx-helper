// Демо-данные для интерфейса. Значения совпадают с каталогом Python
// (rbx_helper/dns_catalog.py); следующий шаг — загружать их из Python-бэкенда.

export type DnsServer = {
  id: string
  name: string
  category: string
  ipv4: string[]
  ipv6?: string[]
  doh?: string
  pingMs: number | null
  recommendedForRussia?: boolean
}

export const DNS_SERVERS: DnsServer[] = [
  {
    id: 'comss-game',
    name: 'Comss.one Game DNS',
    category: 'Для России (Roblox и игры)',
    ipv4: ['83.220.169.163', '83.220.169.165'],
    doh: 'https://game.comss.one/dns-query',
    pingMs: 9,
    recommendedForRussia: true,
  },
  {
    id: 'comss',
    name: 'Comss.one',
    category: 'Для России (Roblox и игры)',
    ipv4: ['83.220.169.155', '83.220.169.9'],
    doh: 'https://dns.comss.one/dns-query',
    pingMs: 11,
    recommendedForRussia: true,
  },
  {
    id: 'yandex',
    name: 'Yandex Basic',
    category: 'Для России (Roblox и игры)',
    ipv4: ['77.88.8.8', '77.88.8.1'],
    ipv6: ['2a02:6b8::feed:0ff', '2a02:6b8:0:1::feed:0ff'],
    doh: 'https://common.dot.dns.yandex.net',
    pingMs: 14,
    recommendedForRussia: true,
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    category: 'Общие / универсальные',
    ipv4: ['1.1.1.1', '1.0.0.1'],
    ipv6: ['2606:4700:4700::1111', '2606:4700:4700::1001'],
    doh: 'https://cloudflare-dns.com/dns-query',
    pingMs: 22,
    recommendedForRussia: true,
  },
  {
    id: 'google',
    name: 'Google Public DNS',
    category: 'Общие / универсальные',
    ipv4: ['8.8.8.8', '8.8.4.4'],
    ipv6: ['2001:4860:4860::8888', '2001:4860:4860::8844'],
    doh: 'https://dns.google/dns-query',
    pingMs: 27,
    recommendedForRussia: true,
  },
  {
    id: 'quad9',
    name: 'Quad9',
    category: 'Семейные (защита детей)',
    ipv4: ['9.9.9.9', '149.112.112.112'],
    ipv6: ['2620:fe::fe', '2620:fe::9'],
    doh: 'https://dns.quad9.net/dns-query',
    pingMs: 35,
  },
  {
    id: 'adguard',
    name: 'AdGuard (без рекламы)',
    category: 'Без рекламы',
    ipv4: ['94.140.14.14', '94.140.15.15'],
    ipv6: ['2a10:50c0::ad1:ff', '2a10:50c0::ad2:ff'],
    doh: 'https://dns.adguard-dns.com/dns-query',
    pingMs: 41,
  },
  {
    id: 'opendns',
    name: 'OpenDNS',
    category: 'Общие / универсальные',
    ipv4: ['208.67.222.222', '208.67.220.220'],
    ipv6: ['2620:0:ccc::2', '2620:0:ccd::2'],
    doh: 'https://doh.opendns.com/dns-query',
    pingMs: 48,
  },
  {
    id: 'mullvad',
    name: 'Mullvad DNS',
    category: 'Приватные (без журналов)',
    ipv4: ['194.242.2.2'],
    ipv6: ['2a07:e340::2'],
    doh: 'https://dns.mullvad.net/dns-query',
    pingMs: 63,
  },
  {
    id: 'dns0',
    name: 'dns0.eu',
    category: 'Приватные (без журналов)',
    ipv4: ['193.110.81.0', '193.110.81.254'],
    ipv6: ['2a0f:fc80::', '2a0f:fc81::'],
    doh: 'https://dns0.eu/',
    pingMs: 71,
  },
  {
    id: 'controld',
    name: 'ControlD',
    category: 'Быстрые / низкий пинг',
    ipv4: ['76.76.2.0', '76.76.10.0'],
    ipv6: ['2606:1a40::', '2606:1a40:1::'],
    doh: 'https://freedns.controld.com/p0',
    pingMs: 84,
  },
  {
    id: 'dnswatch',
    name: 'DNS.WATCH',
    category: 'Общие / универсальные',
    ipv4: ['84.200.69.80', '84.200.70.40'],
    pingMs: 92,
  },
]

export type Profile = 'old' | 'balanced' | 'new' | 'none'

export const PROFILES: { value: Profile; label: string; hint: string }[] = [
  { value: 'old', label: 'Старый ПК', hint: 'Максимум FPS: тени и постобработка выключены, 45 fps' },
  { value: 'balanced', label: 'Баланс', hint: '60 fps, среднее качество картинки' },
  { value: 'new', label: 'Новый ПК', hint: '120 fps, полное качество' },
  { value: 'none', label: 'Без изменений', hint: 'Не трогать настройки Roblox' },
]

export const PC_SPECS = [
  { label: 'Система', value: 'Windows 10 22H2' },
  { label: 'Процессор', value: 'Intel Core i3-4160' },
  { label: 'Память', value: '8 ГБ' },
  { label: 'Видеокарта', value: 'Intel HD Graphics 4400' },
]

export type LogEntry = { level: 'info' | 'ok' | 'warn' | 'error'; text: string }

export const DEMO_LOG: LogEntry[] = [
  { level: 'info', text: 'Запуск Roblox...' },
  { level: 'info', text: 'Найден Roblox: version-1a2b3c4d5e6f (C:\\Program Files (x86)\\Roblox\\Versions)' },
  { level: 'warn', text: 'Установлена version-1a2b3c4d5e6f, актуальная — version-9f8e7d6c5b4a.' },
  { level: 'ok', text: 'FastFlags применены (old): ClientAppSettings.json' },
  { level: 'ok', text: 'Roblox запущен (PID 8412). Сторож закрытия окна включён.' },
  { level: 'info', text: 'Фоновый процесс RobloxPlayerBeta (PID 8412) закрыт: окно игры уже закрыто.' },
]

export const RUSSIA_PRESET = DNS_SERVERS.filter((server) => server.recommendedForRussia)
