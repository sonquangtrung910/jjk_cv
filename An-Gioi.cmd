@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "PYTHONUTF8=1"
py -3 -c "import sys; sys.exit(sys.version_info < (3,9))" >nul 2>&1
if not errorlevel 1 (
    py -3 server.py --open
    goto done
)
python -c "import sys; sys.exit(sys.version_info < (3,9))" >nul 2>&1
if not errorlevel 1 (
    python server.py --open
    goto done
)
echo Can cai Python 3.9 tro len tu https://www.python.org/downloads/windows/
echo Chon Add Python to PATH, sau do mo lai An-Gioi.cmd.
pause
popd
exit /b 1
:done
if errorlevel 1 pause
popd
