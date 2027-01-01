@echo off
chcp 65001 >nul
title JADE_DoNa LEARNING MASTERY 360° - Local Server
cd /d "%~dp0"
echo.
echo =================================================================
echo   JADE_DoNa LEARNING MASTERY 360° (Can Cau Tri Thuc - Ban V3)
echo   Dang khoi dong may chu cuc bo tai http://localhost:8360/
echo   (Dong cua so nay khi ban muon dung may chu)
echo =================================================================
echo.
start "" "http://localhost:8360/"
where python >nul 2>nul
if %errorlevel%==0 (
  python -m http.server 8360 --bind 127.0.0.1
  goto :end
)
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 -m http.server 8360 --bind 127.0.0.1
  goto :end
)
echo [Loi] Khong tim thay Python. Dang mo truc tiep index.html...
start "" "%~dp0index.html"
pause
:end
