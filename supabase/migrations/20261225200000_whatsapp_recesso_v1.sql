-- WhatsApp: recesso da empresa com início, fim e mensagem própria. Só acrescenta colunas vazias: nada muda até o Master ligar na tela.
alter table public.atendimento_whatsapp_canais
  add column if not exists recesso_inicio date,
  add column if not exists recesso_fim date,
  add column if not exists recesso_mensagem text;
alter table public.atendimento_whatsapp_canais drop constraint if exists atendimento_whatsapp_canais_recesso_chk;
alter table public.atendimento_whatsapp_canais add constraint atendimento_whatsapp_canais_recesso_chk
  check ((recesso_inicio is null and recesso_fim is null) or (recesso_inicio is not null and recesso_fim >= recesso_inicio and char_length(recesso_mensagem) between 10 and 1000));
