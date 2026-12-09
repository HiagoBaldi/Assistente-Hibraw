# Anexos por usuário — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** permitir anexar PDFs e imagens a lançamentos e investimentos, guardados no disco do servidor numa pasta por usuário, que só o dono acessa, e com uma tela "Meus arquivos".

**Architecture:** a tabela `arquivos` guarda os metadados e o vínculo com o item (chave estável). Os bytes ficam em `HIBRAW_ARQUIVOS_DIR\<usuario_id>\<id>`. Um módulo `netlify/lib/arquivos.mjs` (padrão `dadosDo`: toda operação recebe o dono) é o único que toca a tabela e a pasta. As rotas `/api/arquivos…` ficam em `api.mjs`. O recurso só liga quando o processo roda pelo `servidor.mjs`. O cliente (`app.js`) carrega a lista uma vez, monta a seção Anexos nos formulários e oferece a tela Meus arquivos.

**Tech Stack:** Node ≥22 (ESM, `node:test`), PostgreSQL via `@netlify/database`, JS puro no cliente, PowerShell 5.1 para os scripts do Windows.

**Spec:** `docs/superpowers/specs/2026-12-07-anexos-por-usuario-design.md`. Leia o spec junto com este plano.

## Global Constraints

- Todo texto visível ao usuário em pt-BR.
- Tipos aceitos: `application/pdf`, `image/jpeg`, `image/png`, `image/webp`, detectados **pelos bytes**. Recusar SVG, HTML, GIF e arquivo vazio.
- Limites: 10 MB por arquivo (`HIBRAW_ARQ_MAX_MB`, padrão 10), 500 MB por pessoa (`HIBRAW_ARQ_COTA_MB`, padrão 500) e 30 envios por 10 minutos por usuário.
- Pasta: `HIBRAW_ARQUIVOS_DIR` (padrão `<raiz do projeto>\arquivos`); subpasta = `usuario_id`; arquivo = id aleatório (`randomUUID`). O caminho nunca vem do cliente.
- `item_tipo` ∈ {`tx`, `par`, `grupo`, `inv`} ou nulo (solto). `item_id` casa `/^[A-Za-z0-9_-]{1,80}$/`.
- Chave do item no cliente: `t.transf` → `par`; senão `t.grupo` → `grupo`; senão `tx`/`t.id`. Investimento → `inv`/`inv.id`.
- Rotas de arquivo exigem sessão e passam pelas travas `reconfirmarWhatsapp` e `exigeWhatsapp`, como `fatias`. POST, PATCH e DELETE exigem CSRF. Um arquivo de outro dono responde **404**, igual a um id inexistente.
- Download: `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, `Content-Disposition` com `filename*=UTF-8''…` (`inline`, ou `attachment` com `?baixar=1`).
  - CSP das imagens: `sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'`.
  - CSP dos PDFs: `default-src 'none'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`.
- Apagar um lançamento ou investimento **não** apaga anexos. Eles aparecem como "Item apagado".
- Commits locais terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Não fazer push sem o usuário pedir.

## Review Focus

1. **Nome de arquivo hostil** (`../../.env`, `a\b`, caracteres de controle, 500 caracteres, emoji): o arquivo é gravado com o id e o nome aparece limpo. Teste na Task 1.
2. **Dois envios ao mesmo tempo que juntos passam da cota:** só um entra e o outro recebe "espaço cheio". Teste na Task 1.
3. **Falha no meio da gravação** (erro no INSERT depois de gravar o temporário, ou no rename): não sobra arquivo `.tmp` nem linha órfã. Teste na Task 1.
4. **Pedido sem `content-type: application/json` em outra rota:** a exceção para bytes crus vale **só** para `POST /api/arquivos`; nas demais continua 403. Teste na Task 2.
5. **Transferência editada e compra parcelada:** o anexo continua aparecendo depois de editar a transferência, e o comprovante aparece em todas as parcelas. Teste na Task 4 (funções puras de chave) e conferência no navegador.

---

### Task 1: Banco e módulo de arquivos

**Files:**
- Create: `netlify/database/migrations/20261208120000_arquivos.sql`
- Create: `netlify/database/reversao/20261208120000_arquivos.down.sql`
- Create: `netlify/lib/arquivos.mjs`
- Test: `tests/arquivos.test.mjs`

**Interfaces:**
- Produces (exports de `netlify/lib/arquivos.mjs`):
  - `ARQ_TIPOS: string[]`
  - `tipoDosBytes(b: Uint8Array): string`: devolve o MIME ou `""`.
  - `nomeLimpo(s: unknown): string`: sem controles, sem `/` e `\`, sem espaços nas pontas, até 200 caracteres, `"arquivo"` se vazio.
  - `chaveValida(itemTipo: string|null, itemId: string|null): boolean`: os dois nulos valem.
  - `arquivosLigados(): boolean` (`process.env.HIBRAW_ARQUIVOS === "1"`).
  - `limites(): { porArquivo: number, porPessoa: number }` em bytes.
  - `arquivosDo(usuarioId)`, que lança erro sem usuário (como `dadosDo`) e devolve:
    - `listar(): Promise<{ arquivos: Arq[], usado: number }>`
    - `criar({ nome, bytes, itemTipo, itemId }): Promise<{ arquivo: Arq } | { erro: "vazio"|"grande"|"tipo"|"cota"|"muitos"|"chave" }>`
    - `ler(id): Promise<{ arquivo: Arq, bytes: Buffer } | null>`
    - `alterar(id, { nome?, itemTipo?, itemId? }): Promise<Arq | null | { erro: "chave" }>`
    - `apagar(id): Promise<boolean>`
  - `Arq = { id, nome, tipo, tamanho, itemTipo, itemId, criado }`.

- [ ] **Step 1: Write the failing tests** em `tests/arquivos.test.mjs`. Use `NetlifyDB` e as migrações, como `tests/servidor.test.mjs`. Defina `HIBRAW_ARQUIVOS_DIR` com `mkdtemp`. Crie dois usuários com `auth.criarUsuario`. Testes:
  - `tipoDosBytes reconhece só PDF, JPEG, PNG e WEBP`: `%PDF-` → pdf; `FF D8 FF` → jpeg; `89 50 4E 47 0D 0A 1A 0A` → png; `RIFF????WEBP` → webp; `<svg`, `<html`, `GIF89a` e `[]` → `""`.
  - `nomeLimpo`: `"../../.env"` → `"....env"` (sem barras); `"a\\b\u0000c.pdf"` → `"abc.pdf"`; 500 × `"x"` → comprimento 200; `"   "` → `"arquivo"`.
  - `chaveValida`: `("tx","abc_1-Z")` true; `(null,null)` true; `("tx",null)` false; `("conta","x")` false; `("tx","a/b")` false.
  - `criar grava na pasta do dono com o id, não o nome`: depois de `criar({nome:"../x.pdf", bytes:PDF})`, existe `join(dir, uid, arquivo.id)` e nenhum arquivo `x.pdf` em lugar nenhum de `dir`.
  - `outro usuário não lê, altera nem apaga`: `arquivosDo(b).ler(idDeA)` → `null`; `alterar` → `null`; `apagar` → `false`; o arquivo continua no disco.
  - `recusa tipo, vazio e grande`: HTML com nome `.jpg` → `{erro:"tipo"}`; 0 bytes → `"vazio"`; com `HIBRAW_ARQ_MAX_MB=1`, 1,5 MB → `"grande"`.
  - `cota atômica com envios simultâneos`: `HIBRAW_ARQ_COTA_MB=1`, `Promise.all` de dois `criar` de 600 KB → exatamente um `arquivo` e um `{erro:"cota"}`; `listar().usado` ≤ 1 MB.
  - `limite de 30 envios em 10 minutos`: o 31º `criar` → `{erro:"muitos"}`.
  - `falha no INSERT não deixa sobra`: `criar` com `itemTipo:"tx", itemId:null` → `{erro:"chave"}` e a pasta do usuário fica sem arquivos (inclusive `.tmp`).
  - `apagar remove linha e arquivo`; `listar` devolve só os do dono, do mais novo para o mais antigo.

- [ ] **Step 2: Run** `node --test tests/arquivos.test.mjs`. Expected: FAIL (o módulo não existe).

- [ ] **Step 3: Write the migration.** A tabela `arquivos` segue o spec, com o CHECK de `tipo` e o de `item_tipo` (`tx`, `par`, `grupo`, `inv`). Acrescente `CHECK ((item_tipo IS NULL) = (item_id IS NULL))`, `usuario_id … REFERENCES usuarios(id) ON DELETE RESTRICT` e os índices `(usuario_id, criado DESC)` e `(usuario_id, item_tipo, item_id)`. A reversão faz `DROP TABLE arquivos`.

- [ ] **Step 4: Implement `netlify/lib/arquivos.mjs`.** Use `db()` de `dados.mjs`. O `criar` funciona assim:
  1. valida e detecta o tipo;
  2. abre uma transação com `db().pool.connect()`;
  3. `SELECT 1 FROM usuarios WHERE id=$1 FOR UPDATE`, que serializa os envios do mesmo usuário;
  4. confere a soma de `tamanho` contra a cota e a contagem de `criado > now() - interval '10 minutes'` contra 30;
  5. grava `<id>.tmp`, faz o INSERT, renomeia `.tmp` → `<id>` e dá COMMIT.

  Em qualquer erro: ROLLBACK e `rm` do `.tmp` e do `<id>`. O `ler` busca a linha com `WHERE id=$1 AND usuario_id=$2` e só então lê o disco. Ids e `usuario_id` são validados por regex antes de montar o caminho.

- [ ] **Step 5: Run** `node --test tests/arquivos.test.mjs`. Expected: PASS. Depois rode `npm test`: os 99 testes anteriores continuam passando, e o `tests/migracao.test.mjs` aceita a migração nova (ajuste a contagem esperada se ele contar migrações).

- [ ] **Step 6: Commit** `git add netlify/database tests/arquivos.test.mjs netlify/lib/arquivos.mjs` com a mensagem "Add per-user file storage module and table".

### Task 2: Rotas da API

**Files:**
- Modify: `netlify/functions/api.mjs` (comentário de rotas no topo, antes de `/* ---------- administração ---------- */`)
- Modify: `netlify/lib/auth.mjs:80-85` (`origemOk`)
- Test: `tests/arquivos-api.test.mjs`

**Interfaces:**
- Consumes: tudo da Task 1.
- Produces (HTTP):
  - `GET /api/arquivos` → `200 { ligado, limites:{porArquivo,porPessoa}, usado, arquivos: Arq[] }`. Desligado → `200 { ligado:false, arquivos:[] }`.
  - `POST /api/arquivos?itemTipo=&itemId=`: corpo com os bytes, `content-type: application/octet-stream` e o nome em `x-arquivo-nome` (encodeURIComponent).
    - Sucesso: `201 { arquivo, usado }`.
    - Erros: `400 { erro, mensagem }` para tipo, vazio, cota e chave; `413` para grande; `429` para muitos; `404 { erro:"desligado" }` quando o recurso está desligado.
  - `GET /api/arquivos/:id[?baixar=1]` → bytes com os cabeçalhos das Global Constraints.
  - `PATCH /api/arquivos/:id` com JSON `{ nome?, itemTipo?, itemId? }` → `200 { arquivo }`.
  - `DELETE /api/arquivos/:id` → `200 { ok:true, usado }`.
  - `origemOk(req, { bytes = false } = {})`: com `bytes:true` aceita `application/octet-stream` em vez de JSON. As outras checagens (origin e `sec-fetch-site`) continuam.

- [ ] **Step 1: Write the failing tests** em `tests/arquivos-api.test.mjs`. Copie os ajudantes `pedir` e `novoUsuario` de `tests/servidor.test.mjs` e estenda `pedir` para corpo binário. Use `HIBRAW_ARQUIVOS=1` e uma pasta temporária. Testes:
  - `envia, lista, baixa, renomeia e apaga` (o dono, ponta a ponta);
  - `outro usuário recebe 404 em GET, PATCH e DELETE`;
  - `POST sem CSRF → 403`; `PATCH sem CSRF → 403`; `DELETE sem CSRF → 403`;
  - `octet-stream só vale em POST /api/arquivos`: `PUT /api/fatias/tarefas` com `content-type: application/octet-stream` → 403;
  - `cabeçalhos do download`: imagem → CSP começa com `sandbox`, `nosniff`, `cache-control` contém `no-store`, `content-disposition` contém `inline` e `filename*=UTF-8''`; PDF → CSP sem `sandbox`, com `default-src 'none'`; `?baixar=1` → `attachment`;
  - `nome com acento sai certo no filename*` (`"Nota mercado ção.pdf"`);
  - `desligado`: sem `HIBRAW_ARQUIVOS`, GET → `{ligado:false}` e POST → 404 `desligado`;
  - `trava do WhatsApp`: com `HIBRAW_BOT_ENVIO_URL` definido e usuário sem WhatsApp confirmado, `GET /api/arquivos` → 403.

- [ ] **Step 2: Run** `node --test tests/arquivos-api.test.mjs`. Expected: FAIL.

- [ ] **Step 3: Implement.** No topo do handler, troque a checagem por `origemOk(req, { bytes: m === "POST" && p.length === 1 && p[0] === "arquivos" })`. Coloque as rotas depois de `PUT perfil`, ainda dentro da área com login e depois das travas de WhatsApp. Leia o corpo do POST com `new Uint8Array(await req.arrayBuffer())`, recusando com 413 antes se `content-length` passar do limite. As mensagens em pt-BR são:
  - tipo: "Esse tipo de arquivo não é aceito. Envie PDF, JPG, PNG ou WEBP.";
  - grande: "O arquivo passa de 10 MB." (use o limite real);
  - cota: "Seu espaço de arquivos está cheio. Apague algum para liberar.";
  - muitos: "Muitos envios seguidos. Espere alguns minutos.";
  - desligado: "Anexos não estão disponíveis neste servidor.".

- [ ] **Step 4: Run** `node --test tests/arquivos-api.test.mjs` e depois `npm test`. Expected: tudo passa.

- [ ] **Step 5: Commit** com a mensagem "Add file attachment API routes".

### Task 3: Servidor próprio, demonstração e git

**Files:**
- Modify: `servidor.mjs` (`MAX_CORPO`, `lerCorpo`, inicialização)
- Modify: `scripts/demo.mjs`
- Modify: `.gitignore`
- Test: `tests/servidor-proprio.test.mjs`

**Interfaces:**
- Produces: o `servidor.mjs` define `process.env.HIBRAW_ARQUIVOS = "1"` e `HIBRAW_ARQUIVOS_DIR` (se não vier do `.env`, usa `join(RAIZ, "arquivos")`) **antes** de importar as funções. `lerCorpo(req, max)` passa a receber o limite; o limite é `limites().porArquivo + 64 KB` só para `POST /api/arquivos` e 3 MB para o resto.

- [ ] **Step 1: Write failing tests** em `tests/servidor-proprio.test.mjs`:
  - `POST /api/arquivos acima do limite → 413`;
  - `PUT /api/fatias com 4 MB continua 413` (o teste atual da linha ~101 já cobre isso, mantenha);
  - `o servidor liga os anexos`: `GET /api/arquivos` autenticado → `ligado: true`.

- [ ] **Step 2: Run** `node --test tests/servidor-proprio.test.mjs`. Expected: FAIL.

- [ ] **Step 3: Implement.** No `scripts/demo.mjs`, crie a pasta com `mkdtemp(join(tmpdir(), "hibraw-arquivos-"))` antes de importar o servidor e apague-a em `sair()`. No `.gitignore`, acrescente `arquivos/`.

- [ ] **Step 4: Run** `npm test`. Expected: tudo passa.

- [ ] **Step 5: Commit** com a mensagem "Enable attachments on the self-hosted server and demo".

### Task 4: Anexos nos formulários (cliente)

**Files:**
- Modify: `public/app.js`: `formTx` (~1804), `formTxInv` (~1571), `formTransf` (~1852), `formPagamentoFatura` (~851), `formGuardar` (~1125), detalhe do investimento (`detalheInv`), lista de transações (~896)
- Modify: `netlify/lib/assistente.mjs:226-233` (parcelas do bot ganham `grupo`)
- Modify: `public/index.html` (CSS da seção de anexos e do clipe)
- Create: `public/anexos.js`, com funções puras e sem DOM, carregado antes do `app.js` com `<script src="anexos.js">`, seguindo o padrão de arquivos auxiliares já existentes, se houver
- Test: `tests/anexos.test.mjs` e um caso novo em `tests/servidor.test.mjs` para o bot

**Interfaces:**
- Consumes: as rotas da Task 2.
- Produces (em `public/anexos.js`, exposto como `globalThis.HA` e importável no teste via `tests/carregar.mjs`, como os outros módulos do cliente):
  - `HA.chaveTx(t) -> [tipo, id]`
  - `HA.chaveInv(inv) -> ['inv', id]`
  - `HA.doItem(lista, [tipo, id]) -> Arq[]`
  - `HA.estado(arq, S) -> 'ligado'|'solto'|'apagado'`: confere se o item existe em `S.tx` ou `S.inv` pela chave.
  - `HA.reduzirDims(w, h, max = 2400) -> { w, h }`
  - `HA.fmtTamanho(bytes) -> string` (ex.: `"1,2 MB"`, `"340 KB"`).
- Produces (em `app.js`):
  - `Arq.carregar()` busca `GET arquivos`, uma vez após o login, e guarda `{ ligado, limites, usado, lista }`.
  - `Arq.enviar(file, chave|null) -> Promise<Arq|string>`: devolve o arquivo ou a mensagem de erro. Reduz JPEG, PNG e WEBP maiores que 2400 px via canvas (`toBlob('image/jpeg', .85)`); se falhar, envia o original.
  - `Arq.url(id, baixar)` e `Arq.apagar(id)`.
  - `secaoAnexos(chave|null) -> string` (HTML) mais o handler `data-a="anexar"`. Com chave nula (item novo), a fila fica em `U.anexosFila` e é enviada no `salvar`, depois de existir o id ou o grupo.

- [ ] **Step 1: Write failing tests** em `tests/anexos.test.mjs`:
  - `chaveTx` com `{id:'a',transf:'T'}` → `['par','T']`; `{id:'a',grupo:'G'}` → `['grupo','G']`; `{id:'a'}` → `['tx','a']`; `{id:'a',transf:'T',grupo:'G'}` → `['par','T']`;
  - `estado`: anexo `par/T` com uma tx `transf:'T'` em `S.tx` → `'ligado'`; sem ela → `'apagado'`; `itemTipo:null` → `'solto'`;
  - `reduzirDims(4000,3000)` → `{w:2400,h:1800}`; `reduzirDims(800,600)` → igual;
  - `fmtTamanho(1258291)` → `"1,2 MB"`.

  Em `tests/servidor.test.mjs`: um gasto parcelado em 3x pelo assistente grava as 3 tx com o mesmo `grupo`, não vazio; um gasto à vista não tem `grupo`.

- [ ] **Step 2: Run** `node --test tests/anexos.test.mjs`. Expected: FAIL.

- [ ] **Step 3: Implement** `public/anexos.js`, o `grupo: uid()` nas parcelas novas (`formTx` quando `n>1` e `assistente.mjs`), o `Arq` e a `secaoAnexos` em `app.js`, e insira a seção nos cinco formulários e no detalhe do investimento.
  - Só mostre a seção quando `Arq.ligado`.
  - Use `<input type="file" accept="application/pdf,image/*" multiple hidden>`.
  - Fotos aparecem em miniatura com `<img src="/api/arquivos/:id" loading="lazy" alt="…">`; PDFs com ícone. "Abrir" usa `target="_blank" rel="noopener"`.
  - "Remover" chama `Arq.apagar`, com confirmação "Apagar este arquivo? Não dá para desfazer.".
  - Na lista de transações, mostre um clipe (`aria-label="Tem anexo"`) quando `HA.doItem` não for vazio.

- [ ] **Step 4: Run** `npm test`. Expected: tudo passa.

- [ ] **Step 5: Verify in browser** (demo em http://127.0.0.1:8091, contas de `scripts/demo.mjs`). Anexe uma imagem e um PDF:
  - em um gasto novo e em um gasto existente;
  - numa transferência, depois edite-a: o anexo continua lá;
  - numa compra nova em 3x: o anexo aparece nas 3 parcelas;
  - num investimento.

  Apague o gasto e confira que o arquivo não some do servidor (`GET /api/arquivos`). Repita com viewport mobile. Confira o console sem erros.

- [ ] **Step 6: Commit** com a mensagem "Attach files to transactions and investments".

### Task 5: Tela "Meus arquivos"

**Files:**
- Modify: `public/app.js`: rota nova `arquivos`, `GRUPOS_MENU` (~1624, grupo "Organizar"), tela `telaArquivos()`
- Modify: `public/index.html` (CSS), `public/prototipo.html` (atalho em "Organizar")

**Interfaces:**
- Consumes: `Arq`, `HA` (Task 4).

- [ ] **Step 1: Implement `telaArquivos()`:**
  - barra de espaço usado ("120 MB de 500 MB", com `HA.fmtTamanho`);
  - busca por nome;
  - lista com miniatura ou ícone, nome, tamanho, data e item: "Supermercado · 09/12/2026" com link para o item, "Solto" ou "Item apagado";
  - ações abrir, baixar (`?baixar=1`), renomear (`PATCH`) e apagar;
  - botão "Enviar arquivo" que envia solto;
  - estado vazio: "Nenhum arquivo ainda. Anexe comprovantes e contratos dentro dos lançamentos e investimentos, ou envie aqui.";
  - nota: "O backup .json de Ajustes leva só os dados, não os arquivos.";
  - quando `!Arq.ligado`, a rota não aparece no menu.

- [ ] **Step 2: Verify in browser:** desktop e mobile, busca, renomear, apagar, link para o item, item apagado, atalho no protótipo.

- [ ] **Step 3: Run** `npm test`. Expected: tudo passa.

- [ ] **Step 4: Commit** com a mensagem "Add the Meus arquivos screen".

### Task 6: Windows, backup e guia

**Files:**
- Modify: `scripts/windows/instalar-tarefas.ps1` (bloco `Set-Permissao`)
- Modify: `scripts/windows/backup-banco.ps1` (depois da limpeza dos dumps)
- Modify: `docs/HOSPEDAGEM-WINDOWS.md`
- Modify: `.env.example`

- [ ] **Step 1: Implement:**
  - `Set-Permissao (Join-Path $raiz 'arquivos') @("${SISTEMA}:(OI)(CI)F", "${ADMINS}:(OI)(CI)F", "${SERVICO}:(OI)(CI)M") -Fechar`.
  - No backup: `robocopy (Join-Path $raiz 'arquivos') (Join-Path $pasta 'arquivos') /MIR /R:2 /W:5 /NP /NFL /NDL`, tratando como erro só `$LASTEXITCODE -ge 8`.
  - No `.env.example`: `HIBRAW_ARQUIVOS_DIR=`, `HIBRAW_ARQ_MAX_MB=10` e `HIBRAW_ARQ_COTA_MB=500`, com comentários.
  - No guia, uma seção "Anexos":
    - onde ficam e os limites;
    - "não mexa na pasta à mão";
    - o espelho em `backups\arquivos` reflete as exclusões no dia seguinte;
    - copiar a pasta `backups` leva banco e arquivos;
    - na tabela "Atualizar o Hibraw", mantenha também `arquivos`.
  - Os scripts continuam em UTF-8 com BOM.

- [ ] **Step 2: Verify:** confira a sintaxe dos dois `.ps1` com `[Management.Automation.Language.Parser]::ParseFile` e veja que não há erros. **Não** execute os scripts nesta máquina (ela não é o servidor).

- [ ] **Step 3: Commit** com a mensagem "Back up and protect the attachments folder on Windows".

### Task 7: Conferência final

- [ ] **Step 1: Run** `npm test` e `node --test bot/teste.mjs` (ou o comando de teste do bot). Expected: tudo passa.
- [ ] **Step 2:** no navegador, refaça o caminho completo no demo: anexar, ver, abrir, Meus arquivos, apagar. Confira o console sem erros.
- [ ] **Step 3:** registre no relatório ao usuário que **abrir PDF no Chrome de verdade com a CSP escolhida** precisa ser conferido no servidor, porque o painel de navegador do desenvolvimento baixa PDFs. Se não abrir, troque PDFs para `attachment`.
- [ ] **Step 4:** refaça o `Hibraw-servidor.zip` em Downloads (`git archive --format=zip -o "$USERPROFILE/Downloads/Hibraw-servidor.zip" HEAD`).
