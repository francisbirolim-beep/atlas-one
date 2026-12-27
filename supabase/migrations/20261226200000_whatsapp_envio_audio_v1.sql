-- Envios pelo número particular passam a aceitar áudio, além de texto e documento. Nada do que já existe muda.
alter table public.whatsapp_envios drop constraint if exists whatsapp_envios_tipo_check;
alter table public.whatsapp_envios add constraint whatsapp_envios_tipo_check check (tipo in ('text', 'document', 'audio'));
