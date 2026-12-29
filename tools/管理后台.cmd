@echo off
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if not errorlevel 1 (
  node open-admin.mjs
  if errorlevel 1 pause
  goto :eof
)

set "DSH_NODE=C:\Users\Administrator\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
if exist "%DSH_NODE%" (
  "%DSH_NODE%" open-admin.mjs
  if errorlevel 1 pause
  goto :eof
)

echo Node.js was not found. Please install Node.js LTS from https://nodejs.org/ and run this file again.
pause
