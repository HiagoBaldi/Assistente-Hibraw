-- Desfaz 20261207120000_reconfirmar_whatsapp.
ALTER TABLE usuarios DROP COLUMN IF EXISTS reconfirmar_whatsapp;
