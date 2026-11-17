param(
  [ValidateSet('status', 'close', 'has-tunnel')]
  [string]$Action = 'status'
)

$ErrorActionPreference = 'SilentlyContinue'

function Get-DevServer {
  Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue
}

function Get-StudioServer {
  Get-NetTCPConnection -LocalPort 4317, 4318, 4319 -State Listen -ErrorAction SilentlyContinue
}

function Get-ProjectTunnel {
  Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" -ErrorAction SilentlyContinue |
    Where-Object {
      $_.CommandLine -like '*localhost:5173*' -or
      $_.CommandLine -like '*127.0.0.1:5173*'
    }
}

switch ($Action) {
  'has-tunnel' {
    if (Get-ProjectTunnel) { exit 0 } else { exit 1 }
  }

  'status' {
    if (Get-DevServer) {
      Write-Host 'Pagina 5173: activa'
    } else {
      Write-Host 'Pagina 5173: parada'
    }

    if (Get-StudioServer) {
      Write-Host 'Estudio 4317/4318/4319: activo'
    } else {
      Write-Host 'Estudio: parado'
    }

    $tunnel = Get-ProjectTunnel
    if ($tunnel) {
      $ids = ($tunnel | ForEach-Object { $_.ProcessId }) -join ', '
      Write-Host ('Tunel Cloudflare: abierto (PID ' + $ids + ')')
      Write-Host 'La URL https://...trycloudflare.com esta en la ventana Cloudflare Portafolio.'
    } else {
      Write-Host 'Tunel Cloudflare: cerrado'
    }
  }

  'close' {
    $tunnel = Get-ProjectTunnel
    if (-not $tunnel) {
      Write-Host 'No hay tunel de Cloudflare para localhost:5173.'
      exit 0
    }

    foreach ($process in $tunnel) {
      try {
        Stop-Process -Id $process.ProcessId -Force -ErrorAction Stop
        Write-Host ('Tunel cerrado (PID ' + $process.ProcessId + ')')
      } catch {
        Write-Host ('No se pudo cerrar PID ' + $process.ProcessId + ': ' + $_.Exception.Message)
      }
    }
  }
}
