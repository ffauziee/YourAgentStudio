@echo off
setlocal enableextensions
cd /d "%~dp0"

set "STUDIO_URL=http://127.0.0.1:43110"
set "HEALTH_URL=%STUDIO_URL%/api/health"

echo ==================================================
echo   Agent Studio - 2.5D Pixel AI Monitor (Windows)
echo ==================================================

REM 1. Check if Agent Studio server is already running
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-RestMethod -Uri '%HEALTH_URL%' -TimeoutSec 1; if ($r.ok -eq $true) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if %errorlevel%==0 (
  echo [OK] Agent Studio is already running at %STUDIO_URL%
  echo [OK] Opening browser...
  start "" "%STUDIO_URL%"
  exit /b 0
)

REM 2. Ensure Node.js is available
where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js was not found in PATH. Please install Node.js 24 LTS first.
  pause
  exit /b 1
)

REM 3. Install dependencies if node_modules is missing
if not exist "node_modules" (
  echo [SETUP] Installing dependencies...
  call npm ci
  if errorlevel 1 (
    echo [ERROR] npm ci failed.
    pause
    exit /b 1
  )
)

REM 4. Build client production bundle if dist\client\index.html is missing
if not exist "dist\client\index.html" (
  echo [BUILD] Building Agent Studio client bundle...
  call npm run build
  if errorlevel 1 (
    echo [ERROR] Production build failed.
    pause
    exit /b 1
  )
)

REM 5. Start single-process local server (127.0.0.1:43110) hidden in background
REM    - Runs node.exe directly with no console window on the taskbar
REM    - AGENT_STUDIO_IDLE_EXIT_MS auto-stops the server 15s after all browser tabs close
echo [START] Launching Agent Studio server on %STUDIO_URL% ...
set "AGENT_STUDIO_IDLE_EXIT_MS=15000"
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath 'node' -ArgumentList '--import','tsx','server/index.ts' -WorkingDirectory (Get-Location).Path -WindowStyle Hidden"

REM 6. Wait for /api/health to report ready (up to 20 seconds)
set /a TRIES=0
:WAIT_LOOP
set /a TRIES+=1
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-RestMethod -Uri '%HEALTH_URL%' -TimeoutSec 1; if ($r.ok -eq $true) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if %errorlevel%==0 goto READY
if %TRIES% GEQ 20 (
  echo [WARN] Server took longer than expected to respond. Opening browser anyway...
  goto READY
)
timeout /t 1 /nobreak >nul
goto WAIT_LOOP

:READY
echo [OK] Agent Studio is ready! Opening %STUDIO_URL% ...
start "" "%STUDIO_URL%"
exit /b 0
