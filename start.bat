@echo off
title Baba UI
powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 'http://127.0.0.1:8765/').StatusCode | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 start "" /min py "C:\Users\pc\baba-ui\server.py"
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:8765"
