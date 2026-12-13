@echo off
setlocal
rem Deadbox Outpost - host a LAN game with one double-click.
rem Builds the game, starts the host for your local network and opens your browser on "Open room".
cd /d "%~dp0"
title Deadbox Outpost host

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install it from https://nodejs.org and run this file again.
  pause
  exit /b 1
)

if not exist node_modules (
  echo First run: installing dependencies, this can take a minute...
  call npm install
  if errorlevel 1 goto :fail
)

echo Building the game...
call npm run build
if errorlevel 1 goto :fail
call npm run build:server
if errorlevel 1 goto :fail

echo.
echo Starting the host. Keep this window open while you play. Close it to stop the room.
echo Your friends open the address printed below on the same Wi-Fi and press JOIN ROOM.
echo.
node dist-server\host.mjs --open
if errorlevel 1 goto :fail
exit /b 0

:fail
echo.
echo Something went wrong. See the messages above.
pause
exit /b 1
