@echo off
rem Instalador do Hibraw no servidor Windows. Coloque este arquivo em C:\Hibraw e rode como Administrador.
rem Pode rodar de novo sem medo: o que ja estiver pronto ele pula.
setlocal
set "HIBRAW_RAIZ=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = Get-Content -LiteralPath '%~f0' -Raw -Encoding UTF8; Invoke-Expression ($s.Substring($s.IndexOf('#PS' + 'INICIO')))"
echo.
pause
exit /b

#PSINICIO
# ---- Daqui para baixo é PowerShell (o cmd nunca chega aqui) ----
$ErrorActionPreference = 'Stop'
function Passo([string]$t) { Write-Host ''; Write-Host "=== $t ===" -ForegroundColor Cyan }
function Ok([string]$t) { Write-Host "  OK: $t" -ForegroundColor Green }
function Rodar([string]$exe, [string[]]$argumentos) {
    & $exe @argumentos
    if ($LASTEXITCODE -ne 0) { throw "O comando falhou: $exe $($argumentos -join ' ')" }
}
function NovaSenha {
    $b = New-Object byte[] 24
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
    [Convert]::ToBase64String($b).Replace('+', '-').Replace('/', '_').TrimEnd('=')
}
function AcharPsql {
    Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue |
        Sort-Object { [int]$_.Directory.Parent.Name } -Descending | Select-Object -First 1
}

try {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    if (-not ([Security.Principal.WindowsPrincipal]$id).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Rode como Administrador: botão direito no arquivo > "Executar como administrador".'
    }
    $raiz = $env:HIBRAW_RAIZ.TrimEnd('\')
    Set-Location $raiz
    if (-not (Test-Path (Join-Path $raiz 'package.json'))) { throw "Este arquivo precisa ficar dentro da pasta do Hibraw (onde está o package.json). Pasta atual: $raiz" }
    $nodeV = (& node --version) -replace '^v', ''
    if ([int]($nodeV.Split('.')[0]) -lt 22) { throw "O Node.js precisa ser 22 ou mais novo (está $nodeV). Instale a versão LTS de nodejs.org." }

    Passo '1/6  PostgreSQL'
    $psql = AcharPsql
    if ($psql) { Ok "já instalado ($($psql.Directory.Parent.Name))" }
    else {
        if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
            throw 'O winget não existe neste Windows. Instale o PostgreSQL 17 por postgresql.org/download/windows e rode este arquivo de novo.'
        }
        Write-Host '  Vai abrir o instalador do PostgreSQL. Use as opções padrão e:' -ForegroundColor Yellow
        Write-Host '   - na tela Password, crie a senha do usuário postgres e ANOTE;' -ForegroundColor Yellow
        Write-Host '   - na última tela, desmarque o Stack Builder.' -ForegroundColor Yellow
        & winget install --id PostgreSQL.PostgreSQL.17 --interactive --accept-package-agreements --accept-source-agreements
        $psql = AcharPsql
        if (-not $psql) { throw 'O PostgreSQL não terminou de instalar. Rode este arquivo de novo.' }
        Ok 'instalado'
    }
    Get-Service postgresql* -ErrorAction SilentlyContinue | Where-Object Status -ne 'Running' | Start-Service
    if (-not (Get-Service postgresql* -ErrorAction SilentlyContinue | Where-Object Status -eq 'Running')) { throw 'O serviço do PostgreSQL não está rodando. Reinicie o computador e rode de novo.' }
    Ok 'serviço rodando'

    Passo '2/6  Dependências do site e do bot (leva alguns minutos)'
    Rodar 'npm.cmd' @('ci', '--omit=dev', '--no-audit', '--no-fund')
    Push-Location (Join-Path $raiz 'bot')
    try { Rodar 'npm.cmd' @('install', '--omit=dev', '--no-audit', '--no-fund') } finally { Pop-Location }
    Ok 'dependências instaladas'

    Passo '3/6  Banco do Hibraw e arquivo .env'
    $envArq = Join-Path $raiz '.env'
    $senhaInstalacao = $null
    if (Test-Path $envArq) { Ok 'o .env já existe: mantive o banco e o .env como estão' }
    else {
        do { $numero = (Read-Host '  Número do chip do Hibraw, com 55 e DDD (ex.: 5511999998888)') -replace '\D', '' }
        until ($numero -match '^55\d{10,11}$')

        $senhaBanco = NovaSenha; $senhaInstalacao = NovaSenha; $tokenBot = NovaSenha
        $conectou = $false
        for ($i = 1; $i -le 3 -and -not $conectou; $i++) {
            $seg = Read-Host '  Senha do usuário postgres (a que você criou na instalação do PostgreSQL)' -AsSecureString
            $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($seg))
            $ErrorActionPreference = 'Continue'   # senha errada escreve no stderr; aqui isso não pode encerrar o script
            & $psql.FullName -U postgres -h localhost -w -tAc 'SELECT 1' *> $null
            $ErrorActionPreference = 'Stop'
            if ($LASTEXITCODE -eq 0) { $conectou = $true } else { Write-Host '  Senha não confere, tente de novo.' -ForegroundColor Yellow }
        }
        if (-not $conectou) { throw 'Não consegui entrar no PostgreSQL com a senha do usuário postgres.' }
        try {
            $existeUsuario = (& $psql.FullName -U postgres -h localhost -w -tAc "SELECT 1 FROM pg_roles WHERE rolname = 'hibraw'") -eq '1'
            $comando = if ($existeUsuario) { "ALTER USER hibraw WITH PASSWORD '$senhaBanco';" } else { "CREATE USER hibraw WITH PASSWORD '$senhaBanco';" }
            Rodar $psql.FullName @('-U', 'postgres', '-h', 'localhost', '-w', '-v', 'ON_ERROR_STOP=1', '-q', '-c', $comando)
            $existeBanco = (& $psql.FullName -U postgres -h localhost -w -tAc "SELECT 1 FROM pg_database WHERE datname = 'hibraw'") -eq '1'
            if (-not $existeBanco) { Rodar $psql.FullName @('-U', 'postgres', '-h', 'localhost', '-w', '-v', 'ON_ERROR_STOP=1', '-q', '-c', 'CREATE DATABASE hibraw OWNER hibraw;') }
        } finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue }
        Ok 'banco "hibraw" pronto'

        $t = Get-Content (Join-Path $raiz '.env.example') -Raw -Encoding UTF8
        $t = $t -replace '(?m)^NETLIFY_DB_URL=[^\r\n]*', "NETLIFY_DB_URL=postgres://hibraw:$senhaBanco@localhost:5432/hibraw"
        $t = $t -replace '(?m)^HIBRAW_SENHA=[^\r\n]*', "HIBRAW_SENHA=$senhaInstalacao"
        $t = $t -replace '(?m)^HIBRAW_BOT_TOKEN=[^\r\n]*', "HIBRAW_BOT_TOKEN=$tokenBot"
        $t = $t -replace '(?m)^BOT_NUMERO=[^\r\n]*', "BOT_NUMERO=$numero"
        [IO.File]::WriteAllText($envArq, $t, (New-Object Text.UTF8Encoding $false))
        Ok '.env criado com senhas novas e aleatórias'
    }

    Passo '4/6  Tabelas do banco'
    Rodar 'npm.cmd' @('run', 'migrar', '--silent')

    Passo '5/6  Ligar o site sozinho com o computador'
    Rodar (Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe') @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $raiz 'scripts\windows\instalar-tarefas.ps1'))
    & powercfg.exe /change standby-timeout-ac 0
    Ok 'o computador não entra mais em suspensão na tomada'

    Passo '6/6  Conferindo o site'
    $noAr = $false
    for ($i = 0; $i -lt 20 -and -not $noAr; $i++) {
        try { $null = Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:8080/' -TimeoutSec 3; $noAr = $true } catch { Start-Sleep -Seconds 2 }
    }
    if ($noAr) { Ok 'o site respondeu em http://127.0.0.1:8080' }
    else { Write-Host "  O site ainda não respondeu. Veja o registro mais novo em $raiz\logs" -ForegroundColor Yellow }

    Write-Host ''
    Write-Host '================ PRONTO ================' -ForegroundColor Green
    if ($senhaInstalacao) {
        Write-Host 'ANOTE a senha da instalação. Ela é pedida uma única vez, na tela "Primeiro acesso":' -ForegroundColor Yellow
        Write-Host "    $senhaInstalacao" -ForegroundColor White
        Write-Host '(Ela também fica guardada no .env, campo HIBRAW_SENHA.)'
    }
    Write-Host 'Ainda NÃO preencha o Primeiro acesso. Próximos passos do guia (docs\HOSPEDAGEM-WINDOWS.md):'
    Write-Host '  7. Conectar o número do Hibraw ao WhatsApp'
    Write-Host '  8. Ligar o domínio pela Cloudflare'
    Write-Host '  9. Primeiro acesso e restaurar o backup'
    Write-Host 'Para a IA no WhatsApp (opcional): coloque a ANTHROPIC_API_KEY no .env (notepad como administrador).'
}
catch {
    Write-Host ''
    Write-Host "ERRO: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host 'Corrija e rode este arquivo de novo: o que já ficou pronto é pulado.'
}
