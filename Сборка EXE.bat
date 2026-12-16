REM RBX Helper: сборка RBXHelper.exe через Electron (Windows, Python не нужен)
@echo off
chcp 65001 >nul
cd /d "%~dp0ui"
if not exist node_modules (
  call npm ci
  if errorlevel 1 (
    echo Не удалось установить зависимости. Нужен Node.js 20+ с nodejs.org
    pause
    exit /b 1
  )
)
call npm run build:electron
if errorlevel 1 exit /b 1
call npx electron-builder --win --x64
if errorlevel 1 exit /b 1
echo.
echo Готово: файл ui\release\RBXHelper.exe — самодостаточный, Python на других ПК не нужен.
pause
