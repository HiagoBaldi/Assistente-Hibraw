-- Cada "fatia" guarda um pedaço dos dados do painel, no mesmo formato da página:
-- cfg, contas, cats, rec, eventos, tarefas, pessoas e um tx-AAAA-MM por mês de lançamentos.
CREATE TABLE fatias (
  id TEXT PRIMARY KEY,
  v JSONB NOT NULL,
  versao INTEGER NOT NULL DEFAULT 1,
  atualizado TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ids das mensagens do WhatsApp já processadas, para não lançar duas vezes
-- quando a Meta reenviar a mesma mensagem.
CREATE TABLE mensagens_whatsapp (
  id TEXT PRIMARY KEY,
  recebida TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
