-- Quando o Atlas manda mensagem no WhatsApp particular de alguém da equipe, o celular da pessoa também recebe um aviso do Atlas.
-- Só para aviso e relatório: conversa do chat e do plantão já tocam por conta própria. Vários envios seguidos viram um aviso só.
-- Volta: drop trigger zz_lembrete_whatsapp on public.whatsapp_envios; nada mais depende dele.
create or replace function public.atlas_lembrar_whatsapp() returns trigger language plpgsql security definer set search_path to '' as $f$
declare v_u uuid; v_t text;
begin
  select u.id into v_u from public.usuarios u where u.empresa_id = new.empresa_id
    and u.id = coalesce(new.usuario_id, (select p.usuario_id from public.whatsapp_pessoas p where p.empresa_id = new.empresa_id and p.telefone = new.telefone limit 1));
  if v_u is null or exists (select 1 from public.notificacoes n where n.usuario_id = v_u and n.tipo = 'whatsapp_particular' and n.created_at > now() - interval '5 minutes') then return new; end if;
  v_t := left(btrim(regexp_replace(translate(coalesce(new.texto, ''), '*_', ''), '\s+', ' ', 'g')), 160);
  insert into public.notificacoes (empresa_id, usuario_id, categoria, tipo, titulo, mensagem, href, origem_tipo, origem_id, push_status)
  values (new.empresa_id, v_u, 'operacao', 'whatsapp_particular', 'Chegou mensagem no seu WhatsApp',
    case when v_t <> '' then v_t when new.tipo = 'document' then 'O Atlas mandou um PDF.' when new.tipo = 'audio' then 'O Atlas mandou um áudio.' else 'Abra o WhatsApp para ver.' end,
    '/', 'whatsapp_envios', new.id::text, 'pendente');
  return new;
exception when others then
  -- O aviso é um extra: se falhar, a mensagem do WhatsApp continua marcada como enviada.
  raise warning 'lembrete do whatsapp: %', sqlerrm;
  return new;
end $f$;
revoke all on function public.atlas_lembrar_whatsapp() from public, anon, authenticated;
create or replace trigger zz_lembrete_whatsapp after update of status on public.whatsapp_envios for each row
  when (new.status = 'enviado' and old.status is distinct from 'enviado' and new.origem in ('aviso', 'relatorio')) execute function public.atlas_lembrar_whatsapp();
