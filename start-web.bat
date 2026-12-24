@echo off
cd /d "%~dp0"
if exist "arar-simulator.html" (
  start "" "%~dp0arar-simulator.html"
  exit /b 0
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required to start the website.
  pause
  exit /b 1
)
start "" http://localhost:8000
node serve.cjs
pause
