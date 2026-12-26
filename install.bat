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
echo   [0] 退出
echo.
set /p choice=请选择操作 (0-5): 

if "%choice%"=="1" (
  node build.cjs
  node adapters\antigravity\install.cjs
  pause
  exit /b 0
)
if "%choice%"=="2" (
  node build.cjs
  node adapters\dsh\install.cjs
  pause
  exit /b 0
)
if "%choice%"=="3" (
  node adapters\codex\launch.cjs
  exit /b 0
)
if "%choice%"=="4" (
  set /p respath=请输入目标客户端的 resources 目录路径: 
  set /p appname=请输入目标客户端进程名 (可选，如 Cursor / Windsurf): 
  node build.cjs
  if "%appname%"=="" (
    node adapters\electron\install.cjs --resources "%respath%"
  ) else (
    node adapters\electron\install.cjs --resources "%respath%" --name "%appname%"
  )
  pause
  exit /b 0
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
exit /b 0
