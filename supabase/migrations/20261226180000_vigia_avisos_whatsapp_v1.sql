-- Jurídico e Fiscal: marca quando cada mudança de lei foi avisada no WhatsApp, para nunca repetir.
-- Só uma coluna nova e vazia. Sem ligar na tela, nada é enviado.
alter table public.vigia_alertas add column if not exists whatsapp_em timestamptz;
create index if not exists vigia_alertas_avisar_idx on public.vigia_alertas (empresa_id, created_at) where whatsapp_em is null;
