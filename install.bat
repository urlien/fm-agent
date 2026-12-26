@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ==================================================
echo   FM Agent — 全 Agent 便携电台安装工具
echo   (Antigravity / DSH / Codex / 通用 Electron 客户端)
echo ==================================================
echo.
echo   [1] 安装 / 热更新到 Antigravity (自动识别原版或主题钩子)
echo   [2] 安装 / 热更新到 DSH (请先完全退出 DSH)
echo   [3] 启动 Codex / 通用独立迷你浮窗 (关闭窗口自动退出)
echo   [4] 安装到任意 Electron AI 客户端 (手动输入 resources 路径)
echo   [5] 卸载 Antigravity / DSH 插件
echo   [6] 校验电台清单与构建产物 (npm run check)
echo   [0] 退出
echo.
set /p choice=请选择操作 (0-6): 

if "%choice%"=="3" (
  call "%~dp0adapters\codex\打开迷你电台.cmd"
  exit /b %ERRORLEVEL%
)

if "%choice%"=="0" exit /b 0

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [!] 未检测到 Node.js，请先前往 https://nodejs.org/ 安装 Node.js 18+ 后重试。
  echo [!] 若仅想打开独立电台浮窗，请重新运行并选择 [3]。
  pause
  exit /b 1
)

if "%choice%"=="1" (
  node build.cjs
  if errorlevel 1 (
    echo [!] 构建失败，已中止安装。
    pause
    exit /b 1
  )
  node adapters\antigravity\install.cjs
  pause
  exit /b %ERRORLEVEL%
)
if "%choice%"=="2" (
  node build.cjs
  if errorlevel 1 (
    echo [!] 构建失败，已中止安装。
    pause
    exit /b 1
  )
  node adapters\dsh\install.cjs
  pause
  exit /b %ERRORLEVEL%
)
if "%choice%"=="4" (
  set /p respath=请输入目标客户端的 resources 目录路径: 
  set /p appname=请输入目标客户端进程名 (可选，如 Cursor / Windsurf): 
  node build.cjs
  if errorlevel 1 (
    echo [!] 构建失败，已中止安装。
    pause
    exit /b 1
  )
  if "%appname%"=="" (
    node adapters\electron\install.cjs --resources "%respath%"
  ) else (
    node adapters\electron\install.cjs --resources "%respath%" --name "%appname%"
  )
  pause
  exit /b %ERRORLEVEL%
)
if "%choice%"=="5" (
  echo.
  echo   [a] 卸载 Antigravity
  echo   [d] 卸载 DSH
  set /p uchoice=请选择 (a/d): 
  if /i "%uchoice%"=="a" node adapters\antigravity\install.cjs --uninstall
  if /i "%uchoice%"=="d" node adapters\dsh\install.cjs --uninstall
  pause
  exit /b 0
)
if "%choice%"=="6" (
  node scripts\check.cjs
  pause
  exit /b %ERRORLEVEL%
)
exit /b 0
