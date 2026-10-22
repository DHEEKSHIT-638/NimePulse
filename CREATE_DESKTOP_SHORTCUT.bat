@echo off
title Create Desktop Shortcut
color 0A
cd /d "%~dp0"

echo [*] Creating ChronoAnime shortcut on your Windows Desktop...

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut([System.IO.Path]::Combine([System.Environment]::GetFolderPath('Desktop'), 'ChronoAnime.lnk')); $s.TargetPath = [System.IO.Path]::Combine('%~dp0', 'START_CHRONO_ANIME.bat'); $s.WorkingDirectory = '%~dp0'; $s.Description = 'Launch ChronoAnime Release Intelligence Platform'; $s.IconLocation = 'shell32.dll,14'; $s.Save();"

if %ERRORLEVEL% equ 0 (
    echo [OK] ChronoAnime shortcut successfully created on your Desktop!
    echo     You can now double-click 'ChronoAnime' on your Desktop anytime.
) else (
    echo [!] Could not automatically create desktop shortcut.
)

timeout /t 3 >nul
