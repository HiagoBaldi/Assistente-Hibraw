#Requires -RunAsAdministrator
# Cria duas tarefas agendadas no Windows (rode UMA vez, no PowerShell aberto como Administrador):
#   "Hibraw"                     -> liga o site ao iniciar o computador, mesmo sem ninguém logado
#   "Hibraw - backup do banco"   -> backup diário do banco às 3h
# Rodar de novo apenas atualiza as tarefas. Para remover:
#   Unregister-ScheduledTask -TaskName 'Hibraw' -Confirm:$false
#   Unregister-ScheduledTask -TaskName 'Hibraw - backup do banco' -Confirm:$false
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
if (-not (Test-Path (Join-Path $raiz '.env'))) { throw "Crie o arquivo .env em $raiz antes (copie do .env.example)." }

$ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$conta = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest

# Site: começa ao ligar, sem limite de tempo; se a tarefa cair, o Windows tenta de novo a cada minuto.
$acaoSite = New-ScheduledTaskAction -Execute $ps -WorkingDirectory $raiz `
    -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$raiz\scripts\windows\iniciar-hibraw.ps1`""
$ajustesSite = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'Hibraw' -Action $acaoSite -Trigger (New-ScheduledTaskTrigger -AtStartup) `
    -Principal $conta -Settings $ajustesSite -Description 'Site Hibraw (servidor.mjs)' -Force | Out-Null

# Backup: todo dia às 3h; se o computador estava desligado nessa hora, roda assim que ligar.
$acaoBackup = New-ScheduledTaskAction -Execute $ps -WorkingDirectory $raiz `
    -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$raiz\scripts\windows\backup-banco.ps1`""
Register-ScheduledTask -TaskName 'Hibraw - backup do banco' -Action $acaoBackup -Trigger (New-ScheduledTaskTrigger -Daily -At 3am) `
    -Principal $conta -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries) `
    -Description 'Backup diario do banco do Hibraw' -Force | Out-Null

Start-ScheduledTask -TaskName 'Hibraw'
Write-Output 'Tarefas criadas. O Hibraw foi iniciado e vai ligar sozinho sempre que o computador iniciar.'
Write-Output "Registro do site: $raiz\logs"
