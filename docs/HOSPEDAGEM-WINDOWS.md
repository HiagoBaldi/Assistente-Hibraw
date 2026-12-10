# Hibraw no seu servidor Windows

Guia para tirar o Hibraw do Netlify e rodar num computador Windows sempre ligado, com:

- o seu domínio da Cloudflare, com HTTPS;
- o WhatsApp no número do Hibraw (o chip que você já tem);
- confirmação do WhatsApp por código para cada pessoa que entrar.

Tempo estimado: 1h30 a 2h na primeira vez.

## Como fica

```
Visitante ──HTTPS──> Cloudflare (seu domínio) ──túnel──> cloudflared ──> Hibraw (127.0.0.1:8080) ──> PostgreSQL
                                                                             │  ▲
                                         código de verificação (127.0.0.1:8081)│  │ mensagens recebidas
                                                                             ▼  │
                                                                 Bot do WhatsApp (número do Hibraw)
```

- O Hibraw e o bot escutam só no próprio computador. Ninguém da internet fala direto com eles.
- O **Cloudflare Tunnel** leva o seu domínio até o Hibraw. Não precisa abrir porta no roteador nem ter IP fixo.
- O **bot** fica conectado ao WhatsApp do número do Hibraw. Ele recebe as mensagens das pessoas e manda os códigos de verificação.

### Como cada pessoa entra

1. Recebe o convite do administrador e cria a senha.
2. Logo depois de entrar, informa o próprio WhatsApp.
3. O número do Hibraw manda um código de 6 números. Ele vale 10 minutos.
4. A pessoa digita o código e só então o painel abre.
5. A partir daí, o que ela mandar para o número do Hibraw cai nas finanças dela.

O código só vale 10 minutos e aceita 5 erros. Dá para pedir no máximo um código por minuto e 5 por hora. Um número confirmado por uma pessoa não pode ser usado por outra.

### Se alguém esquecer a senha

O administrador gera um **link de nova senha** em **Usuários** e manda para a pessoa. Depois de criar a senha nova, a pessoa ainda precisa digitar um código que chega no **WhatsApp que ela já tinha confirmado**. Sem esse código, a conta não abre.

Assim, nem o administrador consegue entrar nas finanças de outra pessoa só trocando a senha dela: ele não tem o celular dela. O administrador também não vê o número de WhatsApp de ninguém.

---

## Antes de segunda (pode fazer de qualquer computador)

1. **Baixe o backup dos seus dados atuais.** Abra o Hibraw que está no ar hoje (`hibraw.netlify.app`), vá em **Ajustes → Backup → Baixar backup** e guarde o arquivo `.json`. É assim que seus dados vão para o servidor novo.
2. **Separe o celular com o chip do Hibraw.** Ele precisa ter o WhatsApp (ou WhatsApp Business) instalado e funcionando nesse número. Na segunda você vai conectar o servidor a ele, como no WhatsApp Web.
3. **Chave da IA (opcional).** Sem ela, o WhatsApp responde só aos atalhos (como "resumo" e "ajuda"). Com ela, entende frases livres ("gastei 42,90 no mercado"). Crie em <https://console.anthropic.com> → **API Keys**. O uso é cobrado na sua conta da Anthropic.
4. **Leve o projeto para o servidor.** Copie a pasta do Hibraw inteira **sem** as pastas `node_modules` e `bot\node_modules`, por pendrive ou nuvem.

---

## No servidor (segunda-feira)

### Atalho: tudo de uma vez

Com o projeto em `C:\Hibraw` e o Node.js instalado, clique com o botão direito em `C:\Hibraw\instalar-servidor.bat` → **Executar como administrador**. Ele faz os passos 2 a 6 abaixo: instala o PostgreSQL (abre o instalador), as dependências, cria o banco e o `.env` com senhas aleatórias, prepara as tabelas e liga o site. Pede só o número do chip do Hibraw e a senha do usuário `postgres`. No fim mostra a senha da instalação: anote. Pode rodar de novo; o que já estiver pronto ele pula. Depois siga do passo 7.

Abra o **PowerShell como Administrador** (botão direito no menu Iniciar → *Terminal (Admin)*).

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

Coloque a pasta em um lugar fixo, por exemplo `C:\Hibraw`. Depois instale as dependências do site e do bot:

```powershell
cd C:\Hibraw
```

```powershell
npm.cmd ci --omit=dev
```

```powershell
cd C:\Hibraw\bot; npm.cmd install --omit=dev; cd C:\Hibraw
```

### 4. Criar o arquivo `.env`

```powershell
Copy-Item .env.example .env
```

```powershell
notepad .env
```

Preencha:

| Campo | O que colocar |
|---|---|
| `NETLIFY_DB_URL` | `postgres://hibraw:SENHA-DO-BANCO@localhost:5432/hibraw` |
| `HIBRAW_SENHA` | uma senha longa inventada agora. É pedida uma única vez, no primeiro acesso. |
| `HIBRAW_BOT_TOKEN` | outra senha longa inventada (o site e o bot usam para se reconhecer) |
| `BOT_NUMERO` | o número do chip do Hibraw, com DDI e DDD, só números (ex.: `5511999998888`) |
| `ANTHROPIC_API_KEY` | a chave da IA, se você criou |
| `GROQ_API_KEY` | chave gratuita da Groq (console.groq.com), para o robô ouvir áudios. Fotos e PDFs não precisam dela. |

Deixe os outros como estão (`BOT_MODO=numero`, `HIBRAW_URL`, `BOT_ENVIO_PORTA`, `HIBRAW_BOT_ENVIO_URL` já vêm certos).

### 5. Preparar o banco

```powershell
npm.cmd run migrar
```

Deve mostrar cinco linhas `Aplicada: ...`. Rodar de novo não faz mal: ele avisa que já está atualizado.

### 6. Ligar o site sozinho com o computador

```powershell
powershell -ExecutionPolicy Bypass -File C:\Hibraw\scripts\windows\instalar-tarefas.ps1
```

Isso cria as tarefas **Hibraw** (o site, que liga junto com o computador e reinicia se parar) e **Hibraw - backup do banco** (todo dia às 3h, em `C:\Hibraw\backups`, guardando 30 dias). Ele avisa que o bot ainda não está configurado: é o próximo passo.

Por segurança, as tarefas rodam com a conta **Serviço Local** do Windows, que quase não tem permissões: se alguém achar uma falha no site, não ganha o controle do computador. O script também deixa o `.env`, os backups e a sessão do WhatsApp legíveis só por administradores e pelo serviço. Por isso, para editar o `.env` depois, use o PowerShell de administrador (`notepad C:\Hibraw\.env`).

Confira abrindo <http://127.0.0.1:8080> no navegador do servidor. Deve aparecer a tela **Primeiro acesso**. **Ainda não preencha.**

Deixe o computador sem suspensão:

```powershell
powercfg /change standby-timeout-ac 0
```

### 7. Conectar o número do Hibraw (bot do WhatsApp)

1. Rode o bot uma vez na mão para gerar o código de pareamento:

   ```powershell
   cd C:\Hibraw\bot; node --env-file=..\.env index.mjs
   ```

2. Aparece `=== CÓDIGO DE PAREAMENTO: XXXX-XXXX ===`.
3. No **celular do chip do Hibraw**, abra o WhatsApp → **Dispositivos conectados** → **Conectar dispositivo** → **Conectar com número de telefone** e digite o código.
4. Espere aparecer `Conectado ao WhatsApp. Atendendo as conversas individuais deste número.`
5. Feche com `Ctrl+C` e rode de novo o instalador de tarefas. Agora ele liga o bot também:

   ```powershell
   cd C:\Hibraw; powershell -ExecutionPolicy Bypass -File C:\Hibraw\scripts\windows\instalar-tarefas.ps1
   ```

   Deve aparecer `Bot do WhatsApp iniciado e configurado para ligar sozinho.`

A sessão do WhatsApp fica salva em `C:\Hibraw\bot\auth`. **Não apague e não compartilhe essa pasta**: quem tiver ela fala como o número do Hibraw.

**Jeito humano (menos risco de banimento).** O bot marca a mensagem como lida, espera um pouco, mostra "digitando..." por um tempo proporcional ao tamanho da resposta, divide respostas grandes em várias mensagens e só aparece online enquanto atende. Ele também manda uma mensagem por vez, com intervalo entre elas, e para de responder a quem manda mensagens demais em pouco tempo. Tudo isso vem ligado e pode ser ajustado no `.env` (variáveis `BOT_HUMANO`, `BOT_ONLINE`, `BOT_PARTE_MAX`, `BOT_LIMITE_*` e outras, explicadas no `.env.example`). Depois de mudar, reinicie a tarefa: `Stop-ScheduledTask -TaskName 'Hibraw - WhatsApp'; Start-ScheduledTask -TaskName 'Hibraw - WhatsApp'`.

### 8. Ligar o domínio (Cloudflare Tunnel)

1. Instale o `cloudflared`:

   ```powershell
   winget install --id Cloudflare.cloudflared
   ```

2. No painel da Cloudflare: **Zero Trust → Networks → Tunnels → Create a tunnel** → **Cloudflared** → nome `hibraw` → **Windows**.
3. A Cloudflare mostra um comando `cloudflared.exe service install <código>`. Rode no PowerShell (Admin). O túnel vira um serviço do Windows e liga sozinho.
4. Na aba **Public hostname**:
   - **Domain**: o seu domínio (ou um subdomínio, como `app`)
   - **Type**: `HTTP`
   - **URL**: `127.0.0.1:8080` (use `127.0.0.1`, **não** `localhost`)
5. Salve. Em poucos segundos o site abre em `https://seu-dominio`.

Se o domínio apontava para o Netlify, a Cloudflare pede para substituir o registro DNS antigo. Pode aceitar.

### 9. Primeiro acesso, seu WhatsApp e seus dados

1. Abra `https://seu-dominio`. Aparece **Primeiro acesso**.
2. Preencha seu nome, seu e-mail, uma senha nova e a `HIBRAW_SENHA` do `.env`. Essa vira a conta de administrador.
3. Aparece **Confirme seu WhatsApp**. Informe o **seu** número pessoal (não o do Hibraw) e digite o código que chegar.
4. Vá em **Ajustes → Backup → Restaurar backup** e escolha o arquivo `.json` baixado antes. Seus dados aparecem na sua conta.
5. Para convidar pessoas: **Usuários → Novo usuário**, copie o link e mande para a pessoa. Cada uma cria a senha, confirma o WhatsApp dela e tem finanças separadas.

---

## Dia a dia

| Quero... | Como |
|---|---|
| Ver se está no ar | Abra `https://seu-dominio` |
| Ver os registros (erros) | `C:\Hibraw\logs` (`hibraw-...` é o site, `whatsapp-...` é o bot) |
| Reiniciar o site | `Stop-ScheduledTask -TaskName Hibraw`, depois `Start-ScheduledTask -TaskName Hibraw` |
| Reiniciar o bot | o mesmo, com `'Hibraw - WhatsApp'` |
| Fazer um backup agora | `powershell -ExecutionPolicy Bypass -File C:\Hibraw\scripts\windows\backup-banco.ps1` |
| Atualizar o Hibraw | É automático: a tarefa "Hibraw - atualizar" confere o GitHub (ramo `feature/multi-user`) a cada 5 minutos e, se houver versão nova, aplica sozinha e religa o site e o bot. O que ela fez fica em `C:\Hibraw\logs\atualizar-AAAA-MM.log`. Para atualizar na hora: botão direito em `C:\Hibraw\atualizar-servidor.bat` → **Executar como administrador**. Ele baixa a versão nova do GitHub com o git, para o site e o bot, atualiza dependências e banco e liga tudo de novo. Precisa do git instalado (`winget install --id Git.Git -e`). Não edite arquivos do Hibraw à mão no servidor: o atualizador para se encontrar mudanças. |

### Restaurar um backup do banco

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

- **O bot usa uma conexão não oficial (Baileys).** O WhatsApp pode banir números que parecem robôs ou spam. Use um chip só para o Hibraw e não mande mensagens em massa. O Hibraw só manda códigos para quem pediu e responde a quem escreveu.
- **Backup fora da máquina.** Copie `C:\Hibraw\backups` para outro lugar (OneDrive, HD externo). Se o disco morrer, o backup morre junto.
- **Luz e internet.** Se caírem, o site e o WhatsApp ficam fora até voltarem. Um nobreak ajuda.
- **Atualizações do Windows.** Deixe ativas. Depois de reiniciar, o site, o bot e o túnel voltam sozinhos.
- **Arquivos secretos.** O `.env` e a pasta `bot\auth` não vão para ninguém e não vão para o git.

## Se algo der errado

| Sintoma | O que fazer |
|---|---|
| `npm.cmd run migrar` diz que não conecta | Confira a senha e o nome do banco em `NETLIFY_DB_URL`, e se o serviço `postgresql` está rodando (`Get-Service postgresql*`). |
| O site abre, mas o login não funciona | Abra pelo domínio com `https://`. Por `http://` com IP o navegador recusa o cookie de sessão. |
| "A senha da instalação não confere" | É a `HIBRAW_SENHA` do `.env`. Depois de mudar o `.env`, reinicie a tarefa Hibraw. |
| Erro 502 da Cloudflare | O site está parado, ou o túnel usa `localhost` em vez de `127.0.0.1`. Veja o log em `C:\Hibraw\logs`. |
| "O WhatsApp do Hibraw está fora do ar" ao pedir o código | O bot está parado ou desconectado. Veja o log `whatsapp-...` e reinicie a tarefa `Hibraw - WhatsApp`. |
| O log do bot diz "A sessão foi desconectada no celular" | Alguém desconectou o servidor no celular. Apague `C:\Hibraw\bot\auth` e refaça o passo 7. |
| **Emergência:** o bot caiu e alguém precisa entrar já | Quem já confirmou o WhatsApp entra normalmente. Para liberar quem ainda não confirmou, apague a linha `HIBRAW_BOT_ENVIO_URL` do `.env` e reinicie a tarefa Hibraw. Isso só tira a exigência para entrar no site: o WhatsApp de quem não confirmou continua sem funcionar (ninguém consegue pegar o número de outra pessoa). Volte a linha depois. |
| Alguém perdeu o celular e o número | Para proteger a conta, ninguém consegue destravar sem o WhatsApp antigo. A pessoa recupera o mesmo número na operadora (segunda via do chip) e instala o WhatsApp de novo. Se o número for perdido de vez, a conta fica travada: crie uma conta nova para ela. |
| "Acesso negado" ao salvar o `.env` | Abra o Bloco de Notas como administrador: o `.env` fica protegido de propósito. |
| O WhatsApp responde "Não consegui registrar" | Falta ou está errada a `ANTHROPIC_API_KEY` no `.env` (para frases livres). Os atalhos funcionam sem ela. |
| O robô diz que "ainda não consegue ouvir áudio" | Falta a `GROQ_API_KEY` (ou `OPENAI_API_KEY`) no `.env`. Coloque e reinicie a tarefa Hibraw. |
