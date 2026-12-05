# Hibraw no seu servidor Windows

Guia para tirar o Hibraw do Netlify e rodar num computador Windows sempre ligado, no seu domínio da Cloudflare, com HTTPS.

Tempo estimado: 1 a 2 horas na primeira vez.

## Como fica

```
Visitante ──HTTPS──> Cloudflare (seu domínio) ──túnel──> cloudflared (no servidor) ──> Hibraw (localhost:8080) ──> PostgreSQL (localhost:5432)
```

- O Hibraw escuta só no próprio computador. Ninguém da internet fala direto com ele.
- O **Cloudflare Tunnel** leva o seu domínio até o Hibraw. Não precisa abrir porta no roteador nem ter IP fixo.
- O HTTPS é da Cloudflare. Ele é obrigatório: o login não funciona sem cadeado no navegador.

---

## Antes de segunda (pode fazer de qualquer computador)

1. **Baixe o backup dos seus dados atuais.** Abra o Hibraw que está no ar hoje (`hibraw.netlify.app`), vá em **Ajustes → Backup → Baixar backup** e guarde o arquivo `.json` num pendrive ou na nuvem. É assim que seus dados vão para o servidor novo.
2. **Separe as variáveis do Netlify.** No painel do Netlify, abra **Project configuration → Environment variables** e anote os valores de `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_API_VERSAO` e `WHATSAPP_NUMEROS`. Só precisa disso se for usar o WhatsApp.
3. **Chave da IA (opcional, para o assistente do WhatsApp).** Crie uma em <https://console.anthropic.com> → **API Keys**. O uso é cobrado na sua conta da Anthropic. Sem ela, o site funciona normalmente; só o assistente do WhatsApp fica desligado.
4. **Leve o projeto para o servidor.** Copie a pasta do Hibraw inteira **sem** a pasta `node_modules` (pendrive, OneDrive, ou pelo GitHub). O arquivo `.env` não existe ainda: ele é criado no servidor.

---

## No servidor (segunda-feira)

Abra o **PowerShell como Administrador** (botão direito no menu Iniciar → *Terminal (Admin)*) para os passos abaixo.

### 1. Instalar o Node.js

Baixe a versão **LTS** em <https://nodejs.org> e instale com as opções padrão. Confira:

```powershell
node --version
```

Precisa ser 22 ou mais novo.

### 2. Instalar o PostgreSQL

1. Baixe o instalador para Windows em <https://www.postgresql.org/download/windows/> (versão 16 ou 17).
2. Instale com as opções padrão. Ele pede uma senha para o usuário `postgres`: **anote**.
3. O PostgreSQL já fica como serviço do Windows e liga sozinho com o computador.

Crie o banco e o usuário do Hibraw. Troque `SENHA-DO-BANCO` por uma senha só com letras, números, `-` e `_`:

```powershell
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -c "CREATE USER hibraw WITH PASSWORD 'SENHA-DO-BANCO';" -c "CREATE DATABASE hibraw OWNER hibraw;"
```

(Se instalou a versão 16, troque `17` por `16` no caminho.)

### 3. Colocar o projeto no lugar

Coloque a pasta em um lugar fixo, por exemplo `C:\Hibraw`. Depois:

```powershell
cd C:\Hibraw
```

```powershell
npm ci --omit=dev
```

### 4. Criar o arquivo `.env`

```powershell
Copy-Item .env.example .env
```

```powershell
notepad .env
```

Preencha pelo menos:

- `NETLIFY_DB_URL=postgres://hibraw:SENHA-DO-BANCO@localhost:5432/hibraw`
- `HIBRAW_SENHA=` uma senha longa inventada agora. Ela é pedida uma única vez, no primeiro acesso.

Os outros campos são opcionais (veja os comentários dentro do arquivo).

### 5. Preparar o banco

```powershell
npm run migrar
```

Deve mostrar três linhas `Aplicada: ...`. Rodar de novo não faz mal: ele avisa que já está atualizado.

### 6. Testar

```powershell
npm start
```

Abra <http://localhost:8080> no navegador do servidor. Deve aparecer a tela **Primeiro acesso**. **Ainda não preencha**: faça isso pelo domínio, no passo 9. Feche com `Ctrl+C`.

### 7. Ligar sozinho com o computador

```powershell
powershell -ExecutionPolicy Bypass -File C:\Hibraw\scripts\windows\instalar-tarefas.ps1
```

Isso cria duas tarefas agendadas:

- **Hibraw**: liga o site quando o computador inicia (mesmo sem ninguém logado) e reinicia sozinho se ele parar.
- **Hibraw - backup do banco**: backup diário às 3h em `C:\Hibraw\backups` (guarda 30 dias).

O registro do site fica em `C:\Hibraw\logs`.

Deixe também o computador sem suspensão:

```powershell
powercfg /change standby-timeout-ac 0
```

### 8. Ligar o domínio (Cloudflare Tunnel)

1. Instale o `cloudflared`:

   ```powershell
   winget install --id Cloudflare.cloudflared
   ```

2. No painel da Cloudflare, abra **Zero Trust → Networks → Tunnels → Create a tunnel**, escolha **Cloudflared**, dê o nome `hibraw` e escolha **Windows**.
3. A Cloudflare mostra um comando `cloudflared.exe service install <código>`. Rode esse comando no PowerShell (Admin). O túnel vira um serviço do Windows e liga sozinho.
4. Na aba **Public hostname** do túnel, adicione:
   - **Domain**: o seu domínio (e, se quiser, um subdomínio como `app`)
   - **Type**: `HTTP`
   - **URL**: `localhost:8080`
5. Salve. Em poucos segundos o site abre em `https://seu-dominio`.

Se o domínio estava apontando para o Netlify, a Cloudflare pede para substituir o registro DNS antigo. Pode aceitar.

### 9. Primeiro acesso e seus dados

1. Abra `https://seu-dominio`. Aparece **Primeiro acesso**.
2. Preencha seu nome, seu e-mail, uma senha nova e a `HIBRAW_SENHA` do `.env`. Essa vira a conta de administrador.
3. Vá em **Ajustes → Backup → Restaurar backup** e escolha o arquivo `.json` baixado antes. Seus dados aparecem na sua conta.
4. Para convidar pessoas: **Usuários → Novo usuário**, copie o link e mande para a pessoa. Cada uma cria a própria senha e tem finanças separadas.

### 10. WhatsApp (se usar)

No painel da Meta (WhatsApp → Configuration → Webhook), troque a URL de retorno para:

```
https://seu-dominio/whatsapp
```

O token de verificação é o mesmo `WHATSAPP_VERIFY_TOKEN` do `.env`. Cada pessoa cadastra o próprio número em **Minha conta**.

---

## Dia a dia

| Quero... | Como |
|---|---|
| Ver se está no ar | Abra `https://seu-dominio` |
| Ver o registro (erros) | Abra o arquivo do mês em `C:\Hibraw\logs` |
| Reiniciar o Hibraw | `Stop-ScheduledTask -TaskName Hibraw`, depois `Start-ScheduledTask -TaskName Hibraw` |
| Fazer um backup agora | `powershell -ExecutionPolicy Bypass -File C:\Hibraw\scripts\windows\backup-banco.ps1` |
| Atualizar o Hibraw | Substitua os arquivos (mantendo `.env`, `backups` e `logs`), rode `npm ci --omit=dev` e `npm run migrar`, depois reinicie |

### Restaurar um backup

Isso **apaga** o que está no banco e põe o backup no lugar. Pare o site antes:

```powershell
Stop-ScheduledTask -TaskName Hibraw
```

```powershell
& "C:\Program Files\PostgreSQL\17\bin\pg_restore.exe" --clean --if-exists --no-owner -U hibraw -d hibraw "C:\Hibraw\backups\hibraw-AAAA-MM-DD.dump"
```

```powershell
Start-ScheduledTask -TaskName Hibraw
```

## Cuidados

- **Backup fora da máquina.** Copie a pasta `C:\Hibraw\backups` para outro lugar (OneDrive, HD externo). Se o disco morrer, o backup morre junto.
- **Luz e internet.** Se caírem, o site fica fora do ar até voltarem. Um nobreak ajuda.
- **Atualizações do Windows.** Deixe ativas. Depois de reiniciar, o Hibraw e o túnel voltam sozinhos.
- **O `.env` tem senhas.** Não mande esse arquivo para ninguém e não coloque no git.

## Se algo der errado

| Sintoma | O que fazer |
|---|---|
| `npm run migrar` diz que não conecta | Confira a senha e o nome do banco em `NETLIFY_DB_URL`, e se o serviço `postgresql` está rodando (`Get-Service postgresql*`). |
| O site abre, mas o login não funciona | Abra pelo domínio com `https://`. Por `http://` com IP o navegador recusa o cookie de sessão. |
| "A senha da instalação não confere" | É a `HIBRAW_SENHA` do `.env`. Depois de mudar o `.env`, reinicie a tarefa Hibraw. |
| Erro 502 da Cloudflare | O Hibraw está parado. Veja o arquivo em `C:\Hibraw\logs` e reinicie a tarefa. |
| O assistente do WhatsApp responde "Não consegui registrar" | Falta ou está errada a `ANTHROPIC_API_KEY` no `.env`. |
