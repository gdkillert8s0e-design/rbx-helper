"""Сервис DNS для RBX Helper: проверка серверов, применение и откат настроек.

Работа с системой на Windows идёт через PowerShell (netsh/cmdlet'ы), на других
ОС функции возвращают понятную ошибку. Проверка «пинга» — настоящий DNS-запрос
по UDP 53 с замером времени ответа.
"""
from __future__ import annotations

import os
import random
import socket
import struct
import subprocess
import time
from dataclasses import dataclass
from pathlib import Path

from rbx_helper.dns_catalog import DnsServer

ROBLOX_HOSTS = [
    "roblox.com",
    "www.roblox.com",
    "web.roblox.com",
    "apis.roblox.com",
    "game.roblox.com",
    "gamejoin.roblox.com",
    "assetgame.roblox.com",
    "assetdelivery.roblox.com",
    "thumbnails.roblox.com",
    "avatar.roblox.com",
    "chat.roblox.com",
    "presence.roblox.com",
    "friends.roblox.com",
    "auth.roblox.com",
    "billing.roblox.com",
    "economy.roblox.com",
    "groups.roblox.com",
    "inventory.roblox.com",
    "notifications.roblox.com",
    "accountsettings.roblox.com",
    "clientsettings.roblox.com",
    "setup.rbxcdn.com",
    "static.rbxcdn.com",
]

HOSTS_BEGIN_MARK = "# ==== RBX Helper: начало ===="
HOSTS_END_MARK = "# ==== RBX Helper: конец ===="


def _hosts_path() -> Path:
    if os.name == "nt":
        root = os.environ.get("SystemRoot", r"C:\Windows")
        return Path(root) / "System32" / "drivers" / "etc" / "hosts"
    return Path("/etc/hosts")


def build_dns_query(name: str, query_id: int) -> bytes:
    """Собирает простой DNS-запрос типа A по имени."""
    header = struct.pack(">HHHHHH", query_id, 0x0100, 1, 0, 0, 0)
    question = b"".join(
        bytes([len(part)]) + part.encode("ascii") for part in name.split(".")
    ) + b"\x00"
    return header + question + struct.pack(">HH", 1, 1)  # A, IN


def parse_dns_a_answers(packet: bytes) -> list[str]:
    """Достаёт IPv4-адреса из ответа DNS (упрощённый парсер)."""
    addresses: list[str] = []
    if len(packet) < 12:
        return addresses
    answer_count = struct.unpack(">H", packet[6:8])[0]
    question_count = struct.unpack(">H", packet[4:6])[0]
    offset = 12
    # Пропускаем секцию вопросов.
    for _ in range(question_count):
        while offset < len(packet) and packet[offset] != 0:
            offset += packet[offset] + 1
        offset += 1  # нулевой байт конца имени
        offset += 4  # QTYPE + QCLASS
    for _ in range(answer_count):
        if offset >= len(packet):
            break
        if packet[offset] & 0xC0 == 0xC0:
            offset += 2
        else:
            while offset < len(packet) and packet[offset] != 0:
                offset += packet[offset] + 1
            offset += 1
        if offset + 10 > len(packet):
            break
        record_type, _cls, _ttl, rd_length = struct.unpack(">HHIH", packet[offset:offset + 10])
        offset += 10
        if record_type == 1 and rd_length == 4 and offset + 4 <= len(packet):
            addresses.append(socket.inet_ntoa(packet[offset:offset + 4]))
        offset += rd_length
    return addresses


def check_dns(server_ip: str, timeout: float = 2.0) -> tuple[bool, int]:
    """Проверяет DNS-сервер настоящим запросом. Возвращает (успех, мс)."""
    query_id = random.randint(1, 0xFFFF)
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.settimeout(timeout)
    try:
        start = time.monotonic()
        sock.sendto(build_dns_query("roblox.com", query_id), (server_ip, 53))
        data, _addr = sock.recvfrom(4096)
        elapsed_ms = int((time.monotonic() - start) * 1000)
        ok = bool(data) and bool(parse_dns_a_answers(data))
        return ok, elapsed_ms
    except (OSError, TimeoutError):
        return False, int(timeout * 1000)
    finally:
        sock.close()


@dataclass
class DnsCheckResult:
    server: DnsServer
    ok: bool
    ping_ms: int
    note: str = ""


def check_server(server: DnsServer, timeout: float = 2.0) -> DnsCheckResult:
    """Проверяет IPv4-адреса сервера и возвращает лучший результат."""
    candidates = list(server.ipv4) or list(server.ipv6)
    if not candidates:
        return DnsCheckResult(server, False, 0, "нет IP-адресов")
    best: DnsCheckResult | None = None
    for ip in candidates:
        ok, ms = check_dns(ip, timeout)
        result = DnsCheckResult(server, ok, ms, ip)
        if best is None:
            best = result
        elif ok and (not best.ok or ms < best.ping_ms):
            best = result
    return best  # type: ignore[return-value]


# ---------------------------------------------------------------------------
# Windows-часть: PowerShell
# ---------------------------------------------------------------------------

def get_adapters_script() -> str:
    """PowerShell-скрипт, который выводит активные сетевые адаптеры."""
    return (
        "Get-NetAdapter | Where-Object { $_.Status -eq 'Up' } | "
        "ForEach-Object { \"{0}|{1}\" -f $_.Name, $_.InterfaceDescription }"
    )


def parse_adapters(output: str) -> list[tuple[str, str]]:
    adapters: list[tuple[str, str]] = []
    for line in output.splitlines():
        line = line.strip()
        if "|" in line:
            name, description = line.split("|", 1)
            if name.strip():
                adapters.append((name.strip(), description.strip()))
    return adapters


def apply_dns_script(server: DnsServer, adapter: str) -> str:
    """PowerShell-скрипт: назначить DNS на адаптер и включить DoH, если есть."""
    ips = list(server.ipv4) or list(server.ipv6)
    if not ips:
        raise ValueError("У выбранного сервера нет IP-адресов")
    ip_list = ", ".join(f"'{ip}'" for ip in ips)
    lines = [
        f"Set-DnsClientServerAddress -InterfaceAlias '{adapter}' -ServerAddresses {ip_list}",
    ]
    if server.doh and server.ipv4:
        first_ip = server.ipv4[0]
        doh = server.doh
        lines.append(
            f"Add-DnsClientDohServerAddress -ServerAddress '{first_ip}' "
            f"-DohTemplate '{doh}' -AllowFallbackToUdp $True -AutoUpgrade $True "
            "-ErrorAction SilentlyContinue"
        )
        where_clause = "$a = Get-NetAdapter | Where-Object { $_.Name -eq '" + adapter + "' }; "
        lines.append(
            where_clause
            + "$path = 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Dnscache\\"
            "InterfaceSpecificParameters\\' + $a.InterfaceGuid + "
            "'\\DohInterfaceSettings\\Doh\\' + "
            f"'{first_ip}'; "
            "New-Item -Path $path -Force | Out-Null; "
            "New-ItemProperty -Path $path -Name 'DohFlags' -Value 1 "
            "-PropertyType QWORD -Force | Out-Null"
        )
    lines.append("Clear-DnsClientCache")
    return "\n".join(lines)


def reset_dns_script(adapter: str) -> str:
    """PowerShell-скрипт: вернуть автоматические DNS адаптера."""
    return f"Set-DnsClientServerAddress -InterfaceAlias '{adapter}' -ResetServerAddresses"


def current_dns_script(adapter: str) -> str:
    """PowerShell-скрипт: показать текущие DNS адаптера."""
    return (
        f"(Get-DnsClientServerAddress -InterfaceAlias '{adapter}' "
        "-AddressFamily IPv4).ServerAddresses -join ','"
    )


def run_powershell_direct(script: str, timeout: int = 90) -> tuple[bool, str, str]:
    """Запускает PowerShell-скрипт с повышением прав через UAC (RunAs).

    Возвращает (успех, вывод, ошибки). Маркер RBXHELPER_OK в конце скрипта
    позволяет понять, что повышение прав прошло и команды выполнились.
    """
    if os.name != "nt":
        return False, "", "Применение DNS поддерживается только на Windows."
    full = "$ErrorActionPreference='Stop'; " + script + "; 'RBXHELPER_OK'"
    escaped = full.replace("'", "''")
    wrapper = (
        "Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden "
        f"-ArgumentList '-NoProfile', '-Command', '{escaped}'"
    )
    proc = subprocess.run(
        ["powershell", "-NoProfile", "-Command", wrapper],
        capture_output=True, text=True, timeout=timeout,
    )
    ok = "RBXHELPER_OK" in proc.stdout
    return ok, proc.stdout.strip(), proc.stderr.strip()


# ---------------------------------------------------------------------------
# hosts-закрепление
# ---------------------------------------------------------------------------

def resolve_via(server_ip: str, name: str, timeout: float = 3.0) -> str | None:
    """Разрешает домен через конкретный DNS-сервер, возвращает IPv4 или None."""
    query_id = random.randint(1, 0xFFFF)
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.settimeout(timeout)
    try:
        sock.sendto(build_dns_query(name, query_id), (server_ip, 53))
        data, _addr = sock.recvfrom(4096)
        answers = parse_dns_a_answers(data)
        return answers[0] if answers else None
    except (OSError, TimeoutError):
        return None
    finally:
        sock.close()


def read_hosts_block(path: Path) -> str | None:
    """Возвращает текущий блок RBX Helper из hosts (или None)."""
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return None
    if HOSTS_BEGIN_MARK not in text:
        return None
    inside = False
    lines: list[str] = []
    for line in text.splitlines():
        if line.strip() == HOSTS_BEGIN_MARK:
            inside = True
            continue
        if line.strip() == HOSTS_END_MARK:
            inside = False
            continue
        if inside:
            lines.append(line)
    return "\n".join(lines)


def write_hosts_block(path: Path, entries: list[tuple[str, str]]) -> None:
    """Добавляет или обновляет блок Roblox-доменов в hosts (нужны права админа)."""
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except FileNotFoundError:
        text = ""
    cleaned_lines: list[str] = []
    inside = False
    for line in text.splitlines():
        stripped = line.strip()
        if stripped == HOSTS_BEGIN_MARK:
            inside = True
            continue
        if stripped == HOSTS_END_MARK:
            inside = False
            continue
        if not inside:
            cleaned_lines.append(line)
    block = [HOSTS_BEGIN_MARK, "# Roblox-домены закреплены за выбранным DNS-сервером."]
    for host, ip in entries:
        block.append(f"{ip} {host}")
    block.append(HOSTS_END_MARK)
    new_text = "\n".join(cleaned_lines).rstrip("\n")
    if new_text:
        new_text += "\n\n"
    new_text += "\n".join(block) + "\n"
    path.write_text(new_text, encoding="utf-8")


def clear_hosts_block(path: Path) -> None:
    """Удаляет блок RBX Helper из hosts."""
    try:
        text = path.read_text(encoding="utf-8", errors="replace")
    except FileNotFoundError:
        return
    cleaned_lines: list[str] = []
    inside = False
    for line in text.splitlines():
        stripped = line.strip()
        if stripped == HOSTS_BEGIN_MARK:
            inside = True
            continue
        if stripped == HOSTS_END_MARK:
            inside = False
            continue
        if not inside:
            cleaned_lines.append(line)
    path.write_text("\n".join(cleaned_lines).rstrip("\n") + "\n", encoding="utf-8")
