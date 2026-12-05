@echo off
chcp 65001 >nul
title Accompanist Studio - YouTube Proxy
cd /d "%~dp0"

rem ---- 找 Node：系统安装版 -> WorkBuddy 自带版 -> PATH ----
set "NODE="
if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE for /d %%D in ("%USERPROFILE%\.workbuddy-ai\binaries\node\versions\*") do if exist "%%D\node.exe" set "NODE=%%D\node.exe"
if not defined NODE for %%P in (node.exe) do if not defined NODE set "NODE=%%~$PATH:P"

if not defined NODE goto nonode

echo.
echo   Node: %NODE%
echo   正在探测可用线路，需要几秒，请稍候...
echo.

rem 先把工作台打开（页面会自动发现中转）
start "" "%~dp0index.html"

"%NODE%" "%~dp0yt-proxy.js"

echo.
echo   中转已停止。关掉这个窗口不影响已打开的页面，只是搜索会失效。
pause
exit /b 0

:nonode
echo.
echo   [X] 没有找到 Node.js。
echo.
echo   这个中转程序需要 Node 才能跑。两个选择：
echo     1. 装一个（推荐，一路下一步即可）：https://nodejs.org
echo     2. 把 WorkBuddy 自带的 node.exe 完整路径告诉我，我写死进来。
echo.
pause
exit /b 1
