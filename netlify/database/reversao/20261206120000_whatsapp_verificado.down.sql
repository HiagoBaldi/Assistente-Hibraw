-- Desfaz 20261206120000_whatsapp_verificado (os números cadastrados continuam em usuarios.whatsapp).
DROP TABLE IF EXISTS codigos_whatsapp;
ALTER TABLE usuarios DROP COLUMN IF EXISTS whatsapp_verificado;
