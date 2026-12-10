# Backup do banco do Hibraw (PostgreSQL) em backups\hibraw-AAAA-MM-DD.dump.
# Roda todo dia às 3h pela tarefa "Hibraw - backup do banco". Guarda os últimos 30 dias.
# Para voltar um backup, veja "Restaurar um backup" em docs\HOSPEDAGEM-WINDOWS.md.
# Dica: copie a pasta backups para outro lugar (OneDrive, HD externo). Se o disco morrer, o backup vai junto.
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)

$linha = Get-Content (Join-Path $raiz '.env') | Where-Object { $_ -match '^\s*NETLIFY_DB_URL\s*=' } | Select-Object -First 1
if (-not $linha) { throw 'NETLIFY_DB_URL nao encontrado no arquivo .env' }
$url = [Uri](($linha -split '=', 2)[1].Trim().Trim('"'))

# A senha vai pela variável PGPASSWORD (só este processo vê), nunca na linha de comando (que outros usuários do PC enxergam).
$usuario, $senha = $url.UserInfo -split ':', 2
$porta = if ($url.Port -gt 0) { $url.Port } else { 5432 }
$banco = $url.AbsolutePath.TrimStart('/')
$env:PGPASSWORD = [Uri]::UnescapeDataString([string]$senha)

# O pg_dump da versão mais nova do PostgreSQL instalada.
$pgdump = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\pg_dump.exe' -ErrorAction SilentlyContinue |
    Sort-Object { [int]($_.Directory.Parent.Name -replace '\D', '') } -Descending | Select-Object -First 1
if (-not $pgdump) { throw 'pg_dump.exe nao encontrado em C:\Program Files\PostgreSQL' }

$pasta = Join-Path $raiz 'backups'
New-Item -ItemType Directory -Force -Path $pasta | Out-Null
$arquivo = Join-Path $pasta ('hibraw-{0:yyyy-MM-dd}.dump' -f (Get-Date))

try {
    & $pgdump.FullName --format=custom --no-owner "--file=$arquivo" "--host=$($url.Host)" "--port=$porta" "--username=$([Uri]::UnescapeDataString($usuario))" "--dbname=$banco"
    if ($LASTEXITCODE -ne 0) { throw "pg_dump falhou (codigo $LASTEXITCODE)" }
} finally {
    Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}

Get-ChildItem $pasta -Filter 'hibraw-*.dump' | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-30) } | Remove-Item -Force
Write-Output "Backup salvo em $arquivo"
