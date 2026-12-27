@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ==================================================
echo   FM Agent — 一仓三用便携电台安装工具
echo   (Antigravity / DSH / Codex 独立浮窗)
echo ==================================================
echo.
echo   [1] 安装 / 热更新到 Antigravity (已实测 · 自动识别原版或主题钩子)
echo   [2] 安装 / 热更新到 DSH (实验性 · 请先完全退出 DSH)
echo   [3] 启动 Codex / 独立迷你浮窗 (已实测 · 关闭窗口自动退出)
echo   [4] 卸载 Antigravity / DSH 插件
echo   [5] 校验电台清单与构建产物 (npm run check)
echo   [0] 退出
echo.
set /p choice=请选择操作 (0-5): 

if "%choice%"=="1" goto :opt1
if "%choice%"=="2" goto :opt2
if "%choice%"=="3" goto :opt3
if "%choice%"=="4" goto :opt4
if "%choice%"=="5" goto :opt5
if "%choice%"=="0" goto :end

echo [!] 无效选项，请输入 0-5。
pause
exit /b 1

:opt1
call :check_node
if errorlevel 1 exit /b 1
node build.cjs
if errorlevel 1 goto :build_fail
node adapters\antigravity\install.cjs
set "rc=%ERRORLEVEL%"
pause
exit /b %rc%

:opt2
call :check_node
if errorlevel 1 exit /b 1
node build.cjs
if errorlevel 1 goto :build_fail
node adapters\dsh\install.cjs
set "rc=%ERRORLEVEL%"
pause
exit /b %rc%

:opt3
call "%~dp0adapters\codex\打开迷你电台.cmd"
exit /b %ERRORLEVEL%

:opt4
call :check_node
if errorlevel 1 exit /b 1
echo.
echo   [a] 卸载 Antigravity
echo   [d] 卸载 DSH
set /p uchoice=请选择 (a/d): 
if /i "%uchoice%"=="a" goto :uninstall_ag
if /i "%uchoice%"=="d" goto :uninstall_dsh
echo [!] 无效选项，已取消卸载。
pause
exit /b 1

:uninstall_ag
node adapters\antigravity\install.cjs --uninstall
set "rc=%ERRORLEVEL%"
pause
exit /b %rc%

:uninstall_dsh
node adapters\dsh\install.cjs --uninstall
set "rc=%ERRORLEVEL%"
pause
exit /b %rc%

:opt5
call :check_node
if errorlevel 1 exit /b 1
node scripts\check.cjs
set "rc=%ERRORLEVEL%"
if not "%rc%"=="0" goto :opt5_done
node --test scripts\sidebar.test.cjs
set "rc=%ERRORLEVEL%"
:opt5_done
pause
exit /b %rc%

:check_node
where node >nul 2>nul
if not errorlevel 1 exit /b 0
echo.
echo [!] 未检测到 Node.js，请先前往 https://nodejs.org/ 安装 Node.js 18+ 后重试。
echo [!] 若仅想打开独立电台浮窗，请重新运行并选择 [3]。
pause
exit /b 1

:build_fail
echo [!] 构建失败，已中止安装。
pause
exit /b 1

:end
exit /b 0
