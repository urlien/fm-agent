@echo off
chcp 65001 >nul
setlocal
where node >nul 2>nul
if %ERRORLEVEL%==0 (
  node "%~dp0launch.cjs" %*
  exit /b %ERRORLEVEL%
)

set "HTML=%~dp0..\..\dist\fm-radio-standalone.html"
if not exist "%HTML%" (
  echo [!] 未找到 Node.js 或构建产物: %HTML%
  pause
  exit /b 1
)
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if exist "%EDGE%" (
  start "" "%EDGE%" --app="file:///%HTML:\=/%" --window-size=336,560
  exit /b 0
)
if exist "%CHROME%" (
  start "" "%CHROME%" --app="file:///%HTML:\=/%" --window-size=336,560
  exit /b 0
)
start "" "%HTML%"
