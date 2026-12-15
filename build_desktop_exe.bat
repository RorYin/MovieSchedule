@echo off
setlocal EnableExtensions EnableDelayedExpansion

cd /d "%~dp0"

echo ============================================================================
echo  CineSchedule Studio - Windows Desktop EXE Builder
echo ============================================================================
echo.

where python >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python 3.10+ was not found in PATH. Install Python and retry.
    if /i "%~1" neq "--no-pause" pause
    exit /b 1
)

echo [1/4] Checking required build packages (pyinstaller, pywebview, certifi, pillow)...
python -c "import PyInstaller, webview, certifi, PIL" >nul 2>&1
if errorlevel 1 (
    python -m pip install --upgrade pip
    python -m pip install pyinstaller pywebview certifi pillow
    if errorlevel 1 (
        echo [ERROR] Failed to install required Python build dependencies.
        if /i "%~1" neq "--no-pause" pause
        exit /b 1
    )
)

echo [2/4] Staging webapp assets and binding .env directly into EXE module...
set "STAGE_DIR=%CD%\build\webapp_pkg"
set "GEN_MOD_DIR=%CD%\build\generated_mod"
if exist "%STAGE_DIR%" rmdir /s /q "%STAGE_DIR%"
if exist "%GEN_MOD_DIR%" rmdir /s /q "%GEN_MOD_DIR%"
mkdir "%STAGE_DIR%"
mkdir "%STAGE_DIR%\static"
mkdir "%STAGE_DIR%\template"
mkdir "%STAGE_DIR%\presets"
mkdir "%GEN_MOD_DIR%"

xcopy /E /I /Q /Y "%CD%\static\*" "%STAGE_DIR%\static\" >nul
xcopy /E /I /Q /Y "%CD%\template\*" "%STAGE_DIR%\template\" >nul
xcopy /E /I /Q /Y "%CD%\presets\*" "%STAGE_DIR%\presets\" >nul

if exist "%CD%\.env" (
    echo       Binding local .env inside EXE bytecode (never exposed in LocalAppData)
    set "ENV_SRC=%CD%\.env"
) else (
    echo       [WARN] Local .env not found; binding .env.example inside EXE bytecode
    set "ENV_SRC=%CD%\.env.example"
)
python -c "from pathlib import Path; import desktop_launcher; desktop_launcher.build_embedded_env_module(Path(r'%ENV_SRC%'), Path(r'%GEN_MOD_DIR%\_embedded_env.py'))"
if errorlevel 1 (
    echo [ERROR] Failed to prepare embedded environment module.
    if /i "%~1" neq "--no-pause" pause
    exit /b 1
)

set "ICON_SRC=%CD%\android\app\src\main\res\mipmap-xxxhdpi\ic_launcher.png"
set "ICON_OUT=%CD%\build\desktop_icon.ico"
set "ICON_ARG="
if exist "%ICON_SRC%" (
    python -c "from PIL import Image; img=Image.open(r'%ICON_SRC%'); img.save(r'%ICON_OUT%', format='ICO', sizes=[(256,256),(128,128),(64,64),(48,48),(32,32),(16,16)])"
    if exist "%ICON_OUT%" (
        copy /Y "%ICON_OUT%" "%STAGE_DIR%\desktop_icon.ico" >nul
        set ICON_ARG=--icon "%ICON_OUT%"
    )
)

echo [3/4] Building CineScheduleStudio.exe with PyInstaller...
python -m PyInstaller ^
    --noconfirm ^
    --clean ^
    --onefile ^
    --windowed ^
    --name CineScheduleStudio ^
    %ICON_ARG% ^
    --paths "%GEN_MOD_DIR%" ^
    --add-data "%STAGE_DIR%;webapp" ^
    --collect-all webview ^
    --collect-all certifi ^
    --hidden-import _embedded_env ^
    --hidden-import app ^
    --hidden-import bookmyshow_import ^
    --hidden-import subscriptions ^
    --hidden-import pythonnet ^
    --hidden-import clr ^
    --hidden-import clr_loader ^
    --hidden-import webview.platforms.edgechromium ^
    --hidden-import webview.platforms.winforms ^
    "%CD%\desktop_launcher.py"

set "BUILD_ERR=%ERRORLEVEL%"

echo [4/4] Cleaning temporary build staging and generated secret module...
if exist "%STAGE_DIR%" rmdir /s /q "%STAGE_DIR%"
if exist "%GEN_MOD_DIR%" rmdir /s /q "%GEN_MOD_DIR%"

if not "%BUILD_ERR%"=="0" (
    echo.
    echo [ERROR] PyInstaller build failed.
    if /i "%~1" neq "--no-pause" pause
    exit /b 1
)

if exist "%CD%\dist\CineScheduleStudio.exe" (
    echo.
    echo ============================================================================
    echo  SUCCESS! Shareable desktop executable created at:
    echo  %CD%\dist\CineScheduleStudio.exe
    echo ============================================================================
    echo.
) else (
    echo [ERROR] Build finished without producing dist\CineScheduleStudio.exe
    exit /b 1
)

exit /b 0
