# Ejecutar solo despues de cerrar todas las pestanas de la V2.
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$next = Join-Path $project 'node_modules\next\dist\bin\next'
$file = Join-Path $env:LOCALAPPDATA 'LotoPharelioV2\web.pid'
$web = Get-NetTCPConnection -State Listen -LocalPort 4174 -ErrorAction SilentlyContinue
if ($web) {
    $nodeId = [int](Get-Content -LiteralPath $file -Raw)
    $app = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId=$nodeId"
    $command = '"' + $app.ExecutablePath + '" ' + $next + ' start -H 127.0.0.1 -p 4174'
    if ($web.Count -gt 1 -or $web.LocalAddress -ne '127.0.0.1' -or $web.OwningProcess -ne $nodeId -or
        $app.Name -ne 'node.exe' -or $app.CommandLine.Replace('"' + $next + '"',$next) -ne $command) {
        throw 'No se pudo identificar el proceso de Loto Pharelio V2. Se cancela la parada.'
    }
    Stop-Process -Id $nodeId -ErrorAction Stop
}
node (Join-Path $PSScriptRoot 'local.mjs') --stop
if ($LASTEXITCODE -ne 0) { throw 'No se pudo detener PostgreSQL.' }
Write-Output 'Loto Pharelio V2 se ha detenido.'
