-- WhatsApp confirmado por código: um número só passa a valer para a conta depois que a pessoa
-- digita o código que o número do Hibraw mandou para ele.
-- Números que já estavam cadastrados ficam como NÃO confirmados (a pessoa confirma no próximo login).

ALTER TABLE usuarios ADD COLUMN whatsapp_verificado TIMESTAMPTZ;

-- Um código pendente por usuário. Guarda só o hash do código, nunca o código.
CREATE TABLE codigos_whatsapp (
  usuario_id  TEXT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  numero      TEXT NOT NULL,
  hash        TEXT NOT NULL,
  expira      TIMESTAMPTZ NOT NULL,
  tentativas  INT NOT NULL DEFAULT 0,          -- erros de digitação deste código
  enviados    INT NOT NULL DEFAULT 1,          -- códigos mandados dentro da janela (limite por hora)
  janela      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  criado      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
