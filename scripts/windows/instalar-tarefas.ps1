#Requires -RunAsAdministrator
# Cria as tarefas agendadas no Windows (rode no PowerShell aberto como Administrador):
#   "Hibraw"                     -> liga o site ao iniciar o computador, mesmo sem ninguém logado
#   "Hibraw - backup do banco"   -> backup diário do banco às 3h
#   "Hibraw - WhatsApp"          -> liga o bot do WhatsApp (só se o número já foi pareado)
# Rodar de novo apenas atualiza as tarefas. Para remover uma:
#   Unregister-ScheduledTask -TaskName 'Hibraw' -Confirm:$false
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

# WhatsApp (bot): só depois de parear o número do Hibraw pela primeira vez (cria bot\auth\creds.json).
if (Test-Path (Join-Path $raiz 'bot\auth\creds.json')) {
    $acaoBot = New-ScheduledTaskAction -Execute $ps -WorkingDirectory (Join-Path $raiz 'bot') `
        -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$raiz\scripts\windows\iniciar-whatsapp.ps1`""
    Register-ScheduledTask -TaskName 'Hibraw - WhatsApp' -Action $acaoBot -Trigger (New-ScheduledTaskTrigger -AtStartup) `
        -Principal $conta -Settings $ajustesSite -Description 'Bot do WhatsApp do Hibraw (Baileys)' -Force | Out-Null
    Start-ScheduledTask -TaskName 'Hibraw - WhatsApp'
    Write-Output 'Bot do WhatsApp iniciado e configurado para ligar sozinho.'
} else {
    Write-Output 'Bot do WhatsApp NAO configurado: pareie o numero primeiro (guia, passo 8) e rode este script de novo.'
}
Write-Output "Registros: $raiz\logs"
