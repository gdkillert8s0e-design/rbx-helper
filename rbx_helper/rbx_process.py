"""Сторож процессов Roblox для RBX Helper.

Roblox (RobloxPlayerBeta.exe и помощники) иногда продолжает работать в фоне
после закрытия окна игры. Сторож находит такие «осиротевшие» процессы и
завершает их, чтобы они не ели память и трафик.
"""
from __future__ import annotations

import os
import subprocess
import threading
import time

PROCESS_NAMES = [
    "RobloxPlayerBeta.exe",
    "RobloxCrashHandler.exe",
    "RobloxBrowser.exe",
    "RobloxQuitNotifier.exe",
]


def list_roblox_processes() -> list[dict[str, object]]:
    """Список процессов Roblox: [{"name", "pid", "window"}] (Windows)."""
    if os.name != "nt":
        return []
    result = subprocess.run(
        [
            "powershell", "-NoProfile", "-Command",
            "Get-Process | Where-Object { "
            + " -or ".join(f"$_.ProcessName -eq '{n[:-4]}'" for n in PROCESS_NAMES)
            + " } | ForEach-Object { "
            "\"{0}|{1}|{2}\" -f $_.ProcessName, $_.Id, ([bool]$_.MainWindowTitle) "
            "} "
        ],
        capture_output=True, text=True, timeout=30,
    )
    processes: list[dict[str, object]] = []
    for line in result.stdout.splitlines():
        parts = line.strip().split("|")
        if len(parts) == 3 and parts[1].isdigit():
            processes.append({
                "name": parts[0] + ".exe",
                "pid": int(parts[1]),
                "window": parts[2] == "True",
            })
    return processes


def has_windowed_process(processes: list[dict[str, object]]) -> bool:
    """Есть ли процесс Roblox с видимым окном."""
    return any(proc["window"] for proc in processes)


def kill_pid(pid: int) -> None:
    """Завершает процесс по PID (Windows: taskkill /F)."""
    if os.name != "nt":
        return
    subprocess.run(["taskkill", "/F", "/PID", str(pid)],
                   capture_output=True, text=True, timeout=15)


def cleanup_once(logger=None) -> int:
    """Одна проверка: если окна нет, а процессы есть — завершить их. Возвращает число завершённых."""
    processes = list_roblox_processes()
    if not processes or has_windowed_process(processes):
        return 0
    killed = 0
    for proc in processes:
        pid = int(proc["pid"])  # type: ignore[arg-type]
        name = str(proc["name"])
        try:
            kill_pid(pid)
            killed += 1
            if logger:
                logger.info(f"Фоновый процесс {name} (PID {pid}) закрыт.")
        except (OSError, subprocess.SubprocessError):
            if logger:
                logger.warn(f"Не удалось закрыть {name} (PID {pid}).")
    return killed


def run_watchdog(stop_event, interval: float = 5.0, logger=None) -> None:
    """Цикл сторожа: работает в фоновом потоке, пока не выставлен stop_event."""
    while not stop_event.is_set():
        try:
            cleanup_once(logger)
        except Exception as exc:  # сторож не должен падать
            if logger:
                logger.warn(f"Сторож: ошибка проверки ({exc})")
        stop_event.wait(interval)


_watchdog_thread: threading.Thread | None = None
_watchdog_stop: threading.Event | None = None


def start_watchdog_thread(logger=None, interval: float = 5.0) -> threading.Thread:
    """Запускает сторож в фоновом потоке (повторный вызов не плодит потоки)."""
    global _watchdog_thread, _watchdog_stop
    if _watchdog_thread is not None and _watchdog_thread.is_alive():
        return _watchdog_thread
    _watchdog_stop = threading.Event()
    _watchdog_thread = threading.Thread(
        target=run_watchdog, args=(_watchdog_stop, interval, logger), daemon=True,
    )
    _watchdog_thread.start()
    if logger:
        logger.ok("Сторож процессов запущен: закроет Roblox, если окно игры уже закрыто.")
    return _watchdog_thread


def stop_watchdog() -> None:
    """Останавливает сторож (например, при выходе из программы)."""
    global _watchdog_stop
    if _watchdog_stop is not None:
        _watchdog_stop.set()
