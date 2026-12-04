# Configura o login do Hibraw no Netlify e publica de novo.
# Use -Celular para cadastrar só o número do WhatsApp, sem mexer na senha.
# Use -Leitura para cadastrar a senha só de leitura (para quem só vai olhar, ex.: seu chefe).
# Use -Bot para criar a chave que liga o bot do WhatsApp (Baileys) ao Hibraw.
# Use -Meta para cadastrar as chaves da API oficial do WhatsApp (token, Phone number ID e App secret).
param([switch]$Celular, [switch]$Leitura, [switch]$Bot, [switch]$Meta)
# A senha é digitada aqui, escondida, e vai direto para o Netlify como variável secreta.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$contextos = @('production', 'deploy-preview', 'branch-deploy')
# O Netlify CLI e o login dele foram instalados de dentro do app Claude, que guarda o AppData\Roaming numa
# pasta própria. Aponta o AppData desta execução para lá, para achar o CLI e o login já feito.
$virtual = Join-Path $env:LOCALAPPDATA 'Packages\AnthropicPBC.Claude_fnn82j28hfe8t\LocalCache\Roaming'
if (-not (Get-Command netlify -ErrorAction SilentlyContinue) -and (Test-Path "$virtual\npm\netlify.cmd")) { $env:APPDATA = $virtual }
foreach ($d in @("$env:APPDATA\npm", "$env:ProgramFiles\nodejs")) {
  if ((Test-Path $d) -and (($env:PATH -split ';') -notcontains $d)) { $env:PATH = "$d;$env:PATH" }
}
if (-not (Get-Command netlify -ErrorAction SilentlyContinue)) { throw 'Netlify CLI não encontrado. Rode: npm install -g netlify-cli' }

function Read-Secreto([string]$pergunta) {
  $s = Read-Host $pergunta -AsSecureString
  $p = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }
}

function Set-Variavel([string]$nome, [string]$valor) {
  netlify env:set $nome $valor --secret --context @contextos --force | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Não consegui gravar $nome no Netlify." }
  Write-Host "  $nome gravada." -ForegroundColor Green
}

if ($Meta) {
  Write-Host ''
  Write-Host '=== Chaves do WhatsApp (Meta) ===' -ForegroundColor Cyan
  Write-Host 'Cole cada valor e aperte Enter. O token e o App secret não aparecem enquanto você cola (é normal).'
  Write-Host 'Para pular um item e manter o que já está no Netlify, só aperte Enter.'
  $token = (Read-Secreto 'Access token (WhatsApp > Configuração da API)').Trim()
  if ($token) { Set-Variavel 'WHATSAPP_TOKEN' $token }
  $phone = ((Read-Host 'Phone number ID (número logo abaixo do número de teste)') -replace '\D', '')
  if ($phone) { Set-Variavel 'WHATSAPP_PHONE_ID' $phone }
  $segredo = (Read-Secreto 'App secret (Configurações do app > Básico)').Trim()
  if ($segredo) { Set-Variavel 'WHATSAPP_APP_SECRET' $segredo }
  $token = $null; $segredo = $null
  Write-Host ''
  Write-Host 'Chaves gravadas. Elas passam a valer na próxima publicação (não publiquei agora).' -ForegroundColor Green
  $arq = Join-Path $PSScriptRoot 'verify-token.txt'
  if (Test-Path $arq) { Write-Host "Verify token para o webhook da Meta: está no arquivo verify-token.txt." }
  exit
}

if ($Bot) {
  Write-Host ''
  Write-Host '=== Chave do bot do WhatsApp ===' -ForegroundColor Cyan
  $bytes = New-Object byte[] 32
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $chave = 'hbot-' + ([Convert]::ToBase64String($bytes) -replace '[+/=]', '')
  Set-Variavel 'HIBRAW_BOT_TOKEN' $chave
  $arq = Join-Path $PSScriptRoot 'bot-token.txt'
  [IO.File]::WriteAllText($arq, $chave)
  Write-Host "  Chave salva em bot-token.txt. Cole esse mesmo valor na variável HIBRAW_BOT_TOKEN do servidor do bot."
  Write-Host '  Ela passa a valer no Netlify na próxima publicação (não publiquei agora para economizar créditos).' -ForegroundColor Green
  exit
}

if ($Leitura) {
  Write-Host ''
  Write-Host '=== Senha só de leitura ===' -ForegroundColor Cyan
  Write-Host 'Quem entrar com esta senha vê tudo, mas não lança, não edita e não apaga nada.'
  Write-Host 'Use uma senha DIFERENTE da sua (pelo menos 8 caracteres). Ela não aparece enquanto você digita.'
  while ($true) {
    $senha = Read-Secreto 'Senha de leitura'
    if ($senha.Length -lt 8) { Write-Host 'Muito curta, tente de novo.' -ForegroundColor Yellow; continue }
    $conf = Read-Secreto 'Repita a senha de leitura'
    if ($senha -ceq $conf) { break }
    Write-Host 'As senhas não batem, tente de novo.' -ForegroundColor Yellow
  }
  Set-Variavel 'HIBRAW_SENHA_LEITURA' $senha
  $senha = $null; $conf = $null
  Write-Host ''
  Write-Host 'Senha de leitura gravada. Não publiquei de novo para economizar créditos: ela passa a valer na próxima publicação.' -ForegroundColor Green
  exit
}

if (-not $Celular) {
Write-Host ''
Write-Host '=== Login do Hibraw ===' -ForegroundColor Cyan
Write-Host 'Escolha a senha do painel (pelo menos 8 caracteres). Ela não aparece enquanto você digita.'
while ($true) {
  $senha = Read-Secreto 'Senha'
  if ($senha.Length -lt 8) { Write-Host 'Muito curta, tente de novo.' -ForegroundColor Yellow; continue }
  $conf = Read-Secreto 'Repita a senha'
  if ($senha -ceq $conf) { break }
  Write-Host 'As senhas não batem, tente de novo.' -ForegroundColor Yellow
}
Set-Variavel 'HIBRAW_SENHA' $senha
$senha = $null; $conf = $null
}

Write-Host ''
Write-Host '=== WhatsApp (pode pular com Enter) ===' -ForegroundColor Cyan
$numero = (Read-Host 'Seu celular com país e DDD, só números (ex.: 5511999998888)') -replace '\D', ''
if ($numero) {
  Set-Variavel 'WHATSAPP_NUMEROS' $numero
  $bytes = New-Object byte[] 18
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $verify = 'hibraw-' + ([Convert]::ToBase64String($bytes) -replace '[+/=]', '')
  Set-Variavel 'WHATSAPP_VERIFY_TOKEN' $verify
  $arq = Join-Path $PSScriptRoot 'verify-token.txt'
  [IO.File]::WriteAllText($arq, $verify)
  Write-Host "  Verify token salvo em verify-token.txt (você cola na Meta, no passo do webhook)."
} elseif ($Celular) { Write-Host 'Nenhum número digitado, nada mudou.'; exit }

if ($Celular) {
  Write-Host ''
  Write-Host 'Número gravado. Não publiquei de novo para economizar créditos: ele passa a valer na próxima publicação.' -ForegroundColor Green
  exit
}
Write-Host ''
Write-Host '=== Publicando de novo para valer ===' -ForegroundColor Cyan
netlify deploy --prod
if ($LASTEXITCODE -ne 0) { throw 'A publicação falhou. Veja a mensagem acima.' }
Write-Host ''
Write-Host 'Pronto! Abra https://hibraw.netlify.app e entre com a senha.' -ForegroundColor Green
