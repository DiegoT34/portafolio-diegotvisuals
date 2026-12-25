@echo off
setlocal
cd /d "%~dp0"
title Abrir estudio - Portafolio

where npm >nul 2>nul
if errorlevel 1 (
  echo No se encontro npm. Instala Node.js y vuelve a intentarlo.
  pause
  exit /b 1
)

echo.
echo  Iniciando el portafolio y el estudio...
echo.

powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if errorlevel 1 (
  echo  - Pagina: iniciando http://localhost:5173/
  start "Portafolio Dev 5173" cmd /k "npm run dev"
) else (
  echo  - Pagina: ya esta en http://localhost:5173/
  start "" "http://localhost:5173/"
)

powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 4317 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if errorlevel 1 (
  echo  - Estudio: iniciando http://127.0.0.1:4317/estudio-x7k2/
  start "Portafolio Estudio" cmd /k "npm run studio"
) else (
  echo  - Estudio: ya esta abierto en http://127.0.0.1:4317/estudio-x7k2/
  start "" "http://127.0.0.1:4317/estudio-x7k2/"
)

echo.
echo  Se abren dos pestanas: el portafolio (5173) y el estudio (4317/estudio-x7k2).
echo  Para cerrar todo usa CERRAR ESTUDIO.bat.
echo.
pause
endlocal
