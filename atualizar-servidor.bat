@echo off
rem Atualiza o Hibraw no servidor pelo git (GitHub). Fica em C:\Hibraw; rode como Administrador.
rem Na primeira vez, transforma a pasta copiada do zip numa copia do repositorio, sem mexer no .env,
rem nos backups, nos logs nem na sessao do WhatsApp (nenhum deles vai para o git).
setlocal
set "HIBRAW_RAIZ=%~dp0"
set "HIBRAW_RAMO=%~1"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = Get-Content -LiteralPath '%~f0' -Raw -Encoding UTF8; Invoke-Expression ($s.Substring($s.IndexOf('#PS' + 'INICIO')))"
echo.
pause
exit /b

#PSINICIO
# ---- Daqui para baixo é PowerShell (o cmd nunca chega aqui) ----
$ErrorActionPreference = 'Stop'
$REPO = 'https://github.com/HiagoBaldi/Assistente-Hibraw.git'
$RAMO = if ($env:HIBRAW_RAMO) { $env:HIBRAW_RAMO } else { 'feature/multi-user' }
$TAREFAS = @('Hibraw', 'Hibraw - WhatsApp')
function Passo([string]$t) { Write-Host ''; Write-Host "=== $t ===" -ForegroundColor Cyan }
function Ok([string]$t) { Write-Host "  OK: $t" -ForegroundColor Green }
function Rodar([string]$exe, [string[]]$argumentos) {
    & $exe @argumentos
    if ($LASTEXITCODE -ne 0) { throw "O comando falhou: $exe $($argumentos -join ' ')" }
}
function PararHibraw {
    foreach ($t in $TAREFAS) { Stop-ScheduledTask -TaskName $t -ErrorAction SilentlyContinue }
    # O Node do site e do bot pode continuar vivo depois de parar a tarefa: encerra só esses dois
    # (as linhas de comando que iniciar-hibraw.ps1 e iniciar-whatsapp.ps1 usam).
    Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -match '--env-file=(\.\.\\)?\.env\s+(servidor|index)\.mjs' } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 2
}
function LigarHibraw {
    foreach ($t in $TAREFAS) { if (Get-ScheduledTask -TaskName $t -ErrorAction SilentlyContinue) { Start-ScheduledTask -TaskName $t } }
}

$parado = $false
try {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    if (-not ([Security.Principal.WindowsPrincipal]$id).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Rode como Administrador: botão direito no arquivo > "Executar como administrador".'
    }
    $raiz = $env:HIBRAW_RAIZ.TrimEnd('\')
    Set-Location $raiz
    if (-not (Test-Path (Join-Path $raiz 'package.json'))) { throw "Este arquivo precisa ficar dentro da pasta do Hibraw. Pasta atual: $raiz" }
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
        throw 'O git não está instalado. Rode no Terminal (Admin): winget install --id Git.Git -e   e depois abra o Terminal de novo.'
    }
    # A pasta é de outro dono (Administradores x seu usuário): sem isto o git recusa trabalhar nela.
    if (-not ((& git config --global --get-all safe.directory 2>$null) -contains ($raiz -replace '\\', '/'))) {
        Rodar 'git' @('config', '--global', '--add', 'safe.directory', ($raiz -replace '\\', '/'))
    }

    Passo "1/5  Baixando a versão nova do GitHub (ramo $RAMO)"
    $primeiraVez = -not (Test-Path (Join-Path $raiz '.git'))
    if ($primeiraVez) {
        Rodar 'git' @('init', '-q')
        Rodar 'git' @('remote', 'add', 'origin', $REPO)
    }
    Rodar 'git' @('fetch', '--quiet', 'origin', $RAMO)
    if (-not $primeiraVez) {
        $mexidos = & git status --porcelain --untracked-files=no
        if ($mexidos) {
            Write-Host $($mexidos -join "`n")
            throw 'Há arquivos do Hibraw alterados à mão neste servidor (listados acima). Não atualizei para não apagar essas mudanças.'
        }
    }
    $antes = if ($primeiraVez) { '' } else { (& git rev-parse HEAD).Trim() }
    $depois = (& git rev-parse "origin/$RAMO").Trim()
    if ($antes -eq $depois) { Ok 'já estava na versão mais nova'; return }
    $muda = if ($antes) { & git diff --name-only $antes $depois } else { @('package-lock.json', 'bot/package.json', 'netlify/database/migrations/') }

    Passo '2/5  Parando o site e o bot'
    PararHibraw; $parado = $true
    Ok 'parados'

    Passo '3/5  Aplicando os arquivos novos'
    # Na primeira vez sobrescreve os arquivos copiados do zip; .env, backups, logs, bot\auth e node_modules ficam (são ignorados pelo git).
    Rodar 'git' @('checkout', '-q', '-f', '-B', $RAMO, "origin/$RAMO")
    Rodar 'git' @('branch', '-q', "--set-upstream-to=origin/$RAMO", $RAMO)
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
    $noAr = $false
    for ($i = 0; $i -lt 20 -and -not $noAr; $i++) {
        try { $null = Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:8080/' -TimeoutSec 3; $noAr = $true } catch { Start-Sleep -Seconds 2 }
    }
    if ($noAr) { Ok 'o site respondeu em http://127.0.0.1:8080' }
    else { Write-Host "  O site ainda não respondeu. Veja o registro mais novo em $raiz\logs" -ForegroundColor Yellow }
    Write-Host ''
    Write-Host '========== HIBRAW ATUALIZADO ==========' -ForegroundColor Green
}
catch {
    Write-Host ''
    Write-Host "ERRO: $($_.Exception.Message)" -ForegroundColor Red
    if ($parado) { Write-Host '  Ligando o site e o bot de novo na versão que estiver na pasta...'; LigarHibraw }
}
