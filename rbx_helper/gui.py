"""Графический интерфейс RBX Helper на tkinter (русский)."""
from __future__ import annotations

import os
import sys
import threading
import tkinter as tk
from tkinter import messagebox, ttk
from tkinter.scrolledtext import ScrolledText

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
from rbx_helper.rbx_process import (
    cleanup_once,
    list_roblox_processes,
    start_watchdog_thread,
    stop_watchdog,
)

PROFILES = [
    ("old", "Старый ПК (максимум FPS)"),
    ("balanced", "Баланс"),
    ("new", "Новый ПК (красиво и плавно)"),
    ("none", "Без изменений"),
]


class RbxHelperApp:
    def __init__(self, root: tk.Tk) -> None:
        self.root = root
        self.logger = Logger()
        root.title(f"RBX Helper v{APP_VERSION}")
        root.geometry("760x560")
        root.minsize(680, 480)

        self.profile_var = tk.StringVar(value="old")
        self.dns_var = tk.StringVar()
        self.adapter_var = tk.StringVar()
        self.auto_update_var = tk.BooleanVar(value=True)
        self.watchdog_var = tk.BooleanVar(value=True)
        self.hosts_var = tk.BooleanVar(value=False)
        self.adapters: list[tuple[str, str]] = []

        self._build_notebook()
        self._refresh_pc_info()
        self._refresh_dns_list()

    # ------------------------------------------------------------------
    def _build_notebook(self) -> None:
        notebook = ttk.Notebook(self.root)
        notebook.pack(fill="both", expand=True, padx=8, pady=8)
        self.tab_launch = ttk.Frame(notebook)
        self.tab_dns = ttk.Frame(notebook)
        self.tab_log = ttk.Frame(notebook)
        notebook.add(self.tab_launch, text="Запуск")
        notebook.add(self.tab_dns, text="DNS для Roblox")
        notebook.add(self.tab_log, text="Лог")
        self._build_tab_launch(self.tab_launch)
        self._build_tab_dns(self.tab_dns)
        self._build_tab_log(self.tab_log)

    def _build_tab_launch(self, parent: ttk.Frame) -> None:
        info = ttk.LabelFrame(parent, text="Ваш компьютер")
        info.pack(fill="x", padx=10, pady=(10, 6))
        self.pc_info_label = ttk.Label(info, text="Сбор данных о компьютере...", justify="left")
        self.pc_info_label.pack(anchor="w", padx=8, pady=6)

        profile_box = ttk.LabelFrame(parent, text="Профиль производительности")
        profile_box.pack(fill="x", padx=10, pady=6)
        for value, label in PROFILES:
            ttk.Radiobutton(profile_box, text=label, value=value,
                            variable=self.profile_var).pack(anchor="w", padx=8, pady=2)

        options = ttk.LabelFrame(parent, text="Опции")
        options.pack(fill="x", padx=10, pady=6)
        ttk.Checkbutton(options, text="Авто-обновление Roblox (проверять версию при запуске)",
                        variable=self.auto_update_var).pack(anchor="w", padx=8, pady=2)
        ttk.Checkbutton(options, text="Сторож: закрывать фоновые процессы Roblox после закрытия окна",
                        variable=self.watchdog_var).pack(anchor="w", padx=8, pady=2)

        self.launch_button = ttk.Button(parent, text="▶ Запустить Roblox", command=self.on_launch)
        self.launch_button.pack(fill="x", padx=10, pady=(6, 2), ipady=6)
        buttons = ttk.Frame(parent)
        buttons.pack(fill="x", padx=10, pady=6)
        ttk.Button(buttons, text="Закрыть фоновые процессы Roblox",
                   command=self.on_cleanup_now).pack(side="left", padx=(0, 6))
        ttk.Button(buttons, text="Обновить Roblox",
                   command=self.on_update_now).pack(side="left", padx=6)
        ttk.Button(buttons, text="Скачать Roblox",
                   command=self.on_download).pack(side="left", padx=6)

    def _build_tab_dns(self, parent: ttk.Frame) -> None:
        note = ttk.Label(parent, foreground="#555", wraplength=700, justify="left",
                         text="Помощник с DNS — для игроков из РФ и всех, кому нужен быстрый доступ "
                              "к Roblox. Выберите сервер, программа сама проверит его пингом, "
                              "применит на Windows (с правами администратора) и включит DoH, если "
                              "сервер его поддерживает.")
        note.pack(fill="x", padx=10, pady=(10, 4))

        self.dns_combo = ttk.Combobox(parent, textvariable=self.dns_var, state="readonly")
        self.dns_combo.pack(fill="x", padx=10, pady=4)
        self.dns_combo.bind("<<ComboboxSelected>>", lambda _e: None)

        row = ttk.Frame(parent)
        row.pack(fill="x", padx=10, pady=4)
        ttk.Button(row, text="Проверить пинг выбранного", command=self.on_check_dns).pack(side="left", padx=(0, 6))
        ttk.Button(row, text="Проверить все и показать лучшие", command=self.on_ping_all).pack(side="left", padx=6)
        ttk.Button(row, text="Рекомендованные для РФ", command=self.on_filter_russia).pack(side="left", padx=6)

        adapter_box = ttk.LabelFrame(parent, text="Сетевой адаптер (список обновится после проверки DNS)")
        adapter_box.pack(fill="x", padx=10, pady=6)
        self.adapter_combo = ttk.Combobox(adapter_box, textvariable=self.adapter_var, state="readonly")
        self.adapter_combo.pack(fill="x", padx=8, pady=6)

        ttk.Checkbutton(parent, text="Дополнительно: закрепить Roblox-домены в hosts (часто помогает, "
                                     "когда один DNS не сработал)",
                        variable=self.hosts_var).pack(anchor="w", padx=10, pady=2)

        apply_row = ttk.Frame(parent)
        apply_row.pack(fill="x", padx=10, pady=6)
        ttk.Button(apply_row, text="Применить DNS", command=self.on_apply_dns).pack(side="left", padx=(0, 6))
        ttk.Button(apply_row, text="Сбросить на автоматический", command=self.on_reset_dns).pack(side="left", padx=6)

        self.dns_status = ttk.Label(parent, text="", wraplength=700, justify="left")
        self.dns_status.pack(fill="x", padx=10, pady=4)

    def _build_tab_log(self, parent: ttk.Frame) -> None:
        self.log_text = ScrolledText(parent, height=22, font=("Consolas", 9), state="disabled")
        self.log_text.pack(fill="both", expand=True, padx=10, pady=10)
        ttk.Label(parent, foreground="#555",
                  text="Полные логи хранятся в папке %APPDATA%\\RBXHelper\\logs"
                  ).pack(fill="x", padx=10, pady=(0, 8))

    # ------------------------------------------------------------------
    def _log_line(self, level: str, text: str) -> None:
        self.log_text.configure(state="normal")
        self.log_text.insert("end", {"info": "[i] ", "warn": "[!] ", "error": "[X] ",
                                     "ok": "[+] "}.get(level, "[i] ") + text + "\n")
        self.log_text.see("end")
        self.log_text.configure(state="disabled")

    def _flush_logger(self) -> None:
        for line in self.logger.lines:
            self._log_line(line.level, line.text)
        self.logger.lines.clear()

    def _refresh_pc_info(self) -> None:
        info = collect_pc_info()
        lines = [f"Система: {info.os_name} {info.os_release}"]
        lines.extend("· " + detail for detail in info.details)
        if info.is_old_pc:
            lines.append("Совет: выберите профиль «Старый ПК» для максимального FPS.")
        self.pc_info_label.configure(text="\n".join(lines))

    def _refresh_dns_list(self, servers=None) -> None:
        servers = servers if servers is not None else all_servers()
        self.dns_servers = servers
        labels = [server.label for server in servers]
        self.dns_combo.configure(values=labels)
        if labels:
            self.dns_combo.current(0)

    # ------------------------------------------------------------------
    def on_launch(self) -> None:
        self.launch_button.configure(state="disabled")
        self._log_line("info", "Запуск Roblox...")
        profile = self.profile_var.get()
        want_update = self.auto_update_var.get()
        want_watchdog = self.watchdog_var.get()

        def worker() -> None:
            ok = launch_with_logging(
                profile=profile,
                logger=self.logger,
                on_missing_roblox=self._on_missing_roblox,
                on_outdated=self._on_outdated if want_update else None,
                start_watchdog=start_watchdog_thread if want_watchdog else None,
            )
            self.root.after(0, lambda: self._launch_done(ok))

        threading.Thread(target=worker, daemon=True).start()

    def _launch_done(self, ok: bool) -> None:
        self.launch_button.configure(state="normal")
        self._flush_logger()
        if not ok:
            messagebox.showerror(
                "Roblox не запустился",
                "Подробности — на вкладке «Лог». Файл с ошибкой сохранён в "
                "%APPDATA%\\RBXHelper\\logs.\n\nЕсли Roblox не установлен — нажмите "
                "«Скачать Roblox» на главной вкладке.",
            )

    def _on_missing_roblox(self, logger: Logger) -> None:
        logger.error("Roblox не найден в стандартных папках.")
        logger.info(f"Скачать Roblox: {roblox_download_url()}")
        self.root.after(0, self._ask_download)

    def _ask_download(self) -> None:
        self._flush_logger()
        if messagebox.askyesno(
            "Roblox не найден",
            "Roblox не установлен или не найден.\n\nСкачать официальный установщик сейчас?",
        ):
            self.on_download()

    def _on_outdated(self, install, logger: Logger) -> None:
        logger.warn("Версия Roblox устарела — игра может не запуститься.")
        self.root.after(0, self._ask_update)

    def _ask_update(self) -> None:
        self._flush_logger()
        if messagebox.askyesno("Обновление Roblox",
                               "Версия Roblox устарела. Обновить до актуальной сейчас?"):
            self.on_update_now()

    def on_update_now(self) -> None:
        installs = find_roblox_installs()
        if not installs:
            messagebox.showerror("Roblox не найден",
                                 f"Скачайте Roblox: {roblox_download_url()}")
            return
        self._log_line("info", "Запуск обновления Roblox...")

        def worker() -> None:
            update_roblox(installs[0], self.logger)
            self.root.after(0, self._flush_logger)

        threading.Thread(target=worker, daemon=True).start()

    def on_download(self) -> None:
        self._log_line("info", "Скачивание установщика Roblox...")

        def worker() -> None:
            from rbx_helper.core import download_roblox_installer, run_installer

            try:
                path = download_roblox_installer()
                self.logger.ok(f"Установщик скачан: {path}")
                run_installer(path, self.logger)
            except Exception as exc:
                self.logger.error(f"Не удалось скачать: {exc}")
                self.logger.info(f"Скачайте вручную: {roblox_download_url()}")
            self.root.after(0, self._flush_logger)

        threading.Thread(target=worker, daemon=True).start()

    def on_cleanup_now(self) -> None:
        killed = cleanup_once(self.logger)
        self._flush_logger()
        if killed:
            self._log_line("ok", f"Закрыто фоновых процессов Roblox: {killed}")
        else:
            self._log_line("info", "Фоновых процессов Roblox нет (или игра открыта с окном).")

    # ------------------------------------------------------------------
    def on_check_dns(self) -> None:
        server = self.dns_servers[self.dns_combo.current()]

        def worker() -> None:
            result = dns_service.check_server(server)
            text = (f"«{server.name}»: {'отвечает' if result.ok else 'НЕ отвечает'} "
                    f"за {result.ping_ms} мс ({result.note})")
            self.root.after(0, lambda: self.dns_status.configure(text=text))

        threading.Thread(target=worker, daemon=True).start()

    def on_ping_all(self) -> None:
        self._log_line("info", "Проверяю все DNS-серверы (это занимает до пары минут)...")

        def worker() -> None:
            results = [dns_service.check_server(s) for s in all_servers()]
            results.sort(key=lambda r: (not r.ok, r.ping_ms))
            for result in results[:20]:
                status = "OK " if result.ok else "DOWN"
                self._log_line("info" if result.ok else "warn",
                               f"[{status}] {result.ping_ms:4d} мс  {result.server.name} ({result.note})")
            self.root.after(0, self._flush_logger)

        threading.Thread(target=worker, daemon=True).start()

    def on_filter_russia(self) -> None:
        self._refresh_dns_list(russia_recommended())
        self.dns_status.configure(text="Показаны рекомендованные для РФ серверы.")

    def _refresh_adapters(self, then=None) -> None:
        def worker() -> None:
            ok, out, err = dns_service.run_powershell_direct(dns_service.get_adapters_script())
            def done() -> None:
                self._flush_logger()
                if ok:
                    self.adapters = dns_service.parse_adapters(out)
                    names = [f"{name} — {desc}" for name, desc in self.adapters]
                    self.adapter_combo.configure(values=names)
                    if names:
                        self.adapter_combo.current(0)
                else:
                    self._log_line("error", f"Не удалось получить адаптеры: {err or 'запуск отклонён'}")
                    self._flush_logger()
                if then is not None:
                    then()
            self.root.after(0, done)

        threading.Thread(target=worker, daemon=True).start()

    def _chosen_adapter(self) -> str | None:
        index = self.adapter_combo.current()
        if index < 0 or not self.adapters:
            return None
        return self.adapters[index][0]

    def on_apply_dns(self) -> None:
        server = self.dns_servers[self.dns_combo.current()]
        self._log_line("info", f"Проверяю «{server.name}» пингом перед применением...")

        def worker() -> None:
            result = dns_service.check_server(server)
            if not result.ok:
                self.root.after(0, lambda: self.dns_status.configure(
                    text=f"«{server.name}» не отвечает ({result.note}) — выберите другой сервер."))
                return
            self.root.after(0, lambda: self._apply_dns_after_check(server))

        threading.Thread(target=worker, daemon=True).start()

    def _apply_dns_after_check(self, server) -> None:
        self.dns_status.configure(
            text=f"«{server.name}» отвечает ({server.ipv4[0] if server.ipv4 else ''}). "
                 "Выберите адаптер и нажмите «Применить DNS».")
        self._flush_logger()
        self._refresh_adapters(then=lambda: self._confirm_apply(server))

    def _confirm_apply(self, server) -> None:
        if messagebox.askyesno("Права администратора",
                               "Для смены DNS Windows попросит права администратора "
                               "(окно UAC). Продолжить?"):
            self._do_apply(server)

    def _do_apply(self, server) -> None:
        adapter = self._chosen_adapter()
        if not adapter:
            messagebox.showerror("Нет адаптера", "Список адаптеров пуст — запустите проверку DNS.")
            return

        def worker() -> None:
            script = dns_service.apply_dns_script(server, adapter)
            ok, _out, err = dns_service.run_powershell_direct(script)
            if ok and self.hosts_var.get() and server.ipv4:
                entries = []
                for host in dns_service.ROBLOX_HOSTS:
                    resolved = dns_service.resolve_via(server.ipv4[0], host)
                    if resolved:
                        entries.append((host, resolved))
                if entries:
                    try:
                        dns_service.write_hosts_block(dns_service._hosts_path(), entries)
                        self.logger.ok(f"Закреплено {len(entries)} доменов Roblox в hosts.")
                    except OSError as exc:
                        self.logger.warn(f"Не удалось записать hosts: {exc}")
                else:
                    self.logger.warn("DNS не ответил по доменам Roblox — hosts не изменён.")
            if ok:
                self.logger.ok(f"DNS «{server.name}» применён к адаптеру «{adapter}».")
            else:
                self.logger.error(f"Не получилось: {err or 'запуск PowerShell отклонён'}")
            self.root.after(0, self._flush_logger)

        threading.Thread(target=worker, daemon=True).start()

    def on_reset_dns(self) -> None:
        adapter = self._chosen_adapter()
        if not adapter:
            messagebox.showerror("Нет адаптера", "Сначала обновите список адаптеров (Проверить пинг).")
            return
        if not messagebox.askyesno("Сброс DNS",
                                   "Вернуть DNS на автоматический для адаптера "
                                   f"«{adapter}»?"):
            return

        def worker() -> None:
            ok, _out, err = dns_service.run_powershell_direct(
                dns_service.reset_dns_script(adapter))
            try:
                dns_service.clear_hosts_block(dns_service._hosts_path())
                self.logger.ok("Закрепление Roblox в hosts убрано (если было).")
            except OSError as exc:
                self.logger.warn(f"Не удалось очистить hosts: {exc}")
            if ok:
                self.logger.ok(f"DNS адаптера «{adapter}» сброшен на автоматический.")
            else:
                self.logger.error(f"Не получилось: {err or 'запуск PowerShell отклонён'}")
            self.root.after(0, self._flush_logger)

        threading.Thread(target=worker, daemon=True).start()

    # ------------------------------------------------------------------
    def on_close(self) -> None:
        stop_watchdog()
        self.root.destroy()


def main() -> int:
    if "--version" in sys.argv:
        print(APP_VERSION)
        return 0
    if os.name != "nt":
        print("GUI RBX Helper предназначен для Windows; на этой системе используйте CLI.")
    root = tk.Tk()
    app = RbxHelperApp(root)
    root.protocol("WM_DELETE_WINDOW", app.on_close)
    root.mainloop()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
