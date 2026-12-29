-- Setores com responsável, contato que cai direto com a pessoa certa e aviso no particular de quem demora.
-- Nada muda sozinho: sem setor cadastrado, sem "quem atende sempre" e com o aviso desligado, tudo segue como antes.
-- Volta: drop trigger seguir_contato_cadastrado on public.atendimento_conversas; e reaplicar atlas_plantao_avisar de 20261227150000.
create table if not exists public.atendimento_setores (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (length(btrim(nome)) between 2 and 40),
  responsavel_id uuid references public.usuarios(id) on delete set null,
  prazo_minutos int check (prazo_minutos between 1 and 240),
  ordem int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists atendimento_setores_nome_uq on public.atendimento_setores (empresa_id, lower(btrim(nome)));
alter table public.atendimento_setores enable row level security;
revoke all on public.atendimento_setores from public, anon, authenticated;
grant select, insert, update, delete on public.atendimento_setores to service_role;

-- Prazo da empresa; cada setor pode ter o seu.
alter table public.atendimento_whatsapp_distribuicao add column if not exists particular_ativo boolean not null default false;
alter table public.atendimento_whatsapp_distribuicao add column if not exists particular_prazo_minutos int not null default 10 check (particular_prazo_minutos between 1 and 240);

alter table public.whatsapp_pessoas add column if not exists receber_demora boolean not null default false;
alter table public.whatsapp_pessoas drop constraint if exists whatsapp_pessoas_demora_chk;
alter table public.whatsapp_pessoas add constraint whatsapp_pessoas_demora_chk check (telefone is not null or not receber_demora);

-- Quem é o contato, quando não é Cliente 360, e com quem ele fala.
alter table public.atendimento_conversas add column if not exists contato_tipo text check (contato_tipo in ('fornecedor', 'avulso'));
alter table public.atendimento_conversas add column if not exists contato_nome_salvo text;
alter table public.atendimento_conversas add column if not exists fornecedor_id uuid references public.fornecedores(id) on delete set null;
alter table public.atendimento_conversas add column if not exists atende_sempre_id uuid references public.usuarios(id) on delete set null;
create index if not exists atendimento_conversas_fornecedor_idx on public.atendimento_conversas (fornecedor_id) where fornecedor_id is not null;
create index if not exists atendimento_conversas_atende_sempre_idx on public.atendimento_conversas (atende_sempre_id) where atende_sempre_id is not null;

create or replace function public.seguir_contato_cadastrado() returns trigger language plpgsql security definer set search_path = '' as $f$
declare v_nome text;
begin
  -- O nome salvo pela equipe vale mais que o do perfil do WhatsApp.
  if new.contato_tipo is not null and new.contato_nome_salvo is not null and new.cliente_id is null then new.contato_nome := new.contato_nome_salvo; end if;
  -- Assunto novo (o contato escreveu e a conversa estava encerrada, ou parada há mais de 12 horas): volta para quem atende sempre este contato.
  -- Quando alguém transfere, o responsável muda no mesmo comando e a escolha da pessoa vale.
  if new.atende_sempre_id is not null and new.whatsapp_chat_tipo is distinct from 'grupo' and new.status = 'aguardando' and new.responsavel_id is distinct from new.atende_sempre_id
    and (old.responsavel_id is null or new.responsavel_id is not distinct from old.responsavel_id)
    and (old.status = 'finalizado' or (new.ultima_entrada_em is distinct from old.ultima_entrada_em and old.ultima_mensagem_em < now() - interval '12 hours')) then
    select u.nome into v_nome from public.usuarios u where u.id = new.atende_sempre_id and u.empresa_id = new.empresa_id;
    if found and public.atlas_login_valido(new.atende_sempre_id) then new.responsavel_id := new.atende_sempre_id; new.responsavel_nome := v_nome; end if;
  end if;
  return new;
end $f$;
revoke all on function public.seguir_contato_cadastrado() from public, anon, authenticated;
drop trigger if exists seguir_contato_cadastrado on public.atendimento_conversas;
create trigger seguir_contato_cadastrado before update on public.atendimento_conversas for each row
  when (new.contato_tipo is not null or new.atende_sempre_id is not null) execute function public.seguir_contato_cadastrado();

-- O mesmo aviso do plantão, agora também para as conversas de quem demorou (p_conversas). Sem p_conversas, é o plantão de sempre.
create or replace function public.atlas_avisar_particular(p_empresa uuid, p_canal uuid, p_usuario uuid, p_conversas uuid[]) returns integer
language plpgsql security definer set search_path to '' as $function$
declare n int;
begin
  with novas as (
    select w.usuario_id, w.telefone as para, c.id as conversa, m.id as mensagem, m.texto, m.tipo, m.media_url, m.mime_type, m.payload,
      row_number() over (order by m.created_at, m.id) as ordem, -- mantém a ordem em que o cliente escreveu
      '*' || replace(coalesce(nullif(c.contato_nome, ''), c.telefone), '*', '') || '* (' || c.telefone || ') ' as quem,
      case when m.media_url is null or m.texto like '%Figurinha' then 'text' when m.mime_type in ('image/jpeg', 'image/png') then 'image' when m.mime_type = 'video/mp4' then 'video'
        when m.mime_type like 'audio/%' then 'audio' else 'document' end as envio
    from public.whatsapp_pessoas w
    join public.usuarios u on u.id = w.usuario_id and u.empresa_id = p_empresa
    join public.atendimento_conversas c on c.empresa_id = p_empresa and c.whatsapp_canal_id = p_canal and c.responsavel_id = u.id and c.status <> 'finalizado' and c.whatsapp_chat_tipo is distinct from 'grupo' and not public.atlas_mesmo_telefone(c.telefone, w.telefone)
    join public.atendimento_mensagens m on m.conversa_id = c.id and m.direcao = 'entrada' and m.tipo not in ('reacao', 'sistema') and m.created_at > now() - case when p_conversas is null then interval '2 hours' else interval '24 hours' end and m.created_at > coalesce(c.ultima_saida_em, '-infinity')
    where w.usuario_id = p_usuario and w.empresa_id = p_empresa and case when p_conversas is null then w.receber_plantao else w.receber_demora and c.id = any (p_conversas) end and public.atlas_login_valido(u.id)
      and not exists (select 1 from public.whatsapp_envios e where e.atendimento_mensagem_id = m.id and e.usuario_id = u.id)
    order by m.created_at, m.id limit 20
  ), postas as (
    insert into public.whatsapp_envios (empresa_id, canal_principal_id, origem, usuario_id, telefone, tipo, texto, payload, atendimento_conversa_id, atendimento_mensagem_id, created_at)
    select p_empresa, p_canal, 'plantao', usuario_id, para, envio,
      case envio when 'audio' then '🎤 Áudio' else quem || case envio
          when 'text' then E'escreveu para a empresa:\n' || left(coalesce(texto, '[Mensagem]'), 3000) || case when tipo in ('texto', 'contato', 'localizacao') or texto like '%Figurinha' then '' else ' (abra no Atlas)' end
          when 'document' then E'enviou um arquivo:\n' || left(coalesce(texto, 'Documento'), 300)
          else case envio when 'image' then 'enviou uma foto' else 'enviou um vídeo' end || case when coalesce(texto, '') in ('', '📷 Imagem', '🎥 Vídeo') then '.' else E':\n' || left(texto, 700) end end
        || E'\n\n_Use "Responder" nesta mensagem: a resposta vai para o cliente pelo número da empresa._' end,
      case envio when 'text' then '{}'::jsonb else jsonb_build_object('mediaPath', media_url, 'mimeType', mime_type, 'fileName', coalesce(payload->>'fileName', 'arquivo'), 'ptt', envio = 'audio') end,
      conversa, mensagem, now() + ordem * 2 * interval '1 microsecond'
    from novas on conflict (atendimento_mensagem_id, usuario_id) do nothing returning atendimento_mensagem_id
  ), nomes as (
    -- Áudio não leva legenda: um texto antes diz de quem é.
    insert into public.whatsapp_envios (empresa_id, canal_principal_id, origem, usuario_id, telefone, texto, atendimento_conversa_id, created_at)
    select p_empresa, p_canal, 'plantao', usuario_id, para, quem || E'enviou um áudio, logo abaixo.\n\n_Use "Responder" no áudio ou nesta mensagem: a resposta vai para o cliente pelo número da empresa._', conversa, now() + (ordem * 2 - 1) * interval '1 microsecond'
    from novas where envio = 'audio' and mensagem in (select atendimento_mensagem_id from postas) returning 1
  ) select count(*) into n from postas;
  return n;
end $function$;
create or replace function public.atlas_plantao_avisar(p_empresa uuid, p_canal uuid, p_usuario uuid) returns integer
language sql security definer set search_path to '' as $function$ select public.atlas_avisar_particular(p_empresa, p_canal, p_usuario, null) $function$;
revoke all on function public.atlas_avisar_particular(uuid, uuid, uuid, uuid[]), public.atlas_plantao_avisar(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.atlas_avisar_particular(uuid, uuid, uuid, uuid[]), public.atlas_plantao_avisar(uuid, uuid, uuid) to service_role;

-- Responder pelo particular vale também para quem recebe por demora. O resto da função fica igual.
do $$ declare d text; x text[]; begin
  d := pg_get_functiondef('public.atlas_zap_principal(uuid,uuid,text,text,text,text,text,text)'::regprocedure);
  if position('receber_demora' in d) > 0 then return; end if;
  foreach x slice 1 in array array[
    ['w.telefone = p_telefone and w.receber_plantao;', 'w.telefone = p_telefone and (w.receber_plantao or w.receber_demora);'],
    ['p_tipo = ''reaction'' or public.atlas_atendendo_agora(p_empresa) or', 'p_tipo = ''reaction'' or (public.atlas_atendendo_agora(p_empresa) and not exists (select 1 from public.whatsapp_pessoas w join public.whatsapp_envios s on s.usuario_id = w.usuario_id where w.usuario_id = v_p.usuario_id and w.receber_demora and s.origem = ''plantao'' and s.status = ''enviado'' and s.enviado_em > now() - interval ''2 hours'')) or'],
    ['receber_chat = false, receber_plantao = false,', 'receber_chat = false, receber_plantao = false, receber_demora = false,']
  ] loop
    if (length(d) - length(replace(d, x[1], ''))) <> length(x[1]) then raise exception 'atlas_zap_principal mudou: conferir antes de aplicar'; end if;
    d := replace(d, x[1], x[2]);
  end loop;
  execute d;
end $$;

-- O aviso de quem demora também sai da fila (antes, só o de quem estava no plantão).
do $$ declare d text; a constant text := 'p.telefone = e.telefone and p.receber_plantao)'; begin
  d := pg_get_functiondef('public.atlas_envio_proximo(uuid,uuid)'::regprocedure);
  if position('receber_demora' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'atlas_envio_proximo mudou: conferir antes de aplicar'; end if;
  execute replace(d, a, 'p.telefone = e.telefone and (p.receber_plantao or p.receber_demora))');
end $$;

-- Busca dentro das mensagens, sem depender de acento nem da ordem das palavras. Quem pode ver cada conversa é conferido na API.
create or replace function public.atlas_atendimento_buscar(p_empresa uuid, p_texto text) returns table (conversa_id uuid, trecho text, quando timestamptz) language sql stable security definer set search_path = '' as $f$
  with q as (select array(select x from unnest(regexp_split_to_array(translate(lower(btrim(left(p_texto, 100))), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'), '\s+')) x where x <> '') as palavras),
  achadas as (
    select distinct on (m.conversa_id) m.conversa_id, m.texto, m.created_at, position(q.palavras[1] in translate(lower(m.texto), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc')) as onde
    from public.atendimento_mensagens m cross join q
    where m.empresa_id = p_empresa and m.texto is not null and m.tipo <> 'sistema' and cardinality(q.palavras) > 0
      and (select bool_and(position(x in translate(lower(m.texto), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc')) > 0) from unnest(q.palavras) x)
    order by m.conversa_id, m.created_at desc)
  select a.conversa_id, case when a.onde > 30 then '…' else '' end || regexp_replace(substr(a.texto, greatest(1, a.onde - 30), 120), '\s+', ' ', 'g'), a.created_at from achadas a order by a.created_at desc limit 200;
$f$;
revoke all on function public.atlas_atendimento_buscar(uuid, text) from public, anon, authenticated;
grant execute on function public.atlas_atendimento_buscar(uuid, text) to service_role;
