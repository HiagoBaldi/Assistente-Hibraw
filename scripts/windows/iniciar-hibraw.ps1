# Inicia o Hibraw e o reinicia sozinho se ele parar.
# Quem chama este script é a tarefa agendada "Hibraw" (criada por instalar-tarefas.ps1), ao ligar o computador.
# O registro fica em logs\hibraw-AAAA-MM.log (um arquivo por mês).
$ErrorActionPreference = 'Continue'
$raiz = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $raiz

$logs = Join-Path $raiz 'logs'
New-Item -ItemType Directory -Force -Path $logs | Out-Null

$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'C:\Program Files\nodejs\node.exe' }

while ($true) {
    $log = Join-Path $logs ('hibraw-{0:yyyy-MM}.log' -f (Get-Date))
    Add-Content -Path $log -Value ('[{0:yyyy-MM-dd HH:mm:ss}] iniciando o Hibraw' -f (Get-Date))
    # cmd faz o redirecionamento para o log sair em texto comum (o PowerShell 5.1 gravaria em UTF-16).
    cmd /c "`"$node`" --env-file=.env servidor.mjs >> `"$log`" 2>&1"
    Add-Content -Path $log -Value ('[{0:yyyy-MM-dd HH:mm:ss}] o Hibraw parou (codigo {1}); reiniciando em 10 s' -f (Get-Date), $LASTEXITCODE)
    Start-Sleep -Seconds 10
}
