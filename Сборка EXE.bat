REM RBX Helper: сборка одного EXE-файла через PyInstaller (Windows)
@echo off
chcp 65001 >nul
cd /d "%~dp0"
python -m pip install --upgrade pyinstaller
python -m PyInstaller --onefile --windowed --name RBXHelper --collect-submodules rbx_helper --hidden-import tkinter main.py
echo.
echo Готово: файл dist\RBXHelper.exe — самодостаточный, Python на других ПК не нужен.
pause
