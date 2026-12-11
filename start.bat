@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js 18 이상이 필요합니다: https://nodejs.org & pause & exit /b 1)
if "%PORT%"=="" set PORT=3456
start "" http://localhost:%PORT%
node server.js
pause
