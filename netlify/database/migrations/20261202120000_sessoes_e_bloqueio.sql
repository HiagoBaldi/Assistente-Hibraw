-- Sessões de login: o navegador guarda um token aleatório (nunca a senha). Aqui fica só o hash dele.
CREATE TABLE sessoes (
  hash text PRIMARY KEY,
  papel text NOT NULL,          -- 'total' (pode editar) ou 'leitura' (só olhar)
  criada timestamptz NOT NULL DEFAULT NOW(),
  expira timestamptz NOT NULL
);
CREATE INDEX sessoes_expira ON sessoes (expira);

-- Senhas erradas, para bloquear quem tenta adivinhar.
CREATE TABLE login_falhas (
  id bigserial PRIMARY KEY,
  ip text NOT NULL,
  momento timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX login_falhas_ip_momento ON login_falhas (ip, momento);
CREATE INDEX login_falhas_momento ON login_falhas (momento);
