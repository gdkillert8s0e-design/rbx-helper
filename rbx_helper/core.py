"""Ядро RBX Helper: пути, данные о ПК, профили FastFlags, поиск установок Roblox.

Этот модуль не зависит от платформы: всё, что связано только с Windows,
собрано в функции, которые безопасно возвращают пустой результат на Linux
(нужно для запуска тестов).
"""
from __future__ import annotations

import ctypes
import json
import os
import platform
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

APP_NAME = "RBX Helper"
APP_VERSION = "1.0.0"

FAST_FLAGS_FILE = "ClientSettings\\ClientAppSettings.json"


def app_config_dir() -> Path:
    """Каталог настроек программы (AppData на Windows, ~/.local рядом с ним)."""
    base = os.environ.get("APPDATA")
    if not base:
        base = str(Path.home() / ".local" / "share")
    path = Path(base) / "RBXHelper"
    path.mkdir(parents=True, exist_ok=True)
    return path


def app_log_dir() -> Path:
    path = app_config_dir() / "logs"
    path.mkdir(parents=True, exist_ok=True)
    return path


@dataclass
class LogLine:
    """Одна строка лога с уровнем важности."""
    level: str  # "info" | "warn" | "error" | "ok"
    text: str

    def render(self) -> str:
        mark = {"info": "[i]", "warn": "[!]", "error": "[X]", "ok": "[+]"}
        return f"{mark.get(self.level, '[i]')} {self.text}"


class Logger:
    """Копит строки лога, пишет их в файл и отдаёт в GUI/CLI."""

    def __init__(self) -> None:
        self.lines: list[LogLine] = []
        self._file = None

    def add(self, level: str, text: str) -> LogLine:
        line = LogLine(level=level, text=text)
        self.lines.append(line)
        try:
            stamp = __import__("datetime").datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            if self._file is None:
                name = __import__("datetime").datetime.now().strftime("launch_%Y%m%d.log")
                self._file = open(app_log_dir() / name, "a", encoding="utf-8")
            self._file.write(f"{stamp} {line.render()}\n")
            self._file.flush()
        except OSError:
            pass  # лог не должен ломать запуск
        return line

    def info(self, text: str) -> LogLine:
        return self.add("info", text)

    def ok(self, text: str) -> LogLine:
        return self.add("ok", text)

    def warn(self, text: str) -> LogLine:
        return self.add("warn", text)

    def error(self, text: str) -> LogLine:
        return self.add("error", text)

    def close(self) -> None:
        if self._file is not None:
            try:
                self._file.close()
            except OSError:
                pass
            self._file = None

    def text(self) -> str:
        return "\n".join(line.render() for line in self.lines)


@dataclass
class PcInfo:
    os_name: str = ""
    os_release: str = ""
    ram_gb: float = 0.0
    cpu_name: str = ""
    is_old_pc: bool = False
    details: list[str] = field(default_factory=list)


def _win_total_ram_gb() -> float:
    try:
        ctypes.windll.kernel32.GlobalMemoryStatusEx  # type: ignore[attr-defined]
    except (AttributeError, OSError):
        return 0.0
    try:
        import ctypes.wintypes as wt

        class MEMORYSTATUSEX(ctypes.Structure):
            _fields_ = [
                ("dwLength", wt.DWORD),
                ("dwMemoryLoad", wt.DWORD),
                ("ullTotalPhys", ctypes.c_uint64),
                ("ullAvailPhys", ctypes.c_uint64),
                ("ullTotalPageFile", ctypes.c_uint64),
                ("ullAvailPageFile", ctypes.c_uint64),
                ("ullTotalVirtual", ctypes.c_uint64),
                ("ullAvailVirtual", ctypes.c_uint64),
                ("ullAvailExtendedVirtual", ctypes.c_uint64),
            ]

        stat = MEMORYSTATUSEX()
        stat.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):  # type: ignore[attr-defined]
            return round(stat.ullTotalPhys / (1024 ** 3), 1)
    except Exception:
        pass
    return 0.0


def _unix_total_ram_gb() -> float:
    try:
        with open("/proc/meminfo", "r", encoding="utf-8") as fh:
            for line in fh:
                if line.startswith("MemTotal:"):
                    kb = float(line.split()[1])
                    return round(kb / (1024 ** 2), 1)
    except OSError:
        pass
    return 0.0


def collect_pc_info() -> PcInfo:
    """Собирает данные о компьютере и решает, считать ли его слабым."""
    info = PcInfo()
    system = platform.system()
    if system == "Windows":
        info.os_name = "Windows"
        info.os_release = platform.release()
        info.ram_gb = _win_total_ram_gb()
        try:
            proc = subprocess.run(
                ["wmic", "cpu", "get", "name"],
                capture_output=True, text=True, timeout=10,
            )
            names = [ln.strip() for ln in proc.stdout.splitlines() if ln.strip()][1:]
            info.cpu_name = names[0] if names else ""
        except (OSError, subprocess.SubprocessError, IndexError):
            info.cpu_name = ""
    else:
        info.os_name = system or "?"
        info.os_release = platform.release()
        info.ram_gb = _unix_total_ram_gb()
        info.cpu_name = ""
        info.details.append(
            "Запущено не на Windows: данные о ПК ограничены, оптимизация Windows не применяется."
        )

    cores = os.cpu_count() or 1
    info.details.append(f"Ядер CPU: {cores}")
    if info.ram_gb:
        info.details.append(f"Оперативная память: {info.ram_gb} ГБ")
    # Порог «старого ПК»: до 4 ядер или до 6 ГБ памяти.
    info.is_old_pc = cores <= 4 or (0 < info.ram_gb < 6)
    return info


def fast_flags_path(player_path: Path) -> Path:
    return player_path.parent / FAST_FLAGS_FILE


def apply_fast_flags(player_path: Path, values: dict[str, str | int | bool]) -> Path:
    """Записывает FastFlags в ClientAppSettings.json и возвращает путь к файлу."""
    path = fast_flags_path(player_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    current: dict[str, object] = {}
    if path.exists():
        try:
            current = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            current = {}
    current.update(values)
    path.write_text(json.dumps(current, indent=2), encoding="utf-8")
    return path


def clear_fast_flags(player_path: Path) -> None:
    """Удаляет файл FastFlags (возвращает настройки Roblox по умолчанию)."""
    path = fast_flags_path(player_path)
    if path.exists():
        path.unlink()


def profile_fast_flags(profile: str, info: PcInfo | None = None) -> dict[str, str | int | bool]:
    """Набор FastFlags для профиля «старый ПК», «новый ПК», «баланс»."""
    base: dict[str, str | int | bool] = {
        "FFlagDebugGraphicsPreferD3D11": "True",
        "DFIntTaskSchedulerTargetFps": 60,
        "FIntRenderShadowIntensity": 0,
    }
    if profile == "old":
        base.update({
            "FFlagDebugGraphicsDisableDirect3D11": "True",
            "FFlagDebugGraphicsPreferD3D11": "False",
            "DFIntTaskSchedulerTargetFps": 45,
            "FIntRenderShadowmapBias": 75,
            "DFIntDebugFRMQualityLevelOverride": 1,
            "DFFlagDebugRenderForceTechnologyVoxel": "True",
            "FFlagFastGPULightCulling3": "True",
            "FFlagDisableNewIGMinDUA": "True",
        })
    elif profile == "balanced":
        base.update({
            "DFIntTaskSchedulerTargetFps": 60,
            "DFIntDebugFRMQualityLevelOverride": 3,
        })
    elif profile == "new":
        base.update({
            "DFIntTaskSchedulerTargetFps": 120,
            "FFlagDebugGraphicsPreferD3D11": "True",
        })
    return base


def _program_files_dirs() -> list[Path]:
    dirs = []
    for var in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
        val = os.environ.get(var)
        if val:
            dirs.append(Path(val))
    if os.name == "nt":
        dirs.append(Path(r"C:\Program Files (x86)"))
        dirs.append(Path(r"C:\Program Files"))
    return dirs


@dataclass
class RobloxInstall:
    player_path: Path
    version_dir: Path

    @property
    def version_label(self) -> str:
        return self.version_dir.name.replace("Versions\\", "").replace("Versions/", "")


def find_roblox_installs() -> list[RobloxInstall]:
    """Ищет установленный Roblox Player в стандартных местах."""
    found: dict[str, RobloxInstall] = {}
    for base in _program_files_dirs():
        versions = base / "Roblox" / "Versions"
        if not versions.is_dir():
            continue
        try:
            entries = list(versions.iterdir())
        except OSError:
            continue
        for entry in entries:
            player = entry / "RobloxPlayerBeta.exe"
            if player.is_file():
                found[str(player)] = RobloxInstall(player_path=player, version_dir=entry)
    return sorted(found.values(), key=lambda inst: str(inst.player_path))


def find_bootstrapper() -> Path | None:
    """Ищет установщик Roblox (RobloxPlayerInstaller.exe / RobloxStudioLauncherBeta.exe)."""
    names = ["RobloxPlayerInstaller.exe", "RobloxStudioLauncherBeta.exe"]
    for base in _program_files_dirs():
        for name in names:
            candidate = base / "Roblox" / "Versions" / name
            if candidate.is_file():
                return candidate
    downloads = Path.home() / "Downloads"
    if downloads.is_dir():
        try:
            for candidate in sorted(downloads.glob("RobloxPlayerInstaller*.exe"), reverse=True):
                return candidate
        except OSError:
            pass
    return None


def roblox_download_url() -> str:
    """Официальный адрес загрузчика Roblox Player."""
    return "https://setup.rbxcdn.com/RobloxPlayerInstaller.exe"


def download_roblox_installer(dest_dir: Path | None = None) -> Path:
    """Скачивает официальный установщик Roblox Player и возвращает путь к нему."""
    import urllib.request

    dest_dir = dest_dir or (Path(tempfile.gettempdir()) / "RBXHelper")
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / "RobloxPlayerInstaller.exe"
    request = urllib.request.Request(
        roblox_download_url(),
        headers={"User-Agent": f"{APP_NAME}/{APP_VERSION}"},
    )
    with urllib.request.urlopen(request, timeout=120) as response, dest.open("wb") as out:
        shutil.copyfileobj(response, out, length=1 << 20)
    if not dest.is_file() or dest.stat().st_size < 1024:
        raise RuntimeError("Файл установщика скачался пустым или слишком маленьким")
    return dest


def run_installer(installer_path: Path, logger: Logger) -> None:
    """Запускает установщик Roblox (он сам ставит актуальную версию)."""
    logger.info(f"Запуск установщика: {installer_path}")
    if os.name == "nt":
        subprocess.Popen([str(installer_path), "/install"], shell=False)
    else:
        logger.warn("Установщик .exe запускается только на Windows.")


def launch_roblox(install: RobloxInstall, place_url: str | None = None, logger: Logger | None = None) -> subprocess.Popen:
    """Запускает Roblox Player, при желании сразу в игру (place_url)."""
    cmd = [str(install.player_path)]
    if place_url:
        cmd.append(place_url)
    proc = subprocess.Popen(cmd, cwd=str(install.player_path.parent))
    if logger:
        logger.ok(f"Roblox запущен: {install.version_label} (PID {proc.pid})")
    return proc
