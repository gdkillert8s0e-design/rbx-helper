REM RBX Helper: сборка одного EXE-файла через PyInstaller (Windows)
@echo off
chcp 65001 >nul
cd /d "%~dp0"
python -m pip install --upgrade pyinstaller
python -m PyInstaller --onefile --windowed --name RBXHelper --icon NONE rbx_helper\gui.py
echo.
echo Готово: файл dist\RBXHelper.exe
pause
