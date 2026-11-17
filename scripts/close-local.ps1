$ErrorActionPreference = 'SilentlyContinue'

$ports = @(4317, 4318, 4319, 5173, 5174, 4173, 4174)
$pids = @()

foreach ($port in $ports) {
  $connections = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  foreach ($connection in $connections) {
    if ($connection.OwningProcess -and $connection.OwningProcess -ne 0) {
      $pids += [int]$connection.OwningProcess
    }
  }
}

$pids = $pids | Sort-Object -Unique

if (-not $pids) {
  Write-Host 'No hay servidores locales escuchando en los puertos del proyecto.'
} else {
  foreach ($procId in $pids) {
    $process = Get-Process -Id $procId -ErrorAction SilentlyContinue
    if ($process) {
      try {
        Stop-Process -Id $procId -Force -ErrorAction Stop
        Write-Host ("Cerrado " + $process.ProcessName + " (PID " + $procId + ")")
      } catch {
        Write-Host ("No se pudo cerrar PID " + $procId + ": " + $_.Exception.Message)
      }
    }
  }
}

$tunnels = Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" -ErrorAction SilentlyContinue |
  Where-Object {
    $_.CommandLine -like '*localhost:5173*' -or
    $_.CommandLine -like '*127.0.0.1:5173*'
  }

if ($tunnels) {
  foreach ($tunnel in $tunnels) {
    try {
      Stop-Process -Id $tunnel.ProcessId -Force -ErrorAction Stop
      Write-Host ("Tunel Cloudflare cerrado (PID " + $tunnel.ProcessId + ")")
    } catch {
      Write-Host ("No se pudo cerrar el tunel PID " + $tunnel.ProcessId + ": " + $_.Exception.Message)
    }
  }
} else {
  Write-Host 'No hay tunel de Cloudflare apuntando a localhost:5173.'
}

$titles = @(
  'Portafolio Dev 5173',
  'Portafolio Estudio',
  'Cloudflare Portafolio',
  'Cloudflare Portafolio - menu'
)

foreach ($title in $titles) {
  $windows = Get-Process | Where-Object { $_.MainWindowTitle -eq $title }
  foreach ($window in $windows) {
    try {
      Stop-Process -Id $window.Id -Force -ErrorAction Stop
      Write-Host ("Ventana cerrada: " + $title)
    } catch {
      Write-Host ("No se pudo cerrar la ventana " + $title + ": " + $_.Exception.Message)
    }
  }
}
