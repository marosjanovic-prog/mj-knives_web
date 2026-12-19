@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================================
echo   Publikovanie webu Noze Janovic na GitHub Pages
echo ========================================================
echo.

where git >nul 2>&1
if errorlevel 1 (
    echo [CHYBA] Git nebol najdeny v systeme.
    pause
    exit /b 1
)

:: 1. Rychla validacia data/noze.json pred odoslanim
where python >nul 2>&1
if not errorlevel 1 (
    if exist "scripts\finalize_knives.py" (
        echo [1/3] Kontrolujem data\noze.json a fotky...
        python scripts\finalize_knives.py
        if errorlevel 1 (
            echo.
            echo [CHYBA] Validacia data\noze.json zlyhala. Publikovanie bolo zastavene.
            pause
            exit /b 1
        )
        echo.
    )
)

:: 2. Kontrola lokalnych zmien
set "HAS_CHANGES="
for /f "delims=" %%L in ('git status --porcelain') do set "HAS_CHANGES=1"

if not defined HAS_CHANGES (
    set "AHEAD=0"
    for /f "delims=" %%C in ('git rev-list --count @{u}..HEAD 2^>nul') do set "AHEAD=%%C"
    if "%AHEAD%"=="0" (
        echo Ziadne nove zmeny na nahratie - web na GitHube je uz aktualny.
        echo.
        pause
        exit /b 0
    )
    echo [2/3] Ziadne nove neulozene zmeny, odosielam pripravene commity (%AHEAD%)...
    goto :push
)

echo [2/3] Pripravujem zmeny na nahratie:
git status --short
echo.

git add -A
if errorlevel 1 (
    echo [CHYBA] Nepodarilo sa pripravit subory (git add).
    pause
    exit /b 1
)

set "STAMP="
for /f "usebackq delims=" %%T in (`powershell -NoProfile -Command "Get-Date -Format 'yyyy-MM-dd HH:mm'" 2^>nul`) do set "STAMP=%%T"
if not defined STAMP set "STAMP=%DATE% %TIME:~0,5%"

if "%~1"=="" (
    set "COMMIT_MSG=Aktualizacia webu (%STAMP%)"
) else (
    set "COMMIT_MSG=%~1"
)

git commit -m "%COMMIT_MSG%"
if errorlevel 1 (
    echo.
    echo [CHYBA] Nepodarilo sa vytvorit commit.
    pause
    exit /b 1
)
echo.

:push
echo [3/3] Nahravam na GitHub...
git push
if errorlevel 1 (
    echo.
    echo [CHYBA] Nahravanie na GitHub zlyhalo.
    echo Skontroluj pripojenie na internet alebo skus spustit: git pull --rebase
    pause
    exit /b 1
)

echo.
echo ========================================================
echo   HOTOVO! Aktualizacia bola uspesne nahrana na GitHub.
echo   Zivy web sa aktualizuje priblizne do 1-2 minut:
echo   https://marosjanovic-prog.github.io/mj-knives_web/
echo ========================================================
echo.
pause
exit /b 0
