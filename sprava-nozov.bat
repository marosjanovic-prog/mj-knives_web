@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Spustam Spravcu nozov (Noze Janovic / mj knives)...
python scripts\add_knife.py
if errorlevel 1 (
    echo.
    echo Nastala chyba pri spustani skriptu. Skontroluj, ci je nainstalovany Python a zavislosti (pip install -r requirements.txt).
    pause
)
