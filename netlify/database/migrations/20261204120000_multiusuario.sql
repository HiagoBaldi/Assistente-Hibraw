-- Hibraw com vários usuários: cada pessoa tem login próprio e as próprias fatias de dados.
-- Os dados que já existem passam a ser do administrador inicial ('u-admin').
-- Reversão (só se nenhum outro usuário tiver dados): netlify/database/reversao/20261204120000_multiusuario.down.sql

CREATE TABLE usuarios (
  id text PRIMARY KEY,
  nome text NOT NULL,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  senha_hash text,                       -- NULL: ainda não definiu senha (convite pendente ou admin inicial)
  papel text NOT NULL DEFAULT 'usuario' CHECK (papel IN ('admin', 'usuario')),
  ativo boolean NOT NULL DEFAULT true,
  whatsapp text UNIQUE,                  -- só dígitos, ex. 5511999998888; liga as mensagens a este usuário
  criado timestamptz NOT NULL DEFAULT NOW(),
  ultimo_acesso timestamptz
);

-- Administrador inicial, dono dos dados atuais. Ele não tem senha ainda: ela é criada em
-- "Primeiro acesso", que pede a senha antiga da instalação (HIBRAW_SENHA).
INSERT INTO usuarios (id, nome, email, papel) VALUES ('u-admin', 'Administrador', 'admin@hibraw.local', 'admin');

-- Fatias passam a ter dono. A chave vira (dono, fatia): "contas" de uma pessoa nunca é a de outra.
ALTER TABLE fatias ADD COLUMN usuario_id text REFERENCES usuarios(id) ON DELETE RESTRICT;
UPDATE fatias SET usuario_id = 'u-admin';
ALTER TABLE fatias ALTER COLUMN usuario_id SET NOT NULL;
ALTER TABLE fatias DROP CONSTRAINT fatias_pkey;
ALTER TABLE fatias ADD PRIMARY KEY (usuario_id, id);

-- Sessões da senha única deixam de valer. Agora cada sessão é de um usuário e tem um token anti-CSRF.
DELETE FROM sessoes;
ALTER TABLE sessoes DROP COLUMN papel;
ALTER TABLE sessoes ADD COLUMN usuario_id text NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE;
ALTER TABLE sessoes ADD COLUMN csrf_hash text NOT NULL;
ALTER TABLE sessoes ADD COLUMN visto timestamptz NOT NULL DEFAULT NOW();
CREATE INDEX sessoes_usuario ON sessoes (usuario_id);

-- Tentativas erradas também por e-mail (bloqueio por conta, além do bloqueio por IP).
ALTER TABLE login_falhas ADD COLUMN email text;
CREATE INDEX login_falhas_email_momento ON login_falhas (email, momento);

-- Links de convite e de redefinição de senha: guarda só o hash, vale uma vez e vence.
CREATE TABLE tokens_senha (
  hash text PRIMARY KEY,
  usuario_id text NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('convite', 'redefinir')),
  expira timestamptz NOT NULL,
  usado timestamptz,
  criado timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX tokens_senha_usuario ON tokens_senha (usuario_id);

-- Registro de ações de acesso e de administração (nunca guarda senhas nem tokens).
CREATE TABLE auditoria (
  id bigserial PRIMARY KEY,
  quando timestamptz NOT NULL DEFAULT NOW(),
  ator_id text REFERENCES usuarios(id) ON DELETE SET NULL,
  acao text NOT NULL,
  alvo_id text REFERENCES usuarios(id) ON DELETE SET NULL,
  detalhe jsonb,
  ip text
);
CREATE INDEX auditoria_quando ON auditoria (quando DESC);

-- Ajustes gerais do sistema, mudados na página de administração.
CREATE TABLE ajustes_sistema (
  chave text PRIMARY KEY,
  valor jsonb NOT NULL
);
INSERT INTO ajustes_sistema (chave, valor) VALUES ('cadastro_aberto', 'false'::jsonb);
