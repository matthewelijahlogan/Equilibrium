@echo off
REM ============================================
REM Equilibrium Automation Script
REM ============================================

cd /d "%~dp0"

where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo Node.js not found. Install from https://nodejs.org
    pause
    exit /b
)

REM Auto-kill existing process on port 3000 (optional safety)
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :3000') do (
    echo Port 3000 in use by PID %%a. Killing...
    taskkill /PID %%a /F >nul 2>nul
)

if not exist node_modules (
    echo Installing dependencies...
    call npm install
)

if not exist data\db.json (
    echo Seeding initial data...
    call npm run seed
)

echo.
echo Choose mode:
echo   1. Development (nodemon auto-reload)
echo   2. Production (node stable)
set /p mode=Enter choice [1-2]: 

REM Launch server and browser
if "%mode%"=="1" (
    start "" http://localhost:3000
    call npm run dev
) else (
    start "" http://localhost:3000
    call npm run start
)

pause