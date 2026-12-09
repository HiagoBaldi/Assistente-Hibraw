#Requires -RunAsAdministrator
# Cria as tarefas agendadas no Windows (rode no PowerShell aberto como Administrador):
#   "Hibraw"                     -> liga o site ao iniciar o computador, mesmo sem ninguém logado
#   "Hibraw - backup do banco"   -> backup diário do banco às 3h
#   "Hibraw - WhatsApp"          -> liga o bot do WhatsApp (só se o número já foi pareado)
#   "Hibraw - atualizar"         -> a cada 5 min confere o GitHub e aplica a versão nova sozinho (atualizar.ps1)
# Rodar de novo apenas atualiza as tarefas. Para remover uma:
#   Unregister-ScheduledTask -TaskName 'Hibraw' -Confirm:$false
#
# Segurança: as tarefas rodam com a conta "Serviço Local" (LOCAL SERVICE) do Windows, que tem o mínimo de
# permissões. Se alguém achar uma falha no site, não ganha o controle do computador.
# Este script também fecha as permissões: só administradores e o serviço leem o .env, os backups e a sessão do WhatsApp.
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
if (-not (Test-Path (Join-Path $raiz '.env'))) { throw "Crie o arquivo .env em $raiz antes (copie do .env.example)." }

# SIDs fixos do Windows (funcionam em qualquer idioma): Serviço Local, Sistema, Administradores.
$SERVICO = '*S-1-5-19'; $SISTEMA = '*S-1-5-18'; $ADMINS = '*S-1-5-32-544'
function Set-Permissao([string]$caminho, [string[]]$regras, [switch]$Fechar) {
    if (-not (Test-Path $caminho)) { New-Item -ItemType Directory -Force -Path $caminho | Out-Null }
    $parametros = @($caminho)
    if ($Fechar) { $parametros += '/inheritance:r' }   # tira o acesso herdado (por exemplo, de "Usuários")
    foreach ($r in $regras) { $parametros += @('/grant:r', $r) }
    & icacls.exe @parametros | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "icacls falhou em $caminho" }
}
# Projeto: o serviço só lê. Pastas que ele precisa gravar: logs, backups e a sessão do WhatsApp.
Set-Permissao $raiz @("${SERVICO}:(OI)(CI)RX")
Set-Permissao (Join-Path $raiz 'logs') @("${SISTEMA}:(OI)(CI)F", "${ADMINS}:(OI)(CI)F", "${SERVICO}:(OI)(CI)M") -Fechar
Set-Permissao (Join-Path $raiz 'backups') @("${SISTEMA}:(OI)(CI)F", "${ADMINS}:(OI)(CI)F", "${SERVICO}:(OI)(CI)M") -Fechar
Set-Permissao (Join-Path $raiz 'bot\auth') @("${SISTEMA}:(OI)(CI)F", "${ADMINS}:(OI)(CI)F", "${SERVICO}:(OI)(CI)M") -Fechar
& icacls.exe (Join-Path $raiz '.env') /inheritance:r /grant:r "${SISTEMA}:F" "${ADMINS}:F" "${SERVICO}:R" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'icacls falhou no .env' }

$ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$conta = New-ScheduledTaskPrincipal -UserId 'NT AUTHORITY\LOCALSERVICE' -LogonType ServiceAccount -RunLevel Limited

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

# Atualização automática: a cada 5 minutos confere o GitHub e, se houver versão nova, aplica e religa (atualizar.ps1 -Auto).
# Roda como Sistema, porque precisa parar e ligar as outras tarefas e gravar na pasta do projeto.
$acaoAtualizar = New-ScheduledTaskAction -Execute $ps -WorkingDirectory $raiz `
    -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$raiz\scripts\windows\atualizar.ps1`" -Auto"
$gatilhoAtualizar = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 5)
$ajustesAtualizar = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
Register-ScheduledTask -TaskName 'Hibraw - atualizar' -Action $acaoAtualizar -Trigger $gatilhoAtualizar `
    -Principal (New-ScheduledTaskPrincipal -UserId 'S-1-5-18' -LogonType ServiceAccount -RunLevel Highest) `
    -Settings $ajustesAtualizar -Description 'Atualiza o Hibraw pelo GitHub (ramo feature/multi-user) a cada 5 minutos' -Force | Out-Null

Stop-ScheduledTask -TaskName 'Hibraw' -ErrorAction SilentlyContinue
Start-ScheduledTask -TaskName 'Hibraw'
Write-Output 'Tarefas criadas. O Hibraw foi iniciado (conta Servico Local) e vai ligar sozinho sempre que o computador iniciar.'

# WhatsApp (bot): só depois de parear o número do Hibraw pela primeira vez (cria bot\auth\creds.json).
if (Test-Path (Join-Path $raiz 'bot\auth\creds.json')) {
    $acaoBot = New-ScheduledTaskAction -Execute $ps -WorkingDirectory (Join-Path $raiz 'bot') `
        -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$raiz\scripts\windows\iniciar-whatsapp.ps1`""
    Register-ScheduledTask -TaskName 'Hibraw - WhatsApp' -Action $acaoBot -Trigger (New-ScheduledTaskTrigger -AtStartup) `
        -Principal $conta -Settings $ajustesSite -Description 'Bot do WhatsApp do Hibraw (Baileys)' -Force | Out-Null
    Stop-ScheduledTask -TaskName 'Hibraw - WhatsApp' -ErrorAction SilentlyContinue
    Start-ScheduledTask -TaskName 'Hibraw - WhatsApp'
    Write-Output 'Bot do WhatsApp iniciado e configurado para ligar sozinho.'
} else {
    Write-Output 'Bot do WhatsApp NAO configurado: pareie o numero primeiro (guia, passo 7) e rode este script de novo.'
}
Write-Output "Registros: $raiz\logs"
