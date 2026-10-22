@echo off
title ChronoAnime Release Intelligence Platform
color 0B
cd /d "%~dp0"

echo ======================================================================
echo           CHRONOANIME - RELEASE INTELLIGENCE PLATFORM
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
)

:: Check if build exists, if not build production bundle
if not exist ".next" (
    echo [*] Building optimized production build for first launch...
    call npx next build
)

:: Check if server is already running on port 3000
netstat -ano | findstr :3000 | findstr LISTENING >nul 2>&1
if %ERRORLEVEL% equ 0 (
    echo [*] Server is already running on http://localhost:3000
    echo [*] Opening your browser...
    start http://localhost:3000
    exit /b 0
)

echo [*] Starting ChronoAnime server on http://localhost:3000...
echo [*] Opening default web browser in 3 seconds...

:: Launch browser in background after short delay
start /b cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3000"

:: Start the Next.js server
call npx next start -p 3000

if %ERRORLEVEL% neq 0 (
    echo [!] Server exited with an error. Falling back to development mode...
    call npx next dev -p 3000
)

pause
