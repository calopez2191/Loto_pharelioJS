@echo off
setlocal
title Loto Pharelio V2
cd /d "%~dp0"
node tools/start.mjs
if errorlevel 1 (
  echo No se pudo abrir Loto Pharelio V2.
  pause
  exit /b 1
)
start "" "http://localhost:4174/"
