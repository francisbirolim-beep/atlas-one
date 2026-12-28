-- Plantão no almoço: para o encaminhamento ao plantão, o intervalo e o "fechado agora" contam como fechado.
-- atlas_empresa_aberta continua igual (o chat interno segue tratando o almoço como aberto).
create or replace function public.atlas_atendendo_agora(p_empresa uuid, p_agora timestamptz default now()) returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare c record; l timestamp;
begin
  if not public.atlas_empresa_aberta(p_empresa, p_agora) then return false; end if;
  select horario_atendimento_ativo, horario_timezone, horario_semanal, fechado_manual into c from public.atendimento_whatsapp_canais where empresa_id = p_empresa and principal and ativo;
  if not found then return true; end if;
  if c.fechado_manual then return false; end if;
  if c.horario_atendimento_ativo is not true then return true; end if;
  l := p_agora at time zone coalesce(c.horario_timezone, 'America/Sao_Paulo');
  return exists (select 1 from jsonb_array_elements(c.horario_semanal -> (array['dom','seg','ter','qua','qui','sex','sab'])[extract(dow from l)::int + 1]) x
    where l::time >= (x->>'inicio')::time and l::time < (x->>'fim')::time);
end $f$;
revoke all on function public.atlas_atendendo_agora(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.atlas_atendendo_agora(uuid, timestamptz) to service_role;

-- Só troca a conferência de "está aberta?" na resposta sem "Responder"; o resto da função fica igual.
do $$ declare d text; alvo constant text := 'p_tipo = ''reaction'' or public.atlas_empresa_aberta(p_empresa)'; begin
  d := pg_get_functiondef('public.atlas_zap_principal(uuid,uuid,text,text,text,text,text,text)'::regprocedure);
  if position('public.atlas_atendendo_agora(p_empresa)' in d) > 0 then return; end if;
  if position(alvo in d) = 0 then raise exception 'atlas_zap_principal mudou: conferir antes de aplicar'; end if;
  execute replace(d, alvo, 'p_tipo = ''reaction'' or public.atlas_atendendo_agora(p_empresa)');
end $$;
