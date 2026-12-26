@echo off
setlocal
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Install-SqlRestart.ps1"
if errorlevel 1 echo Installation failed. See the message above.
pause
