REM RBX Helper: запуск приложения из папки проекта (для разработки, Node.js)
@echo off
chcp 65001 >nul
cd /d "%~dp0ui"
if not exist node_modules call npm ci
call npm run build:electron
call npx electron .
