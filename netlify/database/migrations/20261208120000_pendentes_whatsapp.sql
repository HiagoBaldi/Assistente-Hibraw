-- Extrato com muitos lançamentos lido pelo WhatsApp: o robô mostra o resumo e espera um "sim" antes de lançar.
-- Enquanto isso, os lançamentos ficam guardados aqui (um por pessoa; vale por 24 horas).
CREATE TABLE pendentes_whatsapp (
  usuario_id text PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  acoes jsonb NOT NULL,
  criado timestamptz NOT NULL DEFAULT NOW()
);
