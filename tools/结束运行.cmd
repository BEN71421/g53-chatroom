@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "stop-server.ps1"
if errorlevel 1 pause
