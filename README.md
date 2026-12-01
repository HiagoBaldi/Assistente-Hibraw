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
| `novo cartão Nubank, vence dia 5` | Cartão de crédito cadastrado |
| `quanto gastei este mês?` | Resumo do mês |
| `ajuda` | Lista de exemplos |

O Hibraw responde no WhatsApp confirmando o que registrou. O painel aberto mostra a novidade em até 15 segundos.

## Configuração (uma vez)

### 1. Senha do painel

No Netlify: **Project configuration → Environment variables → Add a variable**

| Variável | Valor |
|---|---|
| `HIBRAW_SENHA` | Uma senha forte só sua (marque como *secret*) |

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

## Desenvolvimento local

```bash
npm install
netlify link
netlify dev                          # painel em http://localhost:8888
netlify database migrations apply    # cria as tabelas no banco local
```

Crie um `.env` com valores de teste (`HIBRAW_SENHA`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_NUMEROS`). Sem `WHATSAPP_TOKEN`, o webhook não envia mensagens e devolve as respostas no corpo da requisição, para conferência.
