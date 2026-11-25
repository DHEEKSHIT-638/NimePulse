@echo off
title NimePulse Release Intelligence Platform
color 0B
cd /d "%~dp0"

echo ======================================================================
echo           NIMEPULSE - ANIME RELEASE INTELLIGENCE PLATFORM
echo ======================================================================
echo.
echo [*] Checking runtime environment...

:: Verify Node.js is installed
where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [!] Node.js is not found on your system PATH!
    echo     Please install Node.js from https://nodejs.org
    pause
    exit /b 1
)

:: Check if node_modules exists
if not exist "node_modules" (
    echo [*] First time setup: Installing dependencies...
    call pnpm install --no-optional || call npm install
    if errorlevel 1 (
        echo [!] Failed to install dependencies.
        pause
        exit /b 1
    )
)

:: Check if production build exists (BUILD_ID is required by next start)
if not exist ".next\BUILD_ID" (
    echo [*] Building optimized production build...
    call npx next build
    if errorlevel 1 (
        echo [!] Production build failed. See errors above.
        pause
        exit /b 1
    )
)

:: Check if server is already running on port 3000
netstat -ano | findstr /R ":3000 " | findstr LISTENING >nul 2>&1
if %ERRORLEVEL% equ 0 (
    echo [*] NimePulse server is already running on http://localhost:3000
    echo [*] Opening your browser...
    start "" "http://localhost:3000"
    exit /b 0
)

echo [*] Starting NimePulse server on http://localhost:3000...
echo [*] Waiting for server to be ready before opening browser...

:: Poll until port 3000 is listening (up to 30 seconds), then open browser
start /b powershell -NoProfile -Command "for ($i=0; $i -lt 60; $i++) { Start-Sleep -Milliseconds 500; try { $c = New-Object System.Net.Sockets.TcpClient('127.0.0.1', 3000); $c.Close(); Start-Process 'http://localhost:3000'; break } catch {} }"

:: Start the Next.js server
call npx next start -p 3000
if errorlevel 1 (
    echo.
    echo [!] Server exited with an error.
    pause
    exit /b 1
)
