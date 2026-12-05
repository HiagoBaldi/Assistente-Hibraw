# Inicia o bot do WhatsApp do Hibraw (pasta bot\) e o reinicia sozinho se ele parar.
# Quem chama este script é a tarefa agendada "Hibraw - WhatsApp" (criada por instalar-tarefas.ps1).
# O bot lê o mesmo arquivo .env do site. Registro: logs\whatsapp-AAAA-MM.log
$ErrorActionPreference = 'Continue'
$raiz = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location (Join-Path $raiz 'bot')

$logs = Join-Path $raiz 'logs'
New-Item -ItemType Directory -Force -Path $logs | Out-Null

$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'C:\Program Files\nodejs\node.exe' }

while ($true) {
    $log = Join-Path $logs ('whatsapp-{0:yyyy-MM}.log' -f (Get-Date))
    Add-Content -Path $log -Value ('[{0:yyyy-MM-dd HH:mm:ss}] iniciando o bot do WhatsApp' -f (Get-Date))
    cmd /c "`"$node`" --env-file=..\.env index.mjs >> `"$log`" 2>&1"
    Add-Content -Path $log -Value ('[{0:yyyy-MM-dd HH:mm:ss}] o bot parou (codigo {1}); reiniciando em 30 s' -f (Get-Date), $LASTEXITCODE)
    Start-Sleep -Seconds 30
}
