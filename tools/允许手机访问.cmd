@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "allow-lan.ps1"
if errorlevel 1 pause
