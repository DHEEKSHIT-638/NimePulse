@echo off
title Stop ChronoAnime Server
color 0C
cd /d "%~dp0"

echo ======================================================================
echo              STOPPING CHRONOANIME SERVER (PORT 3000)
echo ======================================================================
echo.

set FOUND=0
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3000 ^| findstr LISTENING') do (
    set FOUND=1
    echo [*] Terminating process with PID: %%a...
    taskkill /f /pid %%a >nul 2>&1
)

if %FOUND% equ 1 (
    echo [OK] ChronoAnime server on port 3000 has been stopped successfully.
) else (
    echo [i] No active server was found listening on port 3000.
)

echo.
timeout /t 3 >nul
