"""Запуск Roblox из RBX Helper: логи ошибок, авто-обновление, скачивание."""
from __future__ import annotations

import json
import os
import subprocess
import traceback
import urllib.request
from pathlib import Path

from rbx_helper.core import (
    APP_VERSION,
    Logger,
    RobloxInstall,
    apply_fast_flags,
    clear_fast_flags,
    find_roblox_installs,
    find_bootstrapper,
    launch_roblox,
    profile_fast_flags,
    roblox_download_url,
    download_roblox_installer,
    run_installer,
)

CLIENT_VERSION_URL = (
    "https://clientsettings.roblox.com/v2/client-version/WindowsPlayer64"
    "?channel=production"
)


def check_roblox_update(install: RobloxInstall, timeout: float = 8.0) -> dict[str, object]:
    """Сравнивает установленную версию Roblox с актуальной на сервере.

    Возвращает {"up_to_date": bool|None, "installed": str, "expected": str,
    "note": str}. up_to_date=None значит «не удалось проверить» (нет сети).
    """
    installed = install.version_label
    try:
        request = urllib.request.Request(
            CLIENT_VERSION_URL,
            headers={"User-Agent": f"RBXHelper/{APP_VERSION}"},
        )
        with urllib.request.urlopen(request, timeout=timeout) as response:
            data = json.loads(response.read().decode("utf-8"))
        expected = str(data.get("versionIdentifier") or data.get("version") or "")
        if not expected:
            return {"up_to_date": None, "installed": installed, "expected": "",
                    "note": "Сервер не вернул номер версии."}
        if expected and expected in installed:
            return {"up_to_date": True, "installed": installed, "expected": expected,
                    "note": f"Версия актуальная: {installed}"}
        return {"up_to_date": False, "installed": installed, "expected": expected,
                "note": f"Установлена {installed}, актуальная — {expected}."}
    except OSError as exc:
        return {"up_to_date": None, "installed": installed, "expected": "",
                "note": f"Не удалось проверить обновление (сеть): {exc}"}
    except ValueError as exc:
        return {"up_to_date": None, "installed": installed, "expected": "",
                "note": f"Не удалось разобрать ответ сервера: {exc}"}


def update_roblox(install: RobloxInstall, logger: Logger) -> bool:
    """Обновляет Roblox: запускает установщик/загрузчик, который ставит новую версию."""
    logger.info("Обновление Roblox до актуальной версии...")
    bootstrapper = find_bootstrapper()
    if bootstrapper is not None:
        try:
            run_installer(bootstrapper, logger)
            logger.ok("Запущен установщик Roblox — следуйте его окнам, после установки запустите игру снова.")
            return True
        except (OSError, subprocess.SubprocessError) as exc:
            logger.error(f"Установщик не запустился: {exc}")
            return False
    try:
        installer_path = download_roblox_installer()
        logger.ok(f"Установщик скачан: {installer_path}")
        run_installer(installer_path, logger)
        logger.ok("Запущен установщик Roblox — после установки запустите игру снова.")
        return True
    except Exception as exc:
        logger.error(f"Не удалось скачать установщик Roblox: {exc}")
        logger.info(f"Скачайте вручную: {roblox_download_url()}")
        _dump_traceback(logger, exc)
        return False


def launch_with_logging(
    profile: str,
    place_url: str | None = None,
    logger: Logger | None = None,
    on_missing_roblox=None,
    on_outdated=None,
    start_watchdog=None,
) -> bool:
    """Полный сценарий запуска Roblox с логом и помощью при проблемах.

    on_missing_roblox(logger) — колбэк, когда Roblox не найден (предложить скачать).
    on_outdated(install, logger) — колбэк, когда версия устарела (предложить обновить).
    start_watchdog(logger) — колбэк, запускающий сторож процессов после старта игры.
    """
    logger = logger or Logger()
    try:
        installs = find_roblox_installs()
        if not installs:
            logger.error("Roblox не найден на этом компьютере (стандартные папки пусты).")
            logger.info(f"Скачать Roblox: {roblox_download_url()}")
            if on_missing_roblox is not None:
                on_missing_roblox(logger)
            return False

        install = installs[0]
        logger.info(f"Найден Roblox: {install.version_label} ({install.player_path})")

        report = check_roblox_update(install)
        logger.info(str(report["note"]))
        if report["up_to_date"] is False and on_outdated is not None:
            on_outdated(install, logger)
        elif report["up_to_date"] is None:
            logger.warn("Проверить обновление не удалось — продолжаю запуск с текущей версией.")

        if profile != "none":
            flags = profile_fast_flags(profile)
            path = apply_fast_flags(install.player_path, flags)
            logger.ok(f"FastFlags применены ({profile}): {path.name}")
        else:
            clear_fast_flags(install.player_path)
            logger.info("Профиль «без изменений»: FastFlags не тронуты.")

        proc = launch_roblox(install, place_url=place_url, logger=logger)
        if start_watchdog is not None:
            start_watchdog(logger)
        logger.ok(f"Roblox запущен (PID {proc.pid}). Если игра закроется — фоновые процессы тоже будут закрыты.")
        return True
    except FileNotFoundError as exc:
        logger.error(f"Не найден файл Roblox: {exc}")
        logger.info(f"Скачайте Roblox заново: {roblox_download_url()}")
        _dump_traceback(logger, exc)
        return False
    except OSError as exc:
        logger.error(f"Ошибка запуска Roblox: {exc}")
        logger.info("Лог выше отправьте тому, кто помогает, или пришлите файл из папки логов.")
        _dump_traceback(logger, exc)
        return False
    except Exception as exc:  # неожиданное — тоже в лог, а не в молчаливый крах
        logger.error(f"Неожиданная ошибка: {exc}")
        _dump_traceback(logger, exc)
        return False


def _dump_traceback(logger: Logger, exc: Exception) -> None:
    """Пишет трассировку ошибки в файл лога (без спама в окно)."""
    try:
        import datetime

        name = datetime.datetime.now().strftime("error_%Y%m%d_%H%M%S.log")
        error_path = Path(os.environ.get("APPDATA", str(Path.home()))) / "RBXHelper" / "logs" / name
        error_path.parent.mkdir(parents=True, exist_ok=True)
        error_path.write_text(traceback.format_exc(), encoding="utf-8")
        logger.info(f"Подробности ошибки сохранены в {error_path}")
    except OSError:
        logger.warn("Не удалось сохранить файл с подробностями ошибки.")
