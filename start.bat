@echo off
title PromptForge Server
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install it from https://nodejs.org and run this again.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installing dependencies - this happens only once...
  call npm install
)

if not exist .env (
  copy .env.example .env >nul
  echo Created .env - add your AI_API_KEY to enable real AI reviews.
)

start "" cmd /c "timeout /t 2 /nobreak >nul & start "" http://localhost:3000"
node server\server.js
pause
