@echo off
setlocal
cd /d "%~dp0"
title Cerrar estudio - Portafolio

choice /c SN /n /m "Cerrar estudio, servidores locales y tunel de Cloudflare? (S/N): "
if errorlevel 2 (
  echo Cancelado.
  timeout /t 2 >nul
  exit /b 0
)

echo.
echo  Cerrando servidores y tunel...
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\close-local.ps1"
echo.
echo  Listo. Si queda alguna ventana abierta, cierrala manualmente.
pause
endlocal
