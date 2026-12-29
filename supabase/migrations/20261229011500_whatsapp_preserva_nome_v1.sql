-- WhatsApp: o nome do perfil da pessoa não se perde quando a sincronização traz só o número.
-- A sincronização de conversas grava o telefone no lugar do nome quando o contato não está salvo na agenda.
-- Não altera nenhuma linha existente. Rollback:
--   drop trigger if exists preservar_nome_contato on public.atendimento_conversas;
--   drop function if exists public.preservar_nome_contato_whatsapp();
create or replace function public.preservar_nome_contato_whatsapp()
returns trigger language plpgsql set search_path to '' as $f$
begin
  if coalesce(new.whatsapp_chat_tipo, '') <> 'grupo'
    and coalesce(new.contato_nome, '') ~ '^[0-9 +().-]*$'
    and coalesce(old.contato_nome, '') !~ '^[0-9 +().-]*$' then
    new.contato_nome := old.contato_nome;
  end if;
  return new;
end;
$f$;
drop trigger if exists preservar_nome_contato on public.atendimento_conversas;
create trigger preservar_nome_contato before update of contato_nome on public.atendimento_conversas
  for each row execute function public.preservar_nome_contato_whatsapp();
