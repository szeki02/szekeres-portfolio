@echo off
rem Double-click to try the site on a phone on the same Wi-Fi. Close this window to stop.
title Portfolio on the phone
cd /d "%~dp0"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve-phone.ps1"
echo.
echo The server has stopped. If there is an error above, send Claude a picture of this window.
pause
