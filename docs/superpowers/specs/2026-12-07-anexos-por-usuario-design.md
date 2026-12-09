# Anexos por usuário — desenho

Data: 2026-12-07 · Projeto: Hibraw (branch `feature/multi-user`)

## Intenção e porquê

Cada pessoa que usa o Hibraw quer guardar os documentos das próprias finanças **junto do item a que se referem**: a foto da nota de um gasto, o comprovante de um pagamento, o contrato de um investimento. Hoje não há onde guardar arquivos: os investimentos aceitam só *links* para fora (Google Drive etc.), e os lançamentos não aceitam nada.

O Hibraw vai rodar num servidor Windows próprio, ligado 24 horas por dia, 7 dias por semana (ver `docs/HOSPEDAGEM-WINDOWS.md`). Os arquivos ficam no disco desse servidor, **numa pasta só de cada pessoa**, com todos os arquivos dela. Ninguém além do dono abre os arquivos pelo site: nem outro usuário, nem o administrador.

## Decidido com o usuário

- Abordagem **B, anexo em cada item**, escolhida em vez de "A, só uma tela Meus arquivos". Os arquivos aparecem dentro do item.
- **Uma pasta por pessoa com todos os arquivos dela** no disco do servidor.

## Objetivos

1. Anexar um ou mais arquivos a um **lançamento** (receita, despesa, compra no cartão e pagamento: todos são itens de `S.tx`) e a um **investimento**.
2. Ver os anexos dentro do item. Fotos aparecem em miniatura; PDFs aparecem com ícone e nome. Clicar abre o arquivo.
3. Tela **Meus arquivos**: a "pasta" da pessoa, com todos os arquivos dela, o item de cada um (com link para ele), o espaço usado e as ações abrir, baixar, renomear e apagar.
4. No celular, poder **tirar a foto na hora** (câmera) ou escolher da galeria.
5. Os arquivos entram no **backup diário** do servidor.

## Fora do escopo (não fazer agora)

- Anexos em contas, cartões (o cartão em si), metas, tarefas e recorrências. A estrutura deve permitir acrescentar depois só com um novo `item_tipo`.
- Enviar anexo **pelo WhatsApp** (mandar a foto para o bot).
- Leitura automática da nota (OCR ou IA).
- Incluir os arquivos no **"Baixar backup" (.json)** de Ajustes. O .json continua só com os dados; diga isso na tela.
- Compartilhar um arquivo com outra pessoa.
- Anexos no Netlify. Lá não há disco permanente, então o recurso fica **desligado**.

## Antiobjetivos (seria um fracasso mesmo funcionando)

- Um usuário conseguir abrir, listar, apagar ou descobrir a existência do arquivo de outro, por qualquer caminho: id adivinhado, `../` no nome, troca de cookie, cache.
- Um arquivo enviado conseguir rodar código no site (HTML ou SVG disfarçado de imagem, PDF com script abrindo na origem do Hibraw).
- Um usuário conseguir lotar o disco do servidor.
- Perder um comprovante em silêncio, por exemplo porque o lançamento foi apagado.
- Deixar o site mais lento para quem não usa anexos (a carga inicial em `GET /api/dados` não pode crescer muito).

## Restrições do projeto

- JS puro no cliente (`public/app.js` e `public/index.html`) e funções no estilo Netlify (`netlify/functions/api.mjs`), servidas pelo `servidor.mjs` próprio no Windows. Banco PostgreSQL, com migrações em `netlify/database/migrations/` e reversão em `netlify/database/reversao/`.
- O `servidor.mjs` limita o corpo a 3 MB (`MAX_CORPO`) e transforma o pedido em `Request` com o corpo inteiro na memória.
- Autenticação: cookie `__Host-hibraw` com HttpOnly, Secure e SameSite=Strict; CSRF derivado da sessão, enviado em cabeçalho pelo `api()` do cliente; `sessaoDe` devolve o usuário. As travas de WhatsApp (`reconfirmarWhatsapp`, `exigeWhatsapp`) valem para estas rotas como para `fatias`.
- As tarefas do Windows rodam como **LOCAL SERVICE**, com ACLs aplicadas por `scripts/windows/instalar-tarefas.ps1`. O backup roda por `scripts/windows/backup-banco.ps1`.
- Os lançamentos são apagados em **muitos lugares** de `app.js` (linhas de exclusão de transferência, meta, recorrência, investimento, `excluirTx` e outras) e o bot também cria lançamentos. Por isso o vínculo fica **do lado do arquivo**, não dentro do lançamento.
- Tudo o que o usuário vê fica em pt-BR.

## Abordagens consideradas

| | Como | Prós | Contras |
|---|---|---|---|
| **A. Tela "Meus arquivos" só** | Uma pasta por pessoa, sem ligar o arquivo a itens | Mais rápido, simples | O comprovante não fica junto do gasto |
| **B. Anexo em cada item** (escolhida) | Botão anexar no lançamento e no investimento, e a tela Meus arquivos lista tudo | O documento fica onde é útil; a pasta continua existindo | Mais telas e mais casos (apagar o item, recorrências) |
| B': arquivos dentro do banco (bytea) | Igual a B, mas os bytes no PostgreSQL | Backup único (`pg_dump`) | Banco e backups incham, dump lento; contraria o pedido de "uma pasta por pessoa" |

**Escolhida: B, com arquivos em disco.** B' foi descartada porque o usuário pediu explicitamente uma pasta por pessoa e porque fotos de nota fariam o dump diário crescer rápido.

## Desenho

### Onde ficam os arquivos

- Raiz: `HIBRAW_ARQUIVOS_DIR`. O padrão é `<pasta do projeto>\arquivos`, ou seja, `C:\Hibraw\arquivos`.
- Pasta da pessoa: `arquivos\<usuario_id>\`. O nome é o id interno (`u-admin`, `u-…`), **não** o nome nem o e-mail: eles mudam, podem ter caracteres inválidos no Windows e revelariam de quem é a pasta.
- Arquivo: `arquivos\<usuario_id>\<id do arquivo>` (**chamada do construtor:** com ou sem extensão). O id é aleatório (≥128 bits, `randomUUID` ou equivalente). O nome original fica **só no banco**. O caminho é sempre montado no servidor a partir de ids validados por regex, nunca a partir de algo enviado pelo cliente.
- **Recurso ligado ou desligado:** ligado quando o processo roda pelo `servidor.mjs` (que define, por exemplo, `HIBRAW_ARQUIVOS=1` e a pasta). Nas funções do Netlify fica desligado. `GET /api/sessao` (ou `/api/dados`) informa `arquivos: { ligado, limiteArquivo, limiteTotal, usado }`, e o cliente esconde todos os botões quando estiver desligado.
- **Demonstração** (`scripts/demo.mjs`): usa uma pasta temporária que é apagada ao fechar.

### Banco (migração nova + reversão)

Tabela `arquivos`:

| coluna | tipo | nota |
|---|---|---|
| `id` | text PK | aleatório |
| `usuario_id` | text NOT NULL → `usuarios(id)` ON DELETE RESTRICT | dono |
| `nome` | text NOT NULL | nome original, limpo (sem caracteres de controle, sem `/` ou `\`, até 200 caracteres) |
| `tipo` | text NOT NULL CHECK in (`application/pdf`, `image/jpeg`, `image/png`, `image/webp`) | definido pelo servidor a partir dos bytes |
| `tamanho` | integer NOT NULL | bytes |
| `item_tipo` | text NULL CHECK in (`tx`, `par`, `grupo`, `inv`) | NULL = solto na pasta; ver "A que o anexo se liga" |
| `item_id` | text NULL | id do lançamento ou investimento |
| `criado` | timestamptz NOT NULL DEFAULT now() | |

Índices: `(usuario_id, criado DESC)` e `(usuario_id, item_tipo, item_id)`.

### API (em `api.mjs`; todas exigem sessão e passam pelas travas de WhatsApp; as que alteram exigem CSRF)

- `GET /api/arquivos`: lista os arquivos **do usuário da sessão** (metadados, sem bytes) e o espaço usado. O cliente carrega a lista uma vez e a guarda na memória para montar os anexos de cada item, sem mudar `GET /api/dados`.
- `POST /api/arquivos`: envia um arquivo. O corpo são os **bytes crus**; o nome vai num cabeçalho codificado em URL, e `item_tipo` e `item_id` vão em cabeçalho ou query. O servidor:
  1. confere o tamanho (≤ limite por arquivo);
  2. descobre o tipo pelos **primeiros bytes** (assinaturas de PDF, JPEG, PNG e WEBP) e recusa qualquer outro, mesmo com extensão "certa" (SVG, HTML e GIF ficam de fora);
  3. reserva a cota de forma **atômica** no banco (o INSERT só acontece se o total do usuário mais o novo arquivo couber no limite; não pode haver corrida entre dois envios simultâneos);
  4. grava num arquivo temporário na pasta da pessoa e renomeia ao terminar; se algo falhar, apaga o temporário e a linha.
- `GET /api/arquivos/:id`: devolve os bytes **só se a linha for do usuário da sessão**. Se não for, responde 404, igual a um id inexistente. Cabeçalhos:
  - `Content-Type` = o tipo gravado no banco;
  - `X-Content-Type-Options: nosniff`;
  - `Content-Security-Policy` própria e restritiva, com `sandbox` (a de `SEGURANCA` não basta);
  - `Content-Disposition: inline` para ver e `attachment` com `?baixar=1`, com `filename*` em UTF-8;
  - `Cache-Control: private, no-store`.
- `PATCH /api/arquivos/:id`: renomeia e/ou muda o vínculo (ligar a outro item ou soltar).
- `DELETE /api/arquivos/:id`: apaga a linha e o arquivo do disco.
- **Validar o vínculo:** ao ligar a `tx` ou `inv`, o servidor confere se o `item_id` existe nas fatias **do próprio usuário**. **Chamada do construtor:** fazer essa conferência ou só validar o formato do id; o requisito é que ninguém consiga ligar um arquivo a um item que não é seu de forma que isso apareça para outra pessoa, e isso já é garantido porque as listas sempre filtram por `usuario_id`.
- **Limite de corpo:** `servidor.mjs` aceita até o limite por arquivo (+ folga) **só** em `POST /api/arquivos`; as outras rotas continuam com 3 MB. Considerar a escrita em fluxo em vez de juntar tudo na memória (**chamada do construtor**, desde que 10 MB por envio não seja problema).
- **Excesso de pedidos:** limitar envios por usuário, por exemplo 30 por 10 minutos, no mesmo estilo dos limites já existentes.

### A que o anexo se liga (chave do item) — decidido depois da revisão

Alguns lançamentos andam em grupo, e editar o grupo recria os itens com ids novos (por exemplo, `formTransf` apaga o par e cria dois `uid()` novos). Se o anexo apontasse para o `id` do lançamento, uma edição comum o deixaria como "Item apagado". Por isso o anexo aponta para uma **chave estável do item**, calculada igual no cliente e no servidor:

| Lançamento | Chave (`item_tipo` / `item_id`) | Por quê |
|---|---|---|
| Transferência, pagamento de fatura, depósito ou retirada de meta (pares com `transf`) | `par` / valor de `transf` | `transf` se mantém na edição (`id=t?t.transf:uid()`) |
| Compra parcelada **nova** | `grupo` / novo campo `grupo` gravado em todas as parcelas ao criar (no `formTx` e no bot) | O comprovante é da compra: aparece em todas as parcelas e conta **uma vez** na cota |
| Parcelas antigas (sem `grupo`) e qualquer outro lançamento | `tx` / `id` | — |
| Parcela de investimento (`inv-<id>-<n>`) | `tx` / `id` | O id é fixo; se a parcela for refeita, é a mesma parcela lógica, então o anexo voltar a ela é correto |
| Investimento | `inv` / id do investimento | — |

- A seção Anexos aparece em **todos** os formulários de lançamento: `formTx`, `formTxInv`, `formTransf`, `formPagamentoFatura` e `formGuardar`, e na tela do investimento.
- O CHECK de `item_tipo` passa a ser (`tx`, `par`, `grupo`, `inv`). O campo `grupo` precisa passar pela validação das fatias no servidor (`validar*.mjs`), se ela recusar campos desconhecidos.
- **Chamada do construtor:** editar uma compra parcelada mantém o mesmo `grupo`. Conferir se a edição de parcelas recria os itens e, se recriar, carregar o `grupo` para os novos.

### PDFs — decidido depois da revisão

O Chromium (e às vezes o Firefox) não mostra um PDF cuja resposta traga `Content-Security-Policy: sandbox`. Decisão:
- **Imagens:** CSP `sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'`.
- **PDFs:** CSP rígida **sem** `sandbox` (`default-src 'none'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`), com `nosniff`, abrindo em **aba nova**. O visualizador de PDF do navegador roda isolado da página, então um script dentro do PDF não alcança o Hibraw. A defesa principal continua sendo aceitar só arquivos que realmente começam com `%PDF-`.
- Se o navegador do celular preferir baixar o PDF em vez de abrir, tudo bem.
- **O construtor deve conferir num Chrome de verdade** que o PDF abre com esses cabeçalhos. O painel de navegador usado no desenvolvimento baixa PDFs em vez de mostrá-los, então não serve para isso. Se não abrir, usar `attachment` para PDFs.
- pdf.js (mostrar o PDF dentro da página) fica fora do escopo.

### Limites (meus números, fáceis de mudar por `.env`)

- Por arquivo: **10 MB**.
- Por pessoa: **500 MB**.
- Tipos: PDF, JPEG, PNG e WEBP.

### Cliente (`app.js` e `index.html`)

- **Em todos os formulários de lançamento** (ver "A que o anexo se liga") e **na tela do investimento**: seção "Anexos" com a lista dos arquivos do item (miniatura ou ícone, nome, tamanho, abrir e remover) e um botão **Anexar arquivo**, com `<input type="file" accept="application/pdf,image/*" multiple>`. No celular o próprio seletor oferece Câmera ou Galeria.
  - **Lançamento novo, ainda não salvo:** os arquivos escolhidos ficam na fila e são enviados logo depois de salvar, quando o `id` já existe. **Chamada do construtor:** enviar antes como "solto" e ligar ao salvar também é aceitável.
- **Fotos:** antes de enviar, o cliente **reduz** imagens grandes (lado maior até cerca de 2400 px, JPEG de qualidade ~0,85) usando canvas. Isso economiza espaço e **remove os metadados**, inclusive a localização GPS da foto. PDFs vão como estão. Se a redução falhar, envia o original.
- **Miniaturas:** `<img src="/api/arquivos/:id">` funciona com a CSP atual (`img-src 'self'`) e o cookie Strict. Não gerar miniaturas no servidor.
- **Indicador na lista:** lançamentos com anexo mostram um pequeno clipe na lista de transações e pagamentos.
- **Tela "Meus arquivos"** no menu, no grupo *Organizar*:
  - lista com miniatura, nome, tamanho, data e item ("Supermercado · 09/12/2026" com link, ou "Solto" ou "Item apagado");
  - barra de espaço usado ("120 MB de 500 MB");
  - busca por nome;
  - ações abrir, baixar, renomear, apagar e ligar a um item. Ligar a um item é **chamada do construtor**: pode ficar para depois se complicar.
- **Apagar um lançamento ou investimento que tem anexos:** os arquivos **não são apagados**. Eles continuam em Meus arquivos marcados como "Item apagado", e a pessoa decide. Isso evita perder comprovante em silêncio, e como o vínculo fica no arquivo, os caminhos de exclusão de `app.js` não precisam mudar. Os de **edição** que recriam ids ficam cobertos pela chave estável (ver "A que o anexo se liga"). **Chamada minha** (o usuário pode trocar por "perguntar ao apagar").
- **Recorrências:** cada ocorrência gerada é um lançamento próprio, então o anexo vale só para aquela ocorrência.
- **Protótipo de celular** (`prototipo.html`): acrescentar atalho para Meus arquivos.
- Mensagens de erro claras em pt-BR: tipo não aceito, arquivo grande demais, espaço cheio, recurso indisponível neste servidor.

### Windows: permissões e backup

- `instalar-tarefas.ps1`: criar `arquivos\` com a mesma regra de `logs` e `backups` (herança removida; Sistema e Administradores com controle total; LOCAL SERVICE com Modificar).
- `backup-banco.ps1`: depois do `pg_dump`, espelhar `arquivos\` em `backups\arquivos\` (por exemplo com `robocopy /MIR`), de modo que copiar **só a pasta `backups`** para fora da máquina leve banco e arquivos. Avisar no guia que o espelho reflete as exclusões no dia seguinte.
- `docs/HOSPEDAGEM-WINDOWS.md`: seção curta sobre anexos (onde ficam, limites, backup, "não mexa na pasta à mão"). Atualizar a linha "Atualizar o Hibraw" para dizer que `arquivos` também deve ser mantida.
- `.gitignore`: `arquivos/`.
- `instalar-servidor.bat`: não precisa mudar, porque chama `instalar-tarefas.ps1`.

### Testes

- **Servidor:**
  - dono vê e baixa; outro usuário recebe 404 em ver, baixar, renomear e apagar;
  - tipos recusados: SVG, HTML com extensão `.jpg`, GIF e arquivo vazio;
  - limite por arquivo e cota, incluindo dois envios simultâneos que juntos estouram a cota (só um passa);
  - nome com `../`, `\` e caracteres de controle;
  - recurso desligado responde com erro claro;
  - CSRF exigido em POST, PATCH e DELETE;
  - cabeçalhos de segurança na resposta de download;
  - apagar remove do disco.
- **Cliente:** verificar no navegador anexar e ver em lançamento e investimento, no celular e no computador, e a tela Meus arquivos.
- Os 99 testes atuais e os 27 do bot continuam passando.

## Deixado para o construtor

Os pontos marcados como **chamada do construtor** acima, a organização interna do código (por exemplo um `netlify/lib/arquivos.mjs`), o visual exato da seção de anexos dentro do estilo atual e os textos finais das mensagens.
