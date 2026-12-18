@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Spustam lokalny nahlad webu aj Spravcu nozov (Noze Janovic / mj knives)...
echo Otvoria sa 2 karty v prehliadaci: verejny web (/web/) a spravca obsahu (/).
echo.
python scripts\add_knife.py --open both
if errorlevel 1 (
    echo.
    echo Nastala chyba pri spustani skriptu. Skontroluj, ci je nainstalovany Python a zavislosti (pip install -r requirements.txt).
    pause
)
