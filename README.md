# Hibraw

Painel pessoal de finanças, agenda e tarefas, com lançamentos pelo WhatsApp.

- **Painel:** `public/index.html`, protegido por senha.
- **Banco de dados:** Netlify Database (Postgres), em `netlify/database/migrations`.
- **API do painel:** `netlify/functions/api.mjs` (`/api/dados`, `/api/fatias/:id`).
- **WhatsApp:** `netlify/functions/whatsapp.mjs` (`/whatsapp`), usando a API oficial da Meta. A mensagem é interpretada pelo Claude através do AI Gateway do Netlify (`netlify/lib/assistente.mjs`).

## O que dá para mandar no WhatsApp

| Mensagem | O que acontece |
|---|---|
| `gastei 50 no mercado` | Gasto pago hoje, categoria Alimentação |
| `comprei uma TV de 3000 em 10x no cartão Nubank` | 10 parcelas de R$ 300 no cartão |
| `conta de luz de 230 vence dia 10` | Conta a pagar, pendente |
| `recebi 3500 de salário` | Receita recebida |
| `tarefa: mandar documentos ao contador até sexta, urgente` | Tarefa com prazo e prioridade |
| `reunião com João amanhã às 15h` | Compromisso na agenda |
| `novo cartão Nubank, fecha dia 28, vence dia 5, limite 5000` | Cartão de crédito cadastrado com fechamento e limite |
| `gastei 80 no Nubank` | Compra no cartão: fica na fatura e só conta como paga quando a fatura for paga no painel |
| `quanto gastei este mês?` | Resumo do mês |
| `ajuda` | Lista de exemplos |
| Áudio falando o gasto | Vira texto e é lançado como se fosse escrito (precisa da `GROQ_API_KEY` ou `OPENAI_API_KEY`) |
| Foto de comprovante Pix, nota, recibo ou boleto | Um lançamento com o valor, a data e quem recebeu |
| PDF ou foto de extrato ou fatura do cartão | Até 3 lançamentos entram direto. Com mais, o robô mostra um resumo e espera um "sim". O que já estava no Hibraw (mesmo valor, tipo e dia) fica de fora |

O Hibraw responde no WhatsApp confirmando o que registrou. O painel aberto mostra a novidade em até 15 segundos.

## Configuração (uma vez)

### 1. Senha do painel

No Netlify: **Project configuration → Environment variables → Add a variable**

| Variável | Valor |
|---|---|
| `HIBRAW_SENHA` | Uma senha forte só sua, de preferência com 12 caracteres ou mais (marque como *secret*). Dá acesso total |
| `HIBRAW_SENHA_LEITURA` | Opcional. Outra senha, para quem só vai olhar (ex.: seu chefe). Com ela não dá para lançar, editar nem apagar |

O navegador nunca guarda a senha: ao entrar, recebe um acesso que vale 30 dias (ou até clicar em **Sair**). Depois de 10 senhas erradas em 15 minutos, novas tentativas daquele endereço ficam bloqueadas por 15 minutos; quem já estava conectado continua usando normalmente.

### 2. App do WhatsApp na Meta

1. Entre em https://developers.facebook.com com sua conta do Facebook e crie uma conta de desenvolvedor.
2. **Create app** → tipo **Business** (ou o caso de uso "Connect with customers through WhatsApp").
3. No app, adicione o produto **WhatsApp** e abra **API Setup**. A Meta já dá um número de teste.
4. Em **To**, cadastre o seu número de celular e confirme com o código que chegar no WhatsApp.
5. Anote:
   - **Phone number ID**
   - **Access token**. O token temporário dura 24 h. Para um permanente: **Business Settings → Users → System users**, crie um usuário de sistema, dê acesso ao app e gere um token com as permissões `whatsapp_business_messaging` e `whatsapp_business_management`.
6. Em **App settings → Basic**, anote o **App secret**.

### 3. Chaves do WhatsApp no Netlify

Mesma tela do passo 1. Marque todas como *secret*:

| Variável | Valor |
|---|---|
| `WHATSAPP_TOKEN` | Access token da Meta |
| `WHATSAPP_PHONE_ID` | Phone number ID |
| `WHATSAPP_APP_SECRET` | App secret |
| `WHATSAPP_VERIFY_TOKEN` | Uma palavra secreta qualquer, inventada por você (usada no passo 5) |
| `WHATSAPP_NUMEROS` | Seu celular com país e DDD, só números: `5511999998888`. Vários números: separe com vírgula |

Depois de salvar, publique de novo (**Deploys → Trigger deploy → Deploy project**) para as funções lerem as variáveis.

### 4. Deixar o site público

O WhatsApp não consegue chamar um site privado. No Netlify: **Project configuration → General → Visitor access → Project visibility → Public**. O painel continua protegido pela `HIBRAW_SENHA`, e o webhook só aceita mensagens assinadas pela Meta e vindas dos números em `WHATSAPP_NUMEROS`.

### 5. Ligar o webhook na Meta

No app da Meta: **WhatsApp → Configuration → Webhook → Edit**

- **Callback URL:** `https://hibraw.netlify.app/whatsapp`
- **Verify token:** o mesmo valor de `WHATSAPP_VERIFY_TOKEN`

Clique em **Verify and save**. Depois, em **Webhook fields**, assine o campo **messages**.

### 6. Testar

Mande `ajuda` para o número de teste da Meta. Se não vier resposta, veja os logs em **Netlify → Logs → Functions → whatsapp**.

## WhatsApp sem a Meta (bot com Baileys)

Alternativa à API oficial: um bot conectado ao **seu próprio WhatsApp**, como o WhatsApp Web. Você manda as mensagens na conversa **"Você"** (mensagens para você mesmo) e o bot responde ali mesmo, com as respostas começando por 🤖. Ele **ignora todas as outras conversas**: nada delas sai do servidor.

> ⚠️ Conexão não oficial. O WhatsApp pode banir o número. Use por sua conta e risco.

- Código do bot: pasta `bot/` (roda num servidor sempre ligado, fora do Netlify).
- Ponte no Hibraw: `netlify/functions/bot.mjs` (`POST /api/bot`), protegida por `HIBRAW_BOT_TOKEN` e aceitando só os números de `WHATSAPP_NUMEROS`.

### 1. Chave do bot no Netlify

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\configurar.ps1 -Bot
```

Cria `HIBRAW_BOT_TOKEN` no Netlify e salva o mesmo valor em `bot-token.txt` (fora do GitHub). Publique o site depois, para a ponte passar a valer.

### 2. Servidor (Railway)

1. Crie uma conta em https://railway.com e um projeto **Deploy from GitHub repo**, escolhendo `HiagoBaldi/Assistente-Hibraw`.
2. No serviço: **Settings → Root Directory** = `bot`. Start command: `npm start`.
3. **Volumes → Add volume**, montado em `/data` (guarda a sessão do WhatsApp; sem ele, precisa parear de novo a cada reinício).
4. **Variables**:

| Variável | Valor |
|---|---|
| `HIBRAW_URL` | `https://hibraw.netlify.app` |
| `HIBRAW_BOT_TOKEN` | o conteúdo de `bot-token.txt` |
| `BOT_NUMERO` | seu celular com país e DDD, só números (ex.: `5511999998888`) |
| `AUTH_DIR` | `/data/auth` |

### 3. Conectar o WhatsApp

1. Abra **Deployments → View logs**. Vai aparecer `CÓDIGO DE PAREAMENTO: XXXX-XXXX`.
2. No celular: **WhatsApp → Dispositivos conectados → Conectar dispositivo → Conectar com número de telefone**, e digite o código.
3. O log mostra `Conectado ao WhatsApp`. Mande `ajuda` na conversa "Você".

Para desconectar o bot: **Dispositivos conectados** no celular → toque no aparelho do bot → **Desconectar**.

## Desenvolvimento local

```bash
npm install
netlify link
netlify dev                          # painel em http://localhost:8888
netlify database migrations apply    # cria as tabelas no banco local
```

Crie um `.env` com valores de teste (`HIBRAW_SENHA`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_NUMEROS`). Sem `WHATSAPP_TOKEN`, o webhook não envia mensagens e devolve as respostas no corpo da requisição, para conferência.

## Servidor próprio (Windows)

O guia completo está em [docs/HOSPEDAGEM-WINDOWS.md](docs/HOSPEDAGEM-WINDOWS.md). No servidor, o Hibraw se atualiza sozinho: a cada 5 minutos a tarefa "Hibraw - atualizar" confere o ramo `feature/multi-user` no GitHub e, se houver versão nova, aplica e religa o site e o bot. Ou seja, o que entrar nesse ramo vai para o ar em poucos minutos.
