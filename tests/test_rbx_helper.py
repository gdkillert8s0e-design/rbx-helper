import json
import struct
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from rbx_helper import dns_service
from rbx_helper.core import (
    Logger,
    apply_fast_flags,
    clear_fast_flags,
    collect_pc_info,
    fast_flags_path,
    find_roblox_installs,
    profile_fast_flags,
)
from rbx_helper.dns_catalog import (
    CATEGORIES,
    all_servers,
    default_server,
    find_server,
    russia_recommended,
)


def _make_install(tmp_path: Path) -> Path:
    version = tmp_path / "Roblox" / "Versions" / "version-abcdef0123456789"
    version.mkdir(parents=True)
    (version / "RobloxPlayerBeta.exe").write_bytes(b"exe")
    return version / "RobloxPlayerBeta.exe"


def test_dns_catalog_counts_and_categories():
    servers = all_servers()
    assert len(servers) >= 40, f"в каталоге мало серверов: {len(servers)}"
    ipv4_total = sum(len(s.ipv4) for s in servers)
    assert ipv4_total >= 60, f"мало IPv4-адресов: {ipv4_total}"
    assert set(s.category for s in servers) <= set(CATEGORIES)


def test_dns_catalog_addresses_are_valid_and_unique():
    import ipaddress

    seen = set()
    for server in all_servers():
        for ip in server.ipv4:
            ipaddress.IPv4Address(ip)
            assert (ip, server.name) not in seen
            seen.add((ip, server.name))


def test_russia_recommended_is_subset():
    names = [s.name for s in all_servers()]
    for server in russia_recommended():
        assert server.name in names


def test_find_server_and_default():
    assert find_server("Cloudflare (рекомендуется)") is not None
    assert find_server("нет такого") is None
    assert default_server().ipv4[0] == "1.1.1.1"


def test_dns_query_roundtrip():
    packet = dns_service.build_dns_query("roblox.com", 0x1234)
    ident, flags, qd, an, ns, ar = struct.unpack(">HHHHHH", packet[:12])
    assert ident == 0x1234 and qd == 1 and an == 0


def test_parse_dns_a_answers():
    # Собираем ответ вручную: заголовок, вопрос roblox.com A, ответ 93.184.216.34
    question = b"\x06roblox\x03com\x00" + struct.pack(">HH", 1, 1)
    header = struct.pack(">HHHHHH", 0x1234, 0x8180, 1, 1, 0, 0)
    answer = struct.pack(">H", 0xC00C) + struct.pack(">HHIH", 1, 1, 300, 4) + \
        bytes([93, 184, 216, 34])
    addresses = dns_service.parse_dns_a_answers(header + question + answer)
    assert addresses == ["93.184.216.34"]


def test_check_dns_offline_server_fails_fast(tmp_path, monkeypatch):
    # Порт на localhost закроет сокет быстро — функция вернет False без долгих таймаутов.
    ok, ms = dns_service.check_dns("127.0.0.1", timeout=0.3)
    assert ok is False
    assert ms >= 0


def test_adapters_parsing():
    output = "Ethernet|Realtek PCIe GbE\nWi-Fi|Intel AX200\n"
    adapters = dns_service.parse_adapters(output)
    assert adapters == [("Ethernet", "Realtek PCIe GbE"), ("Wi-Fi", "Intel AX200")]


def test_apply_dns_script_contains_cmdlets_and_doh():
    server = find_server("Cloudflare (рекомендуется)")
    script = dns_service.apply_dns_script(server, "Ethernet")
    assert "Set-DnsClientServerAddress -InterfaceAlias 'Ethernet'" in script
    assert "'1.1.1.1', '1.0.0.1'" in script
    assert "Add-DnsClientDohServerAddress -ServerAddress '1.1.1.1'" in script
    assert "DohTemplate 'https://cloudflare-dns.com/dns-query'" in script
    assert "Clear-DnsClientCache" in script


def test_reset_and_current_dns_scripts():
    reset = dns_service.reset_dns_script("Ethernet 2")
    assert "ResetServerAddresses" in reset
    current = dns_service.current_dns_script("Ethernet 2")
    assert "Get-DnsClientServerAddress -InterfaceAlias 'Ethernet 2'" in current


def test_run_powershell_direct_refuses_non_windows():
    ok, out, err = dns_service.run_powershell_direct("echo hi")
    assert ok is False
    assert "Windows" in err


def test_hosts_block_write_read_clear(tmp_path):
    hosts = tmp_path / "hosts"
    hosts.write_text("# other tool entry\n127.0.0.1 localhost\n", encoding="utf-8")
    dns_service.write_hosts_block(hosts, [("roblox.com", "1.2.3.4")])
    block = dns_service.read_hosts_block(hosts)
    assert block is not None and "1.2.3.4 roblox.com" in block
    text = hosts.read_text(encoding="utf-8")
    assert "# other tool entry" in text and "RBX Helper" in text
    # Повторная запись не дублирует блок
    dns_service.write_hosts_block(hosts, [("www.roblox.com", "5.6.7.8")])
    block2 = dns_service.read_hosts_block(hosts)
    assert "1.2.3.4" not in block2 and "5.6.7.8 www.roblox.com" in block2
    dns_service.clear_hosts_block(hosts)
    assert dns_service.read_hosts_block(hosts) is None
    assert "# other tool entry" in hosts.read_text(encoding="utf-8")


def test_fast_flags_profiles_and_file(tmp_path):
    player = _make_install(tmp_path)
    path = apply_fast_flags(player, profile_fast_flags("old"))
    assert path == fast_flags_path(player)
    data = json.loads(path.read_text(encoding="utf-8"))
    assert data["DFIntTaskSchedulerTargetFps"] == 45
    assert data["DFFlagDebugRenderForceTechnologyVoxel"] == "True"
    balanced = profile_fast_flags("balanced")
    assert balanced["DFIntTaskSchedulerTargetFps"] == 60
    new = profile_fast_flags("new")
    assert new["DFIntTaskSchedulerTargetFps"] == 120
    clear_fast_flags(player)
    assert not path.exists()


def test_find_roblox_installs(tmp_path, monkeypatch):
    player = _make_install(tmp_path)
    monkeypatch.setenv("PROGRAMFILES", str(tmp_path))
    monkeypatch.delenv("PROGRAMFILES(X86)", raising=False)
    monkeypatch.delenv("LOCALAPPDATA", raising=False)
    installs = find_roblox_installs()
    assert len(installs) == 1
    assert installs[0].player_path == player
    assert installs[0].version_label.startswith("version-")


def test_pc_info_collection():
    info = collect_pc_info()
    assert info.os_name
    assert info.ram_gb >= 0
    assert isinstance(info.is_old_pc, bool)


def test_logger_writes_lines(tmp_path, monkeypatch):
    monkeypatch.setenv("APPDATA", str(tmp_path))
    logger = Logger()
    logger.info("инфо")
    logger.ok("успех")
    logger.warn("предупреждение")
    logger.error("ошибка")
    text = logger.text()
    assert "[i] инфо" in text and "[X] ошибка" in text
    log_files = list((tmp_path / "RBXHelper" / "logs").glob("launch_*.log"))
    assert log_files and "успех" in log_files[0].read_text(encoding="utf-8")


def test_watchdog_logic_without_windows(monkeypatch):
    from rbx_helper import rbx_process

    monkeypatch.setattr(rbx_process.os, "name", "posix", raising=False)
    # list_roblox_processes на не-Windows возвращает пустой список, cleanup не падает
    assert rbx_process.list_roblox_processes() == []
    assert rbx_process.cleanup_once() == 0
