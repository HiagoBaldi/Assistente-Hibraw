-- Desfaz 20261204120000_multiusuario.sql e volta para o Hibraw de senha única.
-- Fica fora de netlify/database/migrations de propósito: o Netlify não aplica isto sozinho.
-- Recusa rodar se outro usuário tiver dados, porque a volta só comporta um dono (os dados dele seriam perdidos).
-- Depois de rodar, apague o registro da migração na tabela de controle de migrações, se for reaplicar.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM fatias WHERE usuario_id <> 'u-admin') THEN
    RAISE EXCEPTION 'Outros usuários têm dados. Exporte e apague esses dados antes de reverter.';
  END IF;
END $$;

DROP TABLE ajustes_sistema;
DROP TABLE auditoria;
DROP TABLE tokens_senha;

DROP INDEX login_falhas_email_momento;
ALTER TABLE login_falhas DROP COLUMN email;

DELETE FROM sessoes;
DROP INDEX sessoes_usuario;
ALTER TABLE sessoes DROP COLUMN usuario_id;
ALTER TABLE sessoes DROP COLUMN csrf_hash;
ALTER TABLE sessoes DROP COLUMN visto;
ALTER TABLE sessoes ADD COLUMN papel text NOT NULL DEFAULT 'total';
ALTER TABLE sessoes ALTER COLUMN papel DROP DEFAULT;

ALTER TABLE fatias DROP CONSTRAINT fatias_pkey;
ALTER TABLE fatias DROP COLUMN usuario_id;
ALTER TABLE fatias ADD PRIMARY KEY (id);

DROP TABLE usuarios;
