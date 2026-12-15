REM RBX Helper: консольная версия (Windows)
@echo off
chcp 65001 >nul
cd /d "%~dp0"
python -m rbx_helper --console
