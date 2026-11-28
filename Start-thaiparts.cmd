@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo The full app needs Node.js 22 or later. For the offline sample, open outputs\thaiparts-demo.html in your browser.
  pause
  exit /b 1
)
node.exe server.mjs --open-browser
if errorlevel 1 pause
