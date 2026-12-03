-- Telefone de contato do destinatário no endereço de entrega.
-- Motivo: a operação precisa do telefone (com DDD) para combinar a entrega — hoje
-- o pedido/romaneio sai sem telefone porque o endereço salvo não o captura (R<telefone-entrega>).
--
-- Coluna NULLABLE no banco de propósito: os endereços já cadastrados não têm
-- telefone e não podem quebrar. A obrigatoriedade vale só para endereços
-- novos/editados e é garantida no formulário do site (AddressFormDialog).
--
-- RLS: nenhuma policy nova. public.addresses já tem RLS ativa com policies de
-- linha escopadas a `authenticated` (auth.uid() = user_id); a coluna nova é
-- coberta por elas automaticamente. Ver "Segurança de RLS" no CLAUDE.md.
ALTER TABLE public.addresses
  ADD COLUMN IF NOT EXISTS phone text DEFAULT NULL;

COMMENT ON COLUMN public.addresses.phone IS
  'Telefone de contato do destinatario (com DDD), usado para combinar a entrega. Nullable no banco; obrigatorio no formulario do site para enderecos novos/editados.';
