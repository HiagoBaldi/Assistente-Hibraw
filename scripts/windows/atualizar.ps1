#Requires -RunAsAdministrator
# Atualiza o Hibraw no servidor pelo git (GitHub): baixa o ramo, aplica, instala dependências, migra o banco e religa.
#   Na mão:       atualizar-servidor.bat (na pasta do Hibraw, como Administrador)
#   Automático:   a tarefa "Hibraw - atualizar" (criada por instalar-tarefas.ps1) roda isto a cada 5 minutos com -Auto.
#                 Sem commit novo, não faz nada nem grava registro. Com commit novo, grava em logs\atualizar-AAAA-MM.log.
# Na primeira vez, transforma a pasta copiada do zip numa cópia do repositório, sem mexer no .env, nos backups,
# nos logs, na sessão do WhatsApp nem no túnel (nenhum deles vai para o git).
param([switch]$Auto, [string]$Ramo = $(if ($env:HIBRAW_RAMO) { $env:HIBRAW_RAMO } else { 'feature/multi-user' }))
$ErrorActionPreference = 'Stop'
$REPO = 'https://github.com/HiagoBaldi/Assistente-Hibraw.git'
$TAREFAS = @('Hibraw', 'Hibraw - WhatsApp')
$raiz = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$registro = $null

function Escrever([string]$t, [string]$cor = 'Gray') {
    if ($registro) { Add-Content -Path $registro -Value ('[{0:yyyy-MM-dd HH:mm:ss}] {1}' -f (Get-Date), $t) -Encoding UTF8 }
    if (-not $Auto) { Write-Host $t -ForegroundColor $cor }
}
function Passo([string]$t) { Escrever ''; Escrever "=== $t ===" 'Cyan' }
function Ok([string]$t) { Escrever "  OK: $t" 'Green' }
function Rodar([string]$exe, [string[]]$argumentos) {
    # No PowerShell 5.1, aviso de programa (stderr) com 2>&1 vira erro fatal se ErrorActionPreference = Stop.
    $ErrorActionPreference = 'Continue'
    $saida = & $exe @argumentos 2>&1
    $codigo = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    foreach ($l in $saida) { Escrever "  $l" }
    if ($codigo -ne 0) { throw "O comando falhou: $exe $($argumentos -join ' ')" }
}
function PararHibraw {
    foreach ($t in $TAREFAS) { Stop-ScheduledTask -TaskName $t -ErrorAction SilentlyContinue }
    # O Node do site e do bot pode continuar vivo depois de parar a tarefa: encerra só esses dois
    # (e o PowerShell que os reinicia, de iniciar-hibraw.ps1 e iniciar-whatsapp.ps1).
    Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
        Where-Object { ($_.Name -eq 'node.exe' -and $_.CommandLine -match '--env-file=(\.\.\\)?\.env\s+(servidor|index)\.mjs') -or
                       ($_.Name -eq 'powershell.exe' -and $_.CommandLine -match 'iniciar-(hibraw|whatsapp)\.ps1') } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 2
}
function LigarHibraw {
    foreach ($t in $TAREFAS) { if (Get-ScheduledTask -TaskName $t -ErrorAction SilentlyContinue) { Start-ScheduledTask -TaskName $t } }
}
function PortaDoSite {
    $linha = Get-Content (Join-Path $raiz '.env') -ErrorAction SilentlyContinue | Where-Object { $_ -match '^\s*PORTA\s*=\s*\d+' } | Select-Object -First 1
    if ($linha) { return [int](($linha -split '=', 2)[1].Trim()) } else { return 8080 }
}

$parado = $false
try {
    Set-Location $raiz
    if (-not (Test-Path (Join-Path $raiz 'package.json'))) { throw "Pasta do Hibraw não encontrada: $raiz" }
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
        throw 'O git não está instalado. Rode no Terminal (Admin): winget install --id Git.Git -e   e depois abra o Terminal de novo.'
    }
    # A pasta é de outro dono (Administradores x seu usuário): sem isto o git recusa trabalhar nela.
    $pastaGit = $raiz -replace '\\', '/'
    if (-not ((& git config --global --get-all safe.directory 2>$null) -contains $pastaGit)) {
        & git config --global --add safe.directory $pastaGit
    }

    $primeiraVez = -not (Test-Path (Join-Path $raiz '.git'))
    if ($primeiraVez) {
        & git init -q
        & git remote add origin $REPO
    }
    $ErrorActionPreference = 'Continue'; & git fetch --quiet origin $Ramo 2>$null; $ErrorActionPreference = 'Stop'
    if ($LASTEXITCODE -ne 0) {
        if ($Auto) { return } # sem internet agora: tenta de novo na próxima rodada, sem encher o registro
        throw "Não consegui baixar o ramo $Ramo do GitHub (sem internet?)."
    }
    $antes = if ($primeiraVez) { '' } else { (& git rev-parse HEAD).Trim() }
    $depois = (& git rev-parse "origin/$Ramo").Trim()
    if ($antes -eq $depois) { if (-not $Auto) { Ok 'já estava na versão mais nova' }; return }

    # A partir daqui há o que fazer: no modo automático passa a gravar o registro.
    $pastaLogs = Join-Path $raiz 'logs'
    New-Item -ItemType Directory -Force -Path $pastaLogs | Out-Null
    $registro = Join-Path $pastaLogs ('atualizar-{0:yyyy-MM}.log' -f (Get-Date))
    Passo "1/5  Versão nova no GitHub (ramo $Ramo): $($depois.Substring(0, 7))"
    if (-not $primeiraVez) {
        $mexidos = & git status --porcelain --untracked-files=no
        if ($mexidos) {
            Escrever ($mexidos -join "`n")
            throw 'Há arquivos do Hibraw alterados à mão neste servidor (listados acima). Não atualizei para não apagar essas mudanças.'
        }
    }
    $muda = if ($antes) { & git diff --name-only $antes $depois } else { @('package-lock.json', 'bot/package.json', 'scripts/windows/') }
    Escrever ("  arquivos alterados: " + (@($muda) -join ', '))

    Passo '2/5  Parando o site e o bot'
    PararHibraw; $parado = $true
    Ok 'parados'

    Passo '3/5  Aplicando os arquivos novos'
    # Na primeira vez sobrescreve os arquivos copiados do zip; .env, backups, logs, bot\auth e node_modules ficam (são ignorados pelo git).
    Rodar 'git' @('checkout', '-q', '-f', '-B', $Ramo, "origin/$Ramo")
    Rodar 'git' @('branch', '-q', "--set-upstream-to=origin/$Ramo", $Ramo)
    Ok "versão $($depois.Substring(0, 7))"

    Passo '4/5  Dependências e banco'
    if ($muda -match '^package(-lock)?\.json$' -or -not (Test-Path (Join-Path $raiz 'node_modules'))) {
        Rodar 'npm.cmd' @('ci', '--omit=dev', '--no-audit', '--no-fund')
    } else { Ok 'dependências do site sem mudança' }
    if ($muda -match '^bot/package(-lock)?\.json$' -or -not (Test-Path (Join-Path $raiz 'bot\node_modules'))) {
        Push-Location (Join-Path $raiz 'bot')
        try { Rodar 'npm.cmd' @('install', '--omit=dev', '--no-audit', '--no-fund') } finally { Pop-Location }
    } else { Ok 'dependências do bot sem mudança' }
    Rodar 'npm.cmd' @('run', 'migrar', '--silent')
    # Permissões e tarefas podem ter mudado na versão nova: o instalador só atualiza (não apaga nada).
    if ($muda -match '^scripts/windows/') {
        Rodar (Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe') @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $raiz 'scripts\windows\instalar-tarefas.ps1'))
    }

    Passo '5/5  Ligando de novo'
    LigarHibraw; $parado = $false
    $porta = PortaDoSite
    $noAr = $false
    for ($i = 0; $i -lt 20 -and -not $noAr; $i++) {
        try { $null = Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:$porta/" -TimeoutSec 3; $noAr = $true } catch { Start-Sleep -Seconds 2 }
    }
    if ($noAr) { Ok "o site respondeu em http://127.0.0.1:$porta" }
    else { Escrever "  O site ainda não respondeu. Veja o registro mais novo em $raiz\logs" 'Yellow' }
    Escrever '========== HIBRAW ATUALIZADO ==========' 'Green'
}
catch {
    if (-not $registro) {
        $pastaLogs = Join-Path $raiz 'logs'
        New-Item -ItemType Directory -Force -Path $pastaLogs -ErrorAction SilentlyContinue | Out-Null
        $registro = Join-Path $pastaLogs ('atualizar-{0:yyyy-MM}.log' -f (Get-Date))
    }
    Escrever "ERRO: $($_.Exception.Message)" 'Red'
    if ($parado) { Escrever '  Ligando o site e o bot de novo na versão que estiver na pasta...'; LigarHibraw }
    exit 1
}
