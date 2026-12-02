@echo off
rem Double-click this file on Windows to start the camp dashboard.
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Download the LTS version from https://nodejs.org, install it, then open this file again. & pause & exit /b 1)
node server.js
pause
