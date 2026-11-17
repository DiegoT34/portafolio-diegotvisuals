@echo off
setlocal
cd /d "%~dp0"
title Cloudflare Portafolio - menu

:menu
cls
echo.
echo  Cloudflare para el portafolio
echo  -----------------------------
echo  1. Abrir tunel  (http://localhost:5173)
echo  2. Cerrar tunel
echo  3. Ver estado
echo  4. Salir
echo.
choice /c 1234 /n /m "Elige una opcion: "
if errorlevel 4 goto end
if errorlevel 3 goto status
if errorlevel 2 goto close
if errorlevel 1 goto open
goto end

:open
where cloudflared >nul 2>nul
if errorlevel 1 (
  echo.
  echo No se encontro cloudflared en el PATH.
  echo Instalalo desde https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
  echo.
  pause
  goto menu
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\cloudflare.ps1" -Action has-tunnel
if not errorlevel 1 (
  echo.
  echo Ya hay un tunel abierto para localhost:5173.
  echo Mira la ventana "Cloudflare Portafolio" para la URL.
  echo.
  pause
  goto menu
)

powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if errorlevel 1 (
  echo.
  echo Iniciando el servidor de la pagina en 5173...
  start "Portafolio Dev 5173" cmd /k "npm run dev"
  echo Esperando a que responda el puerto 5173...
  powershell -NoProfile -Command "$ok=$false; for ($i=0; $i -lt 30; $i++) { if (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) { $ok=$true; break }; Start-Sleep -Seconds 1 }; if ($ok) { exit 0 } else { exit 1 }"
  if errorlevel 1 (
    echo.
    echo No se pudo iniciar 5173. Revisa la ventana "Portafolio Dev 5173".
    echo.
    pause
    goto menu
  )
)

start "Cloudflare Portafolio" cmd /k "cloudflared tunnel --url http://localhost:5173"
echo.
echo  Tunel iniciado.
echo  La URL https://...trycloudflare.com aparece en la ventana "Cloudflare Portafolio".
echo  Copiala y compartela para probar el portafolio desde fuera.
echo.
echo  IMPORTANTE: no apuntes el tunel al 4317; ese es el estudio y no tiene login.
echo.
pause
goto menu

:close
echo.
echo  Cerrando tunel de Cloudflare...
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\cloudflare.ps1" -Action close
taskkill /FI "WINDOWTITLE eq Cloudflare Portafolio" /T /F >nul 2>nul
echo.
pause
goto menu

:status
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\cloudflare.ps1" -Action status
echo.
pause
goto menu

:end
endlocal
