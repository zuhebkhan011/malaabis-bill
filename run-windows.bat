@echo off
title Malaabis - Starting...

echo ========================================
echo   Malaabis Billing App - Windows Launcher
echo ========================================
echo.

:: Install backend dependencies if needed
echo [1/4] Checking backend dependencies...
cd /d "%~dp0backend"
if not exist "node_modules" (
    echo Installing backend dependencies...
    npm install
)

:: Install frontend dependencies if needed
echo [2/4] Checking frontend dependencies...
cd /d "%~dp0frontend"
if not exist "node_modules" (
    echo Installing frontend dependencies...
    npm install
)

:: Start backend in a new window
echo [3/4] Starting backend (port 5000)...
start "Malaabis Backend" cmd /k "cd /d "%~dp0backend" && npm run dev"

:: Wait a moment for backend to initialize
timeout /t 3 /nobreak >nul

:: Start frontend in a new window
echo [4/4] Starting frontend (port 5173)...
start "Malaabis Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo.
echo ========================================
echo   App starting in separate windows!
echo   Open: http://localhost:5173
echo ========================================
echo.
echo Press any key to exit this launcher...
pause >nul
