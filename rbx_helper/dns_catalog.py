"""Большой каталог DNS-серверов для RBX Helper.

Собраны общеизвестные публичные резолверы (Cloudflare, Google, Quad9, AdGuard,
DNS.WATCH, Mullvad, ControlD, Comss, Yandex и другие) с их IPv4/IPv6-адресами,
шаблонами DNS-over-HTTPS и хостами для «Частного DNS» на Android.
Серверы, помеченные как «народные» (для РФ), рекомендуются сообществом: программа
проверяет каждый пингом перед применением, поэтому устаревший адрес не сломает
настройки — просто будет предложен другой.
"""
from __future__ import annotations

import ipaddress
from dataclasses import dataclass


@dataclass(frozen=True)
class DnsServer:
    name: str
    ipv4: tuple[str, ...] = ()
    ipv6: tuple[str, ...] = ()
    doh: str = ""      # URL-шаблон DNS-over-HTTPS для Windows 11
    dot: str = ""      # имя хоста DNS-over-TLS / «Частный DNS» на Android
    category: str = "general"

    @property
    def label(self) -> str:
        parts = [self.name, " / ".join(self.ipv4) or "—"]
        if self.ipv6:
            parts.append("v6: " + ", ".join(self.ipv6))
        return "  |  ".join(parts)


def v4(*addresses: str) -> tuple[str, ...]:
    for address in addresses:
        ipaddress.IPv4Address(address)  # бросит ошибку, если адрес неверный
    return tuple(addresses)


def v6(*addresses: str) -> tuple[str, ...]:
    for address in addresses:
        ipaddress.IPv6Address(address)  # бросит ошибку, если адрес неверный
    return tuple(addresses)


GENERAL: list[DnsServer] = [
    DnsServer("Cloudflare (рекомендуется)", v4("1.1.1.1", "1.0.0.1"),
              v6("2606:4700:4700::1111", "2606:4700:4700::1001"),
              "https://cloudflare-dns.com/dns-query", "one.one.one.one"),
    DnsServer("Google Public DNS", v4("8.8.8.8", "8.8.4.4"),
              v6("2001:4860:4860::8888", "2001:4860:4860::8844"),
              "https://dns.google/dns-query", "dns.google"),
    DnsServer("Quad9", v4("9.9.9.9", "149.112.112.112"),
              v6("2620:fe::fe", "2620:fe::9"),
              "https://dns.quad9.net/dns-query", "dns.quad9.net"),
    DnsServer("OpenDNS", v4("208.67.222.222", "208.67.220.220"),
              v6("2620:0:ccc::2", "2620:0:ccd::2"),
              "https://doh.opendns.com/dns-query"),
    DnsServer("AdGuard (без фильтрации)", v4("94.140.14.140", "94.140.14.141"),
              v6("2a10:50c0::1:ff", "2a10:50c0::2:ff"),
              "https://unfiltered.adguard-dns.com/dns-query", "unfiltered.adguard-dns.com"),
    DnsServer("Mullvad DNS", v4("194.242.2.2"),
              v6("2a07:e340::2"),
              "https://dns.mullvad.net/dns-query", "dns.mullvad.net"),
    DnsServer("ControlD (без фильтрации)", v4("76.76.2.0", "76.76.10.0"),
              v6("2606:1a40::", "2606:1a40:1::"),
              "https://freedns.controld.com/p0", "p0.freedns.controld.com"),
    DnsServer("DNS.WATCH (Германия)", v4("84.200.69.80", "84.200.70.40")),
    DnsServer("Digitale Gesellschaft (Швейцария)", v4("185.95.218.42", "185.95.218.43"),
              "https://dns.digitale-gesellschaft.ch/dns-query"),
    DnsServer("CIRA Canadian Shield (Канада)", v4("149.112.121.10", "149.112.122.10")),
    DnsServer("SafeDNS", v4("195.46.39.39", "195.46.39.40")),
    DnsServer("Verisign Public DNS", v4("64.6.64.6", "64.6.65.6")),
    DnsServer("Hurricane Electric", v4("74.82.42.42")),
]

FAMILY: list[DnsServer] = [
    DnsServer("Cloudflare Family (вредоносные сайты)", v4("1.1.1.2", "1.0.0.2"),
              v6("2606:4700:4700::1112", "2606:4700:4700::1002"),
              "https://security.cloudflare-dns.com/dns-query", "security.cloudflare-dns.com"),
    DnsServer("Cloudflare Family (вредоносные + 18+)", v4("1.1.1.3", "1.0.0.3"),
              v6("2606:4700:4700::1113", "2606:4700:4700::1003"),
              "https://family.cloudflare-dns.com/dns-query", "family.cloudflare-dns.com"),
    DnsServer("Quad9 (блокировка вредоносного)", v4("9.9.9.9", "149.112.112.112"),
              v6("2620:fe::fe", "2620:fe::9"),
              "https://dns.quad9.net/dns-query", "dns.quad9.net"),
    DnsServer("Quad9 (без DNSSEC/ECS)", v4("9.9.9.11", "149.112.112.11"),
              v6("2620:fe::11", "2620:fe::12"),
              "https://dns11.quad9.net/dns-query", "dns11.quad9.net"),
    DnsServer("Quad9 (только проверенные домены)", v4("9.9.9.12", "149.112.112.12"),
              "https://dns12.quad9.net/dns-query", "dns12.quad9.net"),
    DnsServer("AdGuard Family (вредоносные + 18+)", v4("94.140.14.15", "94.140.15.16"),
              v6("2a10:50c0::bad1:ff", "2a10:50c0::bad2:ff"),
              "https://family.adguard-dns.com/dns-query", "family.adguard-dns.com"),
    DnsServer("OpenDNS FamilyShield (18+ блокировка)", v4("208.67.222.123", "208.67.220.123"),
              "https://doh.familyshield.opendns.com/dns-query"),
    DnsServer("CleanBrowsing Family (18+ блокировка)", v4("185.228.168.168", "185.228.169.168"),
              v6("2a0d:2a00:1::", "2a0d:2a00:2::"),
              "https://doh.cleanbrowsing.org/doh/family-filter/",
              "family-filter.dns.cleanbrowsing.org"),
    DnsServer("CleanBrowsing Security", v4("185.228.168.9", "185.228.169.9"),
              "https://doh.cleanbrowsing.org/doh/security-filter/",
              "security-filter.dns.cleanbrowsing.org"),
    DnsServer("CleanBrowsing Adult (без 18+)", v4("185.228.168.10", "185.228.169.11"),
              "https://doh.cleanbrowsing.org/doh/adult-filter/",
              "adult-filter.dns.cleanbrowsing.org"),
]

NO_ADS: list[DnsServer] = [
    DnsServer("AdGuard (без рекламы)", v4("94.140.14.14", "94.140.15.15"),
              v6("2a10:50c0::ad1:ff", "2a10:50c0::ad2:ff"),
              "https://dns.adguard-dns.com/dns-query", "dns.adguard-dns.com"),
    DnsServer("AdGuard (без рекламы, нефильтрующий)", v4("94.140.14.140", "94.140.14.141"),
              v6("2a10:50c0::1:ff", "2a10:50c0::2:ff"),
              "https://unfiltered.adguard-dns.com/dns-query", "unfiltered.adguard-dns.com"),
    DnsServer("dns0.eu Zero (агрессивная блокировка)", v4("193.110.81.1", "193.110.81.255"),
              v6("2a0f:fc80::1", "2a0f:fc80::ffff"),
              "https://zero.dns0.eu/", "zero.dns0.eu"),
]

RUSSIA: list[DnsServer] = [
    DnsServer("Yandex Basic (быстрый в РФ)", v4("77.88.8.8", "77.88.8.1"),
              v6("2a02:6b8::feed:0ff", "2a02:6b8:0:1::feed:0ff"),
              "https://common.dot.dns.yandex.net", "common.dot.dns.yandex.net"),
    DnsServer("Yandex Safe", v4("77.88.8.88", "77.88.8.2"),
              "https://safe.dot.dns.yandex.net", "safe.dot.dns.yandex.net"),
    DnsServer("Yandex Family", v4("77.88.8.7", "77.88.8.3"),
              "https://family.dot.dns.yandex.net", "family.dot.dns.yandex.net"),
    DnsServer("Comss.one (обход блокировок, РФ)", v4("83.220.169.155", "83.220.169.9"),
              "https://dns.comss.one/dns-query", "dns.comss.one"),
    DnsServer("Comss.one Game DNS (для игр, РФ)", v4("83.220.169.163", "83.220.169.165"),
              "https://game.comss.one/dns-query", "game.comss.one"),
    DnsServer("Comss.one Family (для детей, РФ)", v4("83.220.169.166", "83.220.169.167"),
              "https://family.comss.one/dns-query", "family.comss.one"),
    DnsServer("SkyDNS (РФ, семейный)", v4("193.58.251.251")),
    DnsServer("Cloudflare (часто работает из РФ)", v4("1.1.1.1", "1.0.0.1"),
              v6("2606:4700:4700::1111", "2606:4700:4700::1001"),
              "https://cloudflare-dns.com/dns-query", "one.one.one.one"),
    DnsServer("Google (часто работает из РФ)", v4("8.8.8.8", "8.8.4.4"),
              v6("2001:4860:4860::8888", "2001:4860:4860::8844"),
              "https://dns.google/dns-query", "dns.google"),
    DnsServer("OpenDNS (проверенный зарубежный)", v4("208.67.222.222", "208.67.220.220"),
              v6("2620:0:ccc::2", "2620:0:ccd::2"),
              "https://doh.opendns.com/dns-query"),
]

LOW_LATENCY: list[DnsServer] = [
    DnsServer("Cloudflare (обычно самый быстрый)", v4("1.1.1.1", "1.0.0.1"),
              v6("2606:4700:4700::1111", "2606:4700:4700::1001"),
              "https://cloudflare-dns.com/dns-query", "one.one.one.one"),
    DnsServer("Google (стабильный, быстрый)", v4("8.8.8.8", "8.8.4.4"),
              v6("2001:4860:4860::8888", "2001:4860:4860::8844"),
              "https://dns.google/dns-query", "dns.google"),
    DnsServer("Quad9 (низкий пинг)", v4("9.9.9.9", "149.112.112.112"),
              v6("2620:fe::fe", "2620:fe::9"),
              "https://dns.quad9.net/dns-query", "dns.quad9.net"),
    DnsServer("Level3", v4("4.2.2.1", "4.2.2.2")),
    DnsServer("Level3 (альтернативный)", v4("4.2.2.3", "4.2.2.4")),
    DnsServer("ControlD (быстрый)", v4("76.76.2.0", "76.76.10.0"),
              v6("2606:1a40::", "2606:1a40:1::"),
              "https://freedns.controld.com/p0", "p0.freedns.controld.com"),
    DnsServer("Verisign (низкий пинг)", v4("64.6.64.6", "64.6.65.6")),
    DnsServer("Hurricane Electric (низкий пинг)", v4("74.82.42.42")),
]

PRIVACY: list[DnsServer] = [
    DnsServer("Mullvad (без журналов)", v4("194.242.2.2"),
              v6("2a07:e340::2"),
              "https://dns.mullvad.net/dns-query", "dns.mullvad.net"),
    DnsServer("dns0.eu (без журналов)", v4("193.110.81.0", "193.110.81.254"),
              v6("2a0f:fc80::", "2a0f:fc81::"),
              "https://dns0.eu/", "dns0.eu"),
    DnsServer("Digitale Gesellschaft (без журналов)", v4("185.95.218.42", "185.95.218.43"),
              "https://dns.digitale-gesellschaft.ch/dns-query"),
    DnsServer("Quad9 (без журналов)", v4("9.9.9.9", "149.112.112.112"),
              v6("2620:fe::fe", "2620:fe::9"),
              "https://dns.quad9.net/dns-query", "dns.quad9.net"),
]

IPV6_ONLY: list[DnsServer] = [
    DnsServer("Cloudflare IPv6", (), v6("2606:4700:4700::1111", "2606:4700:4700::1001"),
              "https://cloudflare-dns.com/dns-query", "one.one.one.one"),
    DnsServer("Google IPv6", (), v6("2001:4860:4860::8888", "2001:4860:4860::8844"),
              "https://dns.google/dns-query", "dns.google"),
    DnsServer("Quad9 IPv6", (), v6("2620:fe::fe", "2620:fe::9"),
              "https://dns.quad9.net/dns-query", "dns.quad9.net"),
    DnsServer("AdGuard IPv6", (), v6("2a10:50c0::ad1:ff", "2a10:50c0::ad2:ff"),
              "https://dns.adguard-dns.com/dns-query", "dns.adguard-dns.com"),
    DnsServer("OpenDNS IPv6", (), v6("2620:0:ccc::2", "2620:0:ccd::2"),
              "https://doh.opendns.com/dns-query"),
]

ALL: list[DnsServer] = GENERAL + FAMILY + NO_ADS + RUSSIA + LOW_LATENCY + PRIVACY + IPV6_ONLY

CATEGORIES: dict[str, str] = {
    "general": "Общие / универсальные",
    "family": "Семейные (защита детей)",
    "no-ads": "Без рекламы",
    "russia": "Для России (Roblox и игры)",
    "low-latency": "Быстрые / низкий пинг",
    "privacy": "Приватные (без журналов)",
    "ipv6-only": "Только IPv6",
}


def all_servers() -> list[DnsServer]:
    return list(ALL)


def find_server(name: str) -> DnsServer | None:
    for server in all_servers():
        if server.name == name:
            return server
    return None


def default_server() -> DnsServer:
    return find_server("Cloudflare (рекомендуется)") or all_servers()[0]


def russia_recommended() -> list[DnsServer]:
    """Лучшие варианты для доступа к Roblox из РФ по опыту сообщества."""
    recommended_names = [
        "Comss.one Game DNS (для игр, РФ)",
        "Comss.one (обход блокировок, РФ)",
        "Yandex Basic (быстрый в РФ)",
        "Cloudflare (часто работает из РФ)",
        "Google (часто работает из РФ)",
        "OpenDNS (проверенный зарубежный)",
    ]
    found = [find_server(name) for name in recommended_names]
    return [server for server in found if server is not None]
