-- Por qué no llegó un email: 'spam', 'direccion', 'lleno' u 'otro'. Lo dice el servidor al enviar o el aviso de rebote que llega después al buzón.
ALTER TABLE email_deliveries ADD COLUMN IF NOT EXISTS bounce text;
