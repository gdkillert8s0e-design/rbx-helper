REM RBX Helper: запуск готового приложения (Windows)
@echo off
chcp 65001 >nul
cd /d "%~dp0"
if exist "bin\RBXHelper.exe" (
  start "" "bin\RBXHelper.exe"
  exit /b 0
)
if exist "ui\release\RBXHelper.exe" (
  start "" "ui\release\RBXHelper.exe"
  exit /b 0
)
echo EXE не найден. Соберите его через «Сборка EXE.bat» или скачайте из GitHub Releases.
pause
