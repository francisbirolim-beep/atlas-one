-- Chat interno pelo WhatsApp particular, pelo número só de envio de quem escreve.
-- A cópia só sai do número do próprio autor da mensagem: ninguém recebe no celular conversa de que não participa.
create or replace function public.atlas_login_valido(p_usuario uuid) returns boolean language sql stable security definer set search_path = '' as $f$
  select not exists (select 1 from public.usuarios_teste t where t.usuario_id = p_usuario and t.convertido_em is null and (t.encerrado_em is not null or t.expira_em <= now() or not (t.apps && array['chat', 'sistema'])));
$f$;

create or replace function public.atlas_chat_copiar_whatsapp() returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  -- Mensagem que já veio de um WhatsApp para o outro: os dois lados têm no celular.
  if current_setting('atlas.sem_copia', true) = '1' then return null; end if;
  insert into public.whatsapp_envios (empresa_id, canal_envio_id, origem, usuario_id, telefone, texto, chat_conversa_id, chat_mensagem_id)
  select c.empresa_id, n.id, 'chat', u.id, p.telefone,
    concat_ws(E'\n', left(new.texto, 3500) || case when length(new.texto) > 3500 then E'…\n(continua no Atlas)' else '' end, case when new.anexo_url is not null then '📎 ' || coalesce(new.anexo_nome, 'Anexo') || ' (abra no Atlas)' end)
      || E'\n\n_Pelo chat do Atlas. Use "Responder" nesta mensagem para a resposta ficar lá também._',
    c.id, new.id
  from public.chat_conversas c
  join public.whatsapp_envio_config f on f.empresa_id = c.empresa_id and f.chat_ativo
  join public.whatsapp_canais_envio n on n.empresa_id = c.empresa_id and n.usuario_id = new.usuario_id and n.ativo and not n.conexao_pausada and n.numero_conectado is not null
  join public.chat_participantes cp on cp.conversa_id = c.id and cp.usuario_id <> new.usuario_id
  join public.usuarios u on u.id = cp.usuario_id and u.empresa_id = c.empresa_id
  join public.whatsapp_pessoas p on p.usuario_id = u.id and p.empresa_id = c.empresa_id and p.receber_chat and p.telefone <> n.numero_conectado
  where c.id = new.conversa_id and c.tipo = 'direta' and public.atlas_login_valido(u.id)
  on conflict (chat_mensagem_id, usuario_id) do nothing;
  return null;
exception when others then
  -- O chat interno nunca pode falhar por causa da cópia.
  raise warning 'atlas_chat_copiar_whatsapp: %', sqlerrm; return null;
end $f$;
drop trigger if exists atlas_chat_copiar_whatsapp on public.chat_mensagens;
create trigger atlas_chat_copiar_whatsapp after insert on public.chat_mensagens for each row execute function public.atlas_chat_copiar_whatsapp();

-- "@": o apelido cadastrado ou, sem ele, o primeiro nome quando só uma pessoa da empresa o tem.
create or replace function public.atlas_apelidos(p_empresa uuid) returns table (usuario_id uuid, apelido text) language sql stable security definer set search_path = '' as $f$
  with n as (select u.id, regexp_replace(translate(lower(split_part(btrim(u.nome), ' ', 1)), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'), '[^a-z0-9_]', '', 'g') as p from public.usuarios u where u.empresa_id = p_empresa)
  select n.id, coalesce(a.apelido, case when n.p ~ '^[a-z][a-z0-9_]{1,29}$' and count(*) over (partition by n.p) = 1 and not exists (select 1 from public.atlas_chat_arrobas o where o.empresa_id = p_empresa and o.apelido = n.p) then n.p end)
  from n left join public.atlas_chat_arrobas a on a.empresa_id = p_empresa and a.usuario_id = n.id;
$f$;

-- Grava em nome da pessoa pelas mesmas funções da tela: valem as mesmas permissões e os mesmos avisos.
create or replace function public.atlas_chat_escrever(p_de uuid, p_para uuid, p_texto text, p_sem_copia boolean) returns uuid language plpgsql security definer set search_path = '' as $f$
declare v_claims text := current_setting('request.jwt.claims', true); v_sub text := current_setting('request.jwt.claim.sub', true); v_conversa uuid;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_de, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', p_de::text, true), set_config('atlas.sem_copia', case when p_sem_copia then '1' else '' end, true);
  begin
    v_conversa := (public.atlas_chat_criar_conversa(null, 'direta', array[p_para])).id;
    perform public.atlas_chat_enviar_mensagem(v_conversa, p_texto);
  exception when raise_exception then v_conversa := null; end;
  perform set_config('request.jwt.claims', coalesce(v_claims, ''), true), set_config('request.jwt.claim.sub', coalesce(v_sub, ''), true), set_config('atlas.sem_copia', '', true);
  return v_conversa;
end $f$;

-- O dono do número escreve para si mesmo "@fulano recado": vira conversa interna e segue para o particular da pessoa.
create or replace function public.atlas_zap_proprio(p_empresa uuid, p_canal uuid, p_whatsapp_id text, p_texto text) returns text language plpgsql security definer set search_path = '' as $f$
declare n record; v_cmd text[]; v_para uuid; v_nome text; v_aviso text; v_corpo text;
begin
  v_cmd := regexp_match(btrim(p_texto, E' \t\r\n'), '^@([a-z][a-z0-9_]{1,29})(?:[[:space:]]+(.*))?$', 'i');
  select c.* into n from public.whatsapp_canais_envio c join public.usuarios u on u.id = c.usuario_id and u.empresa_id = c.empresa_id where c.id = p_canal and c.empresa_id = p_empresa and c.ativo and c.numero_conectado is not null;
  if not found or v_cmd is null or coalesce(p_whatsapp_id, '') = '' or not public.atlas_login_valido(n.usuario_id) then return 'ignorada'; end if;
  if not exists (select 1 from public.whatsapp_envio_config where empresa_id = p_empresa and chat_ativo) then return 'ignorada'; end if;
  insert into public.whatsapp_entradas (empresa_id, whatsapp_id, telefone, usuario_id, resultado) values (p_empresa, p_whatsapp_id, n.numero_conectado, n.usuario_id, 'interna') on conflict do nothing;
  if not found then return 'duplicada'; end if;
  v_corpo := btrim(coalesce(v_cmd[2], ''), E' \t\r\n');
  select a.usuario_id, u.nome into v_para, v_nome from public.atlas_apelidos(p_empresa) a join public.usuarios u on u.id = a.usuario_id where a.apelido = lower(v_cmd[1]) and a.usuario_id <> n.usuario_id;
  if v_para is null then v_aviso := 'Não foi enviado: ninguém da equipe usa @' || lower(v_cmd[1]) || '.';
  elsif v_corpo = '' then v_aviso := 'Não foi enviado: escreva o recado depois do nome, na mesma mensagem.';
  elsif length(v_corpo) > 10000 then v_aviso := 'Não foi enviado: a mensagem é muito longa.';
  elsif public.atlas_chat_escrever(n.usuario_id, v_para, v_corpo, false) is null then v_aviso := 'Não foi enviado: o Atlas não libera essa conversa para você.';
  elsif not exists (select 1 from public.whatsapp_pessoas where usuario_id = v_para and receber_chat) then v_aviso := 'Ficou só no chat do Atlas: ' || v_nome || ' não ligou o recebimento no WhatsApp.'; end if;
  if v_aviso is not null then
    insert into public.whatsapp_envios (empresa_id, canal_envio_id, origem, usuario_id, telefone, texto) values (p_empresa, p_canal, 'aviso', n.usuario_id, n.numero_conectado, v_aviso);
    return 'aviso';
  end if;
  return 'interna';
end $f$;

-- Mesmo número com ou sem o nono dígito.
create or replace function public.atlas_mesmo_telefone(a text, b text) returns boolean language sql immutable set search_path = '' as $f$ select a is not null and b is not null and left(a, 4) = left(b, 4) and right(a, 8) = right(b, 8) $f$;

-- Resposta, com "Responder", a uma mensagem que o Atlas mandou por esse número. Qualquer outra coisa não é guardada.
create or replace function public.atlas_zap_resposta(p_empresa uuid, p_canal uuid, p_telefone text, p_whatsapp_id text, p_citada text, p_texto text) returns text language plpgsql security definer set search_path = '' as $f$
declare e record; v_corpo text := btrim(coalesce(p_texto, ''), E' \t\r\n'); v_conversa uuid;
begin
  if coalesce(p_whatsapp_id, '') = '' or coalesce(p_citada, '') = '' or v_corpo = '' or length(v_corpo) > 10000 then return 'ignorada'; end if;
  select s.usuario_id, s.chat_conversa_id, n.usuario_id as dono into e from public.whatsapp_envios s
    join public.whatsapp_canais_envio n on n.id = s.canal_envio_id and n.ativo
    join public.whatsapp_pessoas p on p.usuario_id = s.usuario_id and p.telefone = s.telefone
    join public.whatsapp_envio_config f on f.empresa_id = s.empresa_id and f.chat_ativo
    where s.empresa_id = p_empresa and s.canal_envio_id = p_canal and s.origem = 'chat' and s.status = 'enviado' and s.whatsapp_id = p_citada and public.atlas_mesmo_telefone(s.telefone, p_telefone);
  if not found or not public.atlas_login_valido(e.usuario_id) then return 'ignorada'; end if;
  insert into public.whatsapp_entradas (empresa_id, whatsapp_id, telefone, usuario_id, resultado) values (p_empresa, p_whatsapp_id, p_telefone, e.usuario_id, 'interna') on conflict do nothing;
  if not found then return 'duplicada'; end if;
  v_conversa := public.atlas_chat_escrever(e.usuario_id, e.dono, v_corpo, true);
  if v_conversa is null then return 'ignorada'; end if;
  -- Quem respondeu já leu o que recebeu por lá.
  update public.chat_participantes cp set ultima_leitura_em = x.ate from (
    select max(m.created_at) as ate from public.whatsapp_envios s join public.chat_mensagens m on m.id = s.chat_mensagem_id where s.usuario_id = e.usuario_id and s.chat_conversa_id = v_conversa and s.status = 'enviado') x
  where cp.conversa_id = v_conversa and cp.usuario_id = e.usuario_id and x.ate > coalesce(cp.ultima_leitura_em, '-infinity');
  return 'interna';
end $f$;

-- Mensagem que chegou ao número principal. null = não é daqui: segue para o atendimento, como sempre.
-- Hoje só trata a confirmação de número. O código não diz nada a quem abrir o celular da empresa.
create or replace function public.atlas_zap_principal(p_empresa uuid, p_canal uuid, p_telefone text, p_jid text, p_whatsapp_id text, p_tipo text, p_texto text, p_citada text default null) returns text language plpgsql security definer set search_path = '' as $f$
declare v_cmd text[]; v_usuario uuid; v_res text;
begin
  if p_telefone !~ '^55[1-9][0-9]{9,10}$' or p_jid is distinct from p_telefone || '@s.whatsapp.net' or coalesce(p_whatsapp_id, '') = '' then return null; end if;
  if not exists (select 1 from public.atendimento_whatsapp_canais where id = p_canal and empresa_id = p_empresa and principal and ativo) then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_empresa::text || p_telefone, 26));
  select resultado into v_res from public.whatsapp_entradas where empresa_id = p_empresa and whatsapp_id = p_whatsapp_id;
  if found then return case when v_res = 'codigo_errado' then null else 'duplicada' end; end if;
  if exists (select 1 from public.atendimento_mensagens where empresa_id = p_empresa and whatsapp_message_id = p_whatsapp_id) then return null; end if;
  v_cmd := regexp_match(btrim(coalesce(p_texto, ''), E' \t\r\n'), '^atlas[[:space:]]+([0-9]{8})$', 'i');
  if p_tipo <> 'text' or v_cmd is null then return null; end if;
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

-- Histórico do número principal (reconexão e cópia do que saiu): devolve o que não deve entrar no atendimento.
create or replace function public.atlas_zap_historico(p_empresa uuid, p_canal uuid, p_itens jsonb) returns text[] language plpgsql security definer set search_path = '' as $f$
declare i record; r text[] := '{}';
begin
  if not exists (select 1 from public.whatsapp_pessoas where empresa_id = p_empresa) then return r; end if;
  for i in select * from jsonb_to_recordset(p_itens) as x(id text, telefone text, jid text, "fromMe" boolean, tipo text, texto text, citada text, em timestamptz) order by em nulls first loop
    if exists (select 1 from public.whatsapp_entradas where empresa_id = p_empresa and whatsapp_id = i.id and resultado <> 'codigo_errado')
      or exists (select 1 from public.whatsapp_envios where empresa_id = p_empresa and whatsapp_id = i.id)
      -- A cópia pode voltar antes de o envio ser confirmado.
      or i."fromMe" and exists (select 1 from public.whatsapp_envios s where s.empresa_id = p_empresa and s.canal_principal_id = p_canal and s.telefone = i.telefone and s.texto = i.texto and s.processando_em > now() - interval '1 day')
      or not coalesce(i."fromMe", false) and i.em > now() - interval '1 day' and public.atlas_zap_principal(p_empresa, p_canal, i.telefone, i.jid, i.id, i.tipo, i.texto, i.citada) is not null
    then r := r || i.id; end if;
  end loop;
  return r;
end $f$;
revoke all on function public.atlas_login_valido(uuid), public.atlas_chat_copiar_whatsapp(), public.atlas_apelidos(uuid), public.atlas_chat_escrever(uuid, uuid, text, boolean), public.atlas_zap_proprio(uuid, uuid, text, text), public.atlas_mesmo_telefone(text, text), public.atlas_zap_resposta(uuid, uuid, text, text, text, text), public.atlas_zap_principal(uuid, uuid, text, text, text, text, text, text), public.atlas_zap_historico(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.atlas_apelidos(uuid), public.atlas_zap_proprio(uuid, uuid, text, text), public.atlas_zap_resposta(uuid, uuid, text, text, text, text), public.atlas_zap_principal(uuid, uuid, text, text, text, text, text, text), public.atlas_zap_historico(uuid, uuid, jsonb) to service_role;
