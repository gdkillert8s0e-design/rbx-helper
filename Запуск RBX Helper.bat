REM RBX Helper: запуск графической версии (Windows)
REM Требуется Python 3.10+ из python.org (при установке отметьте "Add to PATH")
@echo off
chcp 65001 >nul
cd /d "%~dp0"
python -m rbx_helper
if errorlevel 1 pause
