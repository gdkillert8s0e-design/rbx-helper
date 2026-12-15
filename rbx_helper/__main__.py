"""Точка входа: python -m rbx_helper запускает GUI, флаг --console — CLI."""
from __future__ import annotations

import sys


def main() -> int:
    if "--console" in sys.argv or "--cli" in sys.argv:
        from rbx_helper.cli import main as cli_main

        return cli_main()
    from rbx_helper.gui import main as gui_main

    return gui_main()


if __name__ == "__main__":
    raise SystemExit(main())
