-- Depois de uma senha redefinida pelo link que o administrador gera, a conta fica travada até a própria
-- pessoa digitar um código mandado para o WhatsApp que ela JÁ tinha confirmado. Assim nem o administrador
-- consegue entrar nas finanças de alguém só redefinindo a senha.
ALTER TABLE usuarios ADD COLUMN reconfirmar_whatsapp BOOLEAN NOT NULL DEFAULT FALSE;
