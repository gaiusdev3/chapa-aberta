@echo off
title Chapa Aberta
cd /d "%~dp0"
where node >nul 2>nul || (echo Instale o Node.js 18+ em https://nodejs.org && pause && exit /b 1)
node servidor.mjs %*
if errorlevel 1 pause
