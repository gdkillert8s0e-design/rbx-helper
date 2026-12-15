"""Консольный интерфейс RBX Helper (работает и на Windows, и для тестов)."""
from __future__ import annotations

import os
import sys
import threading

from rbx_helper import dns_service
from rbx_helper.core import (
    APP_VERSION,
    Logger,
    collect_pc_info,
    find_roblox_installs,
    roblox_download_url,
)
from rbx_helper.dns_catalog import CATEGORIES, all_servers, russia_recommended
from rbx_helper.launcher import launch_with_logging, update_roblox
from rbx_helper.rbx_process import cleanup_once, start_watchdog_thread


def _print_header() -> None:
    print("=" * 60)
    print(f"RBX Helper v{APP_VERSION} — запуск Roblox, DNS и уход за процессами")
    print("=" * 60)


def _choose_dns() -> str | None:
    servers = all_servers()
    print("\nДоступные DNS-серверы (по категориям):")
    index_by_name: dict[str, int] = {}
    index = 1
    for category, label in CATEGORIES.items():
        in_category = [s for s in servers if s.category == category]
        if not in_category:
            continue
        print(f"\n--- {label} ---")
        for server in in_category:
            print(f"  {index:3d}. {server.label}")
            index_by_name[server.name] = index
            index += 1
    print(f"\n 999. Проверить пинг всех серверов и показать лучшие")
    choice = input("\nНомер сервера (или Enter для отмены): ").strip()
    if not choice:
        return None
    if choice == "999":
        _ping_all()
        return _choose_dns()
    for name, number in index_by_name.items():
        if number == int(choice):
            return name
    print("Неверный номер.")
    return _choose_dns()


def _ping_all() -> None:
    results = [dns_service.check_server(server) for server in all_servers()]
    results.sort(key=lambda result: (not result.ok, result.ping_ms))
    print("\nЛучшие по пингу:")
    for result in results[:15]:
        status = "OK " if result.ok else "DOWN"
        print(f"  [{status}] {result.ping_ms:4d} мс  {result.server.name}  ({result.note})")


def menu_dns(logger: Logger) -> None:
    print("\n--- DNS-помощник (для игроков из РФ и не только) ---")
    print("  1. Рекомендованные для Roblox в РФ")
    print("  2. Полный список DNS-серверов")
    print("  3. Сбросить DNS на автоматический")
    print("  4. Закрепить Roblox-домены в hosts через выбранный DNS")
    print("  5. Убрать закрепление Roblox из hosts")
    mode = input("Выбор: ").strip()

    if mode == "3":
        adapter = input("Адаптер (Enter — первый активный): ").strip()
        ok, _out, err = dns_service.run_powershell_direct(
            dns_service.reset_dns_script(adapter or "*"))
        if ok:
            logger.ok("DNS сброшен на автоматический.")
        else:
            logger.error(f"Не получилось: {err or 'запуск PowerShell отклонён'}")
        return

    if mode == "4":
        name = _choose_dns()
        if not name:
            return
        server = all_servers() and next(s for s in all_servers() if s.name == name)
        ip = server.ipv4[0] if server.ipv4 else server.ipv6[0]
        entries = []
        for host in dns_service.ROBLOX_HOSTS:
            resolved = dns_service.resolve_via(ip, host)
            if resolved:
                entries.append((host, resolved))
        if not entries:
            logger.error("DNS не ответил ни по одному домену — закрепление не выполнено.")
            return
        dns_service.write_hosts_block(dns_service._hosts_path(), entries)
        logger.ok(f"Закреплено {len(entries)} доменов Roblox в hosts (IP {ip}).")
        return

    if mode == "5":
        dns_service.clear_hosts_block(dns_service._hosts_path())
        logger.ok("Закрепление Roblox убрано из hosts.")
        return

    if mode not in ("1", "2"):
        return

    if mode == "1":
        options = russia_recommended()
        for number, server in enumerate(options, start=1):
            print(f"  {number}. {server.label}")
        choice = input("Номер (Enter — выйти): ").strip()
        if not choice or not choice.isdigit() or not (1 <= int(choice) <= len(options)):
            return
        server = options[int(choice) - 1]
    else:
        name = _choose_dns()
        if not name:
            return
        server = next(s for s in all_servers() if s.name == name)

    result = dns_service.check_server(server)
    if not result.ok:
        logger.error(f"Сервер «{server.name}» не отвечает ({result.note}). Выберите другой.")
        return
    logger.ok(f"Сервер «{server.name}» отвечает за {result.ping_ms} мс ({result.note}).")

    adapters_output = dns_service.run_powershell_direct(dns_service.get_adapters_script())
    if not adapters_output[0]:
        logger.error("Не удалось получить список адаптеров (нужны права администратора).")
        return
    adapters = dns_service.parse_adapters(adapters_output[1])
    for number, (name_adapter, description) in enumerate(adapters, start=1):
        print(f"  {number}. {name_adapter} — {description}")
    choice = input("Номер адаптера (Enter — первый): ").strip()
    adapter = adapters[0][0]
    if choice.isdigit() and 1 <= int(choice) <= len(adapters):
        adapter = adapters[int(choice) - 1][0]

    script = dns_service.apply_dns_script(server, adapter)
    ok, _out, err = dns_service.run_powershell_direct(script)
    if ok:
        logger.ok(f"DNS «{server.name}» применён к адаптеру {adapter}.")
    else:
        logger.error(f"Не получилось применить DNS: {err or 'запуск PowerShell отклонён'}")


def menu_watchdog_once(logger: Logger) -> None:
    killed = cleanup_once(logger)
    if killed:
        logger.ok(f"Закрыто фоновых процессов Roblox: {killed}")
    else:
        logger.info("Фоновых процессов Roblox нет (или игра открыта с окном).")


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    logger = Logger()
    _print_header()
    info = collect_pc_info()
    for line in info.details:
        print("  " + line)
    if info.is_old_pc:
        print("  Похоже, компьютер слабый — выбирайте профиль «старый ПК».")

    if argv and argv[0] == "launch":
        profile = argv[1] if len(argv) > 1 else "old"
        ok = launch_with_logging(profile=profile, logger=logger)
        print(logger.text())
        return 0 if ok else 1

    while True:
        print("\n--- Главное меню ---")
        print("  1. Запустить Roblox (профиль «старый ПК»)")
        print("  2. Запустить Roblox (профиль «новый ПК»)")
        print("  3. Запустить Roblox (баланс)")
        print("  4. DNS-помощник (для игроков из РФ и не только)")
        print("  5. Закрыть фоновые процессы Roblox прямо сейчас")
        print("  6. Обновить Roblox")
        print("  7. Где взять Roblox (ссылка на скачивание)")
        print("  0. Выход")
        choice = input("Выбор: ").strip()
        if choice == "0":
            return 0
        if choice in ("1", "2", "3"):
            profile = {"1": "old", "2": "new", "3": "balanced"}[choice]
            ok = launch_with_logging(
                profile=profile, logger=logger,
                on_missing_roblox=lambda lg: print(
                    f"\n[X] Roblox не найден. Скачайте его: {roblox_download_url()}"),
                on_outdated=lambda install, lg: _offer_update(lg),
                start_watchdog=lambda lg: start_watchdog_thread(lg),
            )
            print("\n" + logger.text())
            if not ok:
                print(f"[!] Roblox не найден. Скачайте его: {roblox_download_url()}")
        elif choice == "4":
            menu_dns(logger)
        elif choice == "5":
            menu_watchdog_once(logger)
        elif choice == "6":
            installs = find_roblox_installs()
            if not installs:
                logger.error("Roblox не найден — обновлять нечего, скачайте его сначала.")
                print(f"    {roblox_download_url()}")
            else:
                update_roblox(installs[0], logger)
                print("\n" + logger.text())
        elif choice == "7":
            print(f"  Официальный установщик: {roblox_download_url()}")


def _offer_update(logger: Logger) -> None:
    answer = input("Версия Roblox устарела. Обновить сейчас? [y/N]: ").strip().lower()
    if answer in ("y", "yes", "д", "да"):
        installs = find_roblox_installs()
        if installs:
            update_roblox(installs[0], logger)


if __name__ == "__main__":
    raise SystemExit(main())
