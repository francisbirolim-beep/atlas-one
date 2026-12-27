-- Plantão: fora do horário, no recesso e em dia sem atendimento, quem está de plantão recebe a mensagem do cliente no
-- WhatsApp particular e responde dali; a resposta sai pelo número da empresa. Desligado até a pessoa ligar para si.
-- E outros dias sem atendimento, além do recesso que já existe.
create table if not exists public.atendimento_recessos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  inicio date not null,
  fim date not null,
  mensagem text not null check (char_length(mensagem) between 10 and 1000),
  criado_por uuid,
  created_at timestamptz not null default now(),
  check (fim >= inicio)
);
create index if not exists atendimento_recessos_empresa_idx on public.atendimento_recessos (empresa_id, fim);
alter table public.atendimento_recessos enable row level security;
revoke all on public.atendimento_recessos from public, anon, authenticated;
grant select, insert, update, delete on public.atendimento_recessos to service_role;

-- Do começo do primeiro turno ao fim do último, no fuso da empresa. O almoço conta como aberto; o recesso, como fechado.
create or replace function public.atlas_empresa_aberta(p_empresa uuid, p_agora timestamptz default now()) returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare c record; l timestamp; t jsonb;
begin
  select horario_atendimento_ativo, horario_timezone, horario_semanal, recesso_inicio, recesso_fim into c from public.atendimento_whatsapp_canais where empresa_id = p_empresa and principal and ativo;
  if not found then return true; end if;
  l := p_agora at time zone coalesce(c.horario_timezone, 'America/Sao_Paulo');
  if c.recesso_inicio is not null and l::date between c.recesso_inicio and c.recesso_fim then return false; end if;
  if exists (select 1 from public.atendimento_recessos r where r.empresa_id = p_empresa and l::date between r.inicio and r.fim) then return false; end if;
  if c.horario_atendimento_ativo is not true then return true; end if;
  t := c.horario_semanal -> (array['dom','seg','ter','qua','qui','sex','sab'])[extract(dow from l)::int + 1];
  if t is null or jsonb_typeof(t) <> 'array' or jsonb_array_length(t) = 0 then return false; end if;
  return (select l::time >= min((x->>'inicio')::time) and l::time < max((x->>'fim')::time) from jsonb_array_elements(t) x);
end $f$;

-- Chamada pela rotina de minuto quando a empresa está fechada: um aviso por mensagem de cliente que está com o plantão.
create or replace function public.atlas_plantao_avisar(p_empresa uuid, p_canal uuid, p_usuario uuid) returns int language plpgsql security definer set search_path = '' as $f$
declare n int;
begin
  insert into public.whatsapp_envios (empresa_id, canal_principal_id, origem, usuario_id, telefone, texto, atendimento_conversa_id, atendimento_mensagem_id, created_at)
  select p_empresa, p_canal, 'plantao', w.usuario_id, w.telefone,
    '*' || replace(coalesce(nullif(c.contato_nome, ''), c.telefone), '*', '') || '* (' || c.telefone || E') escreveu para a empresa:\n' || left(coalesce(m.texto, '[Mensagem]'), 3000)
      || case when m.tipo in ('texto', 'contato', 'localizacao') then '' else ' (abra no Atlas)' end || E'\n\n_Use "Responder" nesta mensagem: a resposta vai para o cliente pelo número da empresa._',
    c.id, m.id, now() + row_number() over (order by m.created_at, m.id) * interval '1 microsecond' -- mantém a ordem em que o cliente escreveu
  from public.whatsapp_pessoas w
  join public.usuarios u on u.id = w.usuario_id and u.empresa_id = p_empresa
  join public.atendimento_conversas c on c.empresa_id = p_empresa and c.whatsapp_canal_id = p_canal and c.responsavel_id = u.id and c.status <> 'finalizado' and c.whatsapp_chat_tipo is distinct from 'grupo' and not public.atlas_mesmo_telefone(c.telefone, w.telefone)
  join public.atendimento_mensagens m on m.conversa_id = c.id and m.direcao = 'entrada' and m.tipo not in ('reacao', 'sistema') and m.created_at > now() - interval '2 hours' and m.created_at > coalesce(c.ultima_saida_em, '-infinity')
  where w.usuario_id = p_usuario and w.empresa_id = p_empresa and w.receber_plantao and public.atlas_login_valido(u.id)
    and not exists (select 1 from public.whatsapp_envios e where e.atendimento_mensagem_id = m.id and e.usuario_id = u.id)
  order by m.created_at, m.id limit 20
  on conflict (atendimento_mensagem_id, usuario_id) do nothing;
  get diagnostics n = row_count; return n;
end $f$;
revoke all on function public.atlas_plantao_avisar(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.atlas_plantao_avisar(uuid, uuid, uuid) to service_role;

-- Mensagem que chegou ao número principal. null = não é daqui: segue para o atendimento, como sempre.
-- Trata a confirmação de número e a resposta de quem está de plantão a um aviso de cliente.
create or replace function public.atlas_zap_principal(p_empresa uuid, p_canal uuid, p_telefone text, p_jid text, p_whatsapp_id text, p_tipo text, p_texto text, p_citada text default null) returns text language plpgsql security definer set search_path = '' as $f$
declare v_cmd text[]; v_usuario uuid; v_res text; v_p record; v_e record; v_a record; v_corpo text := btrim(coalesce(p_texto, ''), E' \t\r\n'); v_aviso text; v_msg uuid; v_sessao uuid; v_carga jsonb;
begin
  if p_telefone !~ '^55[1-9][0-9]{9,10}$' or p_jid is distinct from p_telefone || '@s.whatsapp.net' or coalesce(p_whatsapp_id, '') = '' then return null; end if;
  if not exists (select 1 from public.atendimento_whatsapp_canais where id = p_canal and empresa_id = p_empresa and principal and ativo) then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_empresa::text || p_telefone, 26));
  select resultado into v_res from public.whatsapp_entradas where empresa_id = p_empresa and whatsapp_id = p_whatsapp_id;
  if found then return case when v_res = 'codigo_errado' then null else 'duplicada' end; end if;
  if exists (select 1 from public.atendimento_mensagens where empresa_id = p_empresa and whatsapp_message_id = p_whatsapp_id) then return null; end if;
  v_cmd := regexp_match(btrim(coalesce(p_texto, ''), E' \t\r\n'), '^atlas[[:space:]]+([0-9]{8})$', 'i');
  if p_tipo <> 'text' or v_cmd is null then
    select w.usuario_id, u.nome into v_p from public.whatsapp_pessoas w join public.usuarios u on u.id = w.usuario_id and u.empresa_id = p_empresa where w.empresa_id = p_empresa and w.telefone = p_telefone and w.receber_plantao;
    if not found or not public.atlas_login_valido(v_p.usuario_id) then return null; end if;
    select s.* into v_e from public.whatsapp_envios s where s.empresa_id = p_empresa and s.canal_principal_id = p_canal and s.origem = 'plantao' and s.usuario_id = v_p.usuario_id and s.whatsapp_id = p_citada and coalesce(p_citada, '') <> '';
    if not found then
      -- Sem "Responder" não dá para saber qual cliente. Só interfere se houver aviso recente e a empresa estiver fechada.
      if p_tipo = 'reaction' or public.atlas_empresa_aberta(p_empresa) or not exists (select 1 from public.whatsapp_envios s where s.usuario_id = v_p.usuario_id and s.origem = 'plantao' and s.status = 'enviado' and s.enviado_em > now() - interval '12 hours') then return null; end if;
      v_aviso := 'Não foi enviado a nenhum cliente. Para responder, use "Responder" em cima do aviso do cliente.';
    elsif p_tipo = 'reaction' then
      insert into public.whatsapp_entradas (empresa_id, whatsapp_id, telefone, usuario_id, resultado) values (p_empresa, p_whatsapp_id, p_telefone, v_p.usuario_id, 'ignorada'); return 'ignorada';
    else
      select * into v_a from public.atendimento_conversas where id = v_e.atendimento_conversa_id and empresa_id = p_empresa for update;
      if not found or v_a.status = 'finalizado' then v_aviso := 'Não foi enviado: essa conversa já foi encerrada. Abra no Atlas.';
      elsif v_a.responsavel_id is distinct from v_p.usuario_id then v_aviso := 'Não foi enviado: essa conversa agora está com ' || coalesce(v_a.responsavel_nome, 'outra pessoa') || '.';
      elsif p_tipo <> 'text' then v_aviso := 'Não foi enviado: por aqui só passa texto. Para mandar áudio, foto ou arquivo, abra a conversa no Atlas.';
      elsif v_corpo = '' or length(v_corpo) > 4000 then v_aviso := 'Não foi enviado: a mensagem está vazia ou é muito longa.'; end if;
    end if;
    insert into public.whatsapp_entradas (empresa_id, whatsapp_id, telefone, usuario_id, resultado) values (p_empresa, p_whatsapp_id, p_telefone, v_p.usuario_id, case when v_aviso is null then 'respondida' else 'aviso' end);
    if v_aviso is not null then
      insert into public.whatsapp_envios (empresa_id, canal_principal_id, origem, usuario_id, telefone, texto) select p_empresa, p_canal, 'aviso', v_p.usuario_id, p_telefone, v_aviso
        where not exists (select 1 from public.whatsapp_envios s where s.usuario_id = v_p.usuario_id and s.origem = 'aviso' and s.texto = v_aviso and s.created_at > now() - interval '2 minutes');
      return 'aviso';
    end if;
    -- Igual a responder pela tela: fica na conversa, em nome da pessoa, e sai pelo número da empresa.
    select id into v_sessao from public.atendimento_sessoes where conversa_id = v_a.id and closed_at is null order by queued_at desc limit 1;
    v_carga := jsonb_build_object('transporte', 'qr_gateway', 'status', 'pendente', 'chatTipo', 'contato', 'chatJid', null, 'origem', 'plantao_whatsapp');
    insert into public.atendimento_mensagens (empresa_id, conversa_id, sessao_id, direcao, tipo, texto, usuario_id, usuario_nome, provider_timestamp, payload) values (p_empresa, v_a.id, v_sessao, 'saida', 'texto', v_corpo, v_p.usuario_id, v_p.nome, now(), v_carga) returning id into v_msg;
    insert into public.atendimento_fila_saida (empresa_id, conversa_id, mensagem_id, telefone, tipo, texto, payload, status, whatsapp_canal_id) values (p_empresa, v_a.id, v_msg, v_a.telefone, 'text', v_p.nome || E' diz:\n' || v_corpo, v_carga, 'pendente', p_canal);
    update public.atendimento_conversas set ultimo_preview = v_corpo, ultima_mensagem_em = now(), ultima_saida_em = now(), nao_lidas = 0, status = 'em_atendimento', updated_at = now() where id = v_a.id;
    update public.atendimento_sessoes set status = 'em_atendimento', responsavel_id = v_p.usuario_id, responsavel_nome = v_p.nome, assigned_at = coalesce(assigned_at, now()) where id = v_sessao;
    insert into public.atendimento_eventos (empresa_id, conversa_id, sessao_id, tipo, usuario_id, usuario_nome, dados) values (p_empresa, v_a.id, v_sessao, 'mensagem_enfileirada_qr', v_p.usuario_id, v_p.nome, jsonb_build_object('mensagem_id', v_msg, 'origem', 'plantao_whatsapp'));
    return 'respondida';
  end if;
  select p.usuario_id into v_usuario from public.whatsapp_pessoas p join public.usuarios u on u.id = p.usuario_id and u.empresa_id = p_empresa
    where p.empresa_id = p_empresa and p.codigo = v_cmd[1] and p.codigo_ate > now()
      and (select count(*) from public.whatsapp_entradas e where e.empresa_id = p_empresa and e.telefone = p_telefone and e.resultado = 'codigo_errado' and e.created_at > now() - interval '1 hour') < 5 limit 1;
  if v_usuario is null then
    insert into public.whatsapp_entradas (empresa_id, whatsapp_id, telefone, resultado) values (p_empresa, p_whatsapp_id, p_telefone, 'codigo_errado'); return null;
  end if;
  -- O aparelho é de quem confirmou por último.
  update public.whatsapp_pessoas set telefone = null, confirmado_em = null, receber_chat = false, receber_plantao = false, updated_at = now() where empresa_id = p_empresa and telefone = p_telefone and usuario_id <> v_usuario;
  update public.whatsapp_pessoas set telefone = p_telefone, confirmado_em = now(), codigo = null, codigo_ate = null, updated_at = now() where usuario_id = v_usuario;
  insert into public.whatsapp_entradas (empresa_id, whatsapp_id, telefone, usuario_id, resultado) values (p_empresa, p_whatsapp_id, p_telefone, v_usuario, 'confirmado');
  insert into public.whatsapp_envios (empresa_id, canal_principal_id, origem, usuario_id, telefone, texto) values (p_empresa, p_canal, 'aviso', v_usuario, p_telefone, 'Número confirmado no Atlas. Volte à tela para escolher o que quer receber aqui.');
  return 'confirmado';
end $f$;

