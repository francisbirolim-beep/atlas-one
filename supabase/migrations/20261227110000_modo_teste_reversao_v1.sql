-- Modo teste: tudo que um login marcado como "de teste" grava é anotado (antes e depois) e pode ser desfeito inteiro.
-- Quem não está marcado não muda em nada: os gatilhos só disparam quando o pedido é de um login de teste.
set local lock_timeout = '5s';

create table if not exists public.modo_teste_usuarios (
  usuario_id uuid primary key references public.usuarios(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  marcado_por uuid,
  created_at timestamptz not null default now()
);
create table if not exists public.modo_teste_sessoes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null,
  empresa_id uuid not null,
  iniciada_em timestamptz not null default now(),
  revertida_em timestamptz,
  revertida_por uuid,
  resultado jsonb
);
create unique index if not exists modo_teste_sessao_aberta_idx on public.modo_teste_sessoes (usuario_id) where revertida_em is null;
create table if not exists public.modo_teste_alteracoes (
  id bigint generated always as identity primary key,
  sessao_id uuid not null references public.modo_teste_sessoes(id) on delete cascade,
  tabela text not null,
  acao text not null check (acao in ('INSERT', 'UPDATE', 'DELETE', 'OUTROS')),
  chave jsonb not null,
  antes jsonb,
  depois jsonb,
  criado_em timestamptz not null default clock_timestamp()
);
create index if not exists modo_teste_alteracoes_idx on public.modo_teste_alteracoes (sessao_id, tabela, chave);

alter table public.modo_teste_usuarios enable row level security;
alter table public.modo_teste_sessoes enable row level security;
alter table public.modo_teste_alteracoes enable row level security;
revoke all on public.modo_teste_usuarios, public.modo_teste_sessoes, public.modo_teste_alteracoes from public, anon, authenticated;
grant select, insert, delete on public.modo_teste_usuarios to service_role;
grant select on public.modo_teste_sessoes, public.modo_teste_alteracoes to service_role;

-- Começo de cada pedido: além do prazo do login de teste (igual a antes), avisa o banco quando quem pede está em modo teste.
create or replace function public.atlas_conferir_acesso() returns void
language plpgsql volatile security definer set search_path to '' as $function$
declare v_claims jsonb; v_path text; t record; v_papel text; v_quem text;
begin
  v_claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  v_papel := coalesce(v_claims->>'role', '');
  if v_papel = 'authenticated' then v_quem := v_claims->>'sub';
  elsif v_papel = 'service_role' then v_quem := nullif(current_setting('request.headers', true), '')::jsonb->>'x-atlas-usuario';
  end if;
  if v_quem ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and exists (select 1 from public.modo_teste_usuarios m where m.usuario_id = v_quem::uuid) then
    perform set_config('atlas.modo_teste', v_quem, true);
  end if;

  if v_papel <> 'authenticated' then return; end if;
  select x.expira_em, x.apps, x.encerrado_em into t from public.usuarios_teste x
    where x.usuario_id = (v_claims->>'sub')::uuid and x.convertido_em is null;
  if not found then return; end if;
  if t.encerrado_em is not null or t.expira_em <= now() then
    raise sqlstate 'PT403' using message = 'TESTE_ENCERRADO', detail = 'O período de teste acabou.';
  end if;
  v_path := coalesce(current_setting('request.path', true), '');
  if v_path like '%/rpc/%' and not ('sistema' = any(t.apps))
     and not ('chat' = any(t.apps) and v_path ~ '/rpc/atlas_chat_(criar_conversa|enviar_mensagem|listar_mensagens)$') then
    raise sqlstate 'PT403' using message = 'TESTE_SEM_ACESSO', detail = 'Este teste não inclui o Atlas Sistema.';
  end if;
end $function$;

-- Anota cada linha criada, alterada ou excluída. Os argumentos do gatilho são as colunas da chave primária.
create or replace function private.modo_teste_gravar() returns trigger
language plpgsql security definer set search_path to '' as $function$
declare v_quem uuid := current_setting('atlas.modo_teste', true)::uuid; v_sessao uuid; v_guardada text; a jsonb; d jsonb; v_chave jsonb;
begin
  if tg_op <> 'INSERT' then a := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then d := to_jsonb(new); end if;
  if tg_op = 'UPDATE' and a = d then return null; end if;

  -- A sessão fica presa até o fim deste pedido: uma reversão ao mesmo tempo espera por ele.
  v_guardada := nullif(current_setting('atlas.modo_teste_sessao', true), '');
  if v_guardada is not null then v_sessao := v_guardada::uuid;
  else
    for i in 1..3 loop
      select s.id into v_sessao from public.modo_teste_sessoes s where s.usuario_id = v_quem and s.revertida_em is null for share;
      exit when v_sessao is not null;
      insert into public.modo_teste_sessoes (usuario_id, empresa_id)
        select m.usuario_id, m.empresa_id from public.modo_teste_usuarios m where m.usuario_id = v_quem
        on conflict do nothing;
    end loop;
    if v_sessao is null then raise exception 'MODO_TESTE_SEM_SESSAO: o teste não foi gravado porque não seria possível desfazer.'; end if;
    perform set_config('atlas.modo_teste_sessao', v_sessao::text, true);
  end if;

  select jsonb_object_agg(k, coalesce(d, a)->k) into v_chave from unnest(tg_argv) k;
  insert into public.modo_teste_alteracoes (sessao_id, tabela, acao, chave, antes, depois) values (v_sessao, tg_table_name, tg_op, v_chave, a, d);
  return null;
end $function$;
revoke all on function private.modo_teste_gravar() from public;

-- Nada sai para fora: o WhatsApp do teste entra na fila já parado e o aviso não toca no celular de ninguém.
create or replace function private.modo_teste_nao_enviar() returns trigger
language plpgsql set search_path to '' as $function$
begin
  if tg_table_name = 'notificacoes' then new.push_status := 'ignorado';
  elsif new.status = 'pendente' then
    new.status := 'erro';
    new.erro := 'Modo teste: mensagem não enviada.';
  end if;
  return new;
end $function$;
revoke all on function private.modo_teste_nao_enviar() from public;

do $$ declare t text; begin
  foreach t in array array['atendimento_fila_saida', 'whatsapp_envios', 'notificacoes'] loop
    execute format('drop trigger if exists zz_modo_teste_nao_enviar on public.%I', t);
    execute format('create trigger zz_modo_teste_nao_enviar before insert or update on public.%I for each row when (nullif(current_setting(''atlas.modo_teste'', true), '''') is not null) execute function private.modo_teste_nao_enviar()', t);
  end loop;
end $$;

-- Liga a anotação em toda tabela que ainda não tem. O nome começa com 00 para rodar antes dos outros gatilhos.
-- Ficam de fora: o próprio modo teste, o histórico de alterações (que nunca é apagado), cópias de segurança e aparelhos que recebem aviso.
create or replace function public.modo_teste_cobrir_tabelas() returns integer
language plpgsql security definer set search_path to '' as $function$
declare r record; n integer := 0;
begin
  for r in
    select c.relname, (select string_agg(quote_literal(a.attname), ', ' order by a.attnum) from pg_catalog.pg_attribute a where a.attrelid = c.oid and a.attnum = any(i.indkey)) as chave
    from pg_catalog.pg_class c join pg_catalog.pg_index i on i.indrelid = c.oid and i.indisprimary
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      and c.relname not like 'modo\_teste\_%' and c.relname !~ 'backup'
      and c.relname <> all (array['atlas_auditoria', 'usuarios_teste', 'atlas_sessoes_atividade', 'notificacao_push_assinaturas', 'notificacao_preferencias', 'rh_ponto_aparelhos'])
      and not exists (select 1 from pg_catalog.pg_trigger t where t.tgrelid = c.oid and t.tgname = '00_modo_teste')
    order by c.relname
  loop
    execute format('create trigger "00_modo_teste" after insert or update or delete on public.%I for each row when (nullif(current_setting(''atlas.modo_teste'', true), '''') is not null) execute function private.modo_teste_gravar(%s)', r.relname, r.chave);
    n := n + 1;
  end loop;
  return n;
end $function$;
select public.modo_teste_cobrir_tabelas();

-- Para a faixa na tela: o login aberto está em modo teste?
create or replace function public.modo_teste_ativo() returns boolean
language sql stable security definer set search_path to '' as $function$
  select exists (select 1 from public.modo_teste_usuarios m where m.usuario_id = (select auth.uid()))
$function$;

-- Condição "mesma chave" de uma tabela, usando o índice da chave primária. $1 é o json da chave.
create or replace function private.modo_teste_onde(p_tabela text) returns text
language sql stable set search_path to '' as $function$
  select string_agg(format('t.%1$I = (jsonb_populate_record(null::public.%2$I, $1)).%1$I', a.attname, p_tabela), ' and ' order by a.attnum)
  from pg_catalog.pg_index i join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
  where i.indisprimary and i.indrelid = format('public.%I', p_tabela)::regclass
$function$;

-- O que OUTRAS pessoas gravaram em cima do que o teste criou (ex.: a aprovação do ponto do funcionário de teste).
-- apagar = false: o registro já existia antes do teste e só foi ligado a ele; precisa ser resolvido à mão.
create or replace function private.modo_teste_dependentes(p_sessao uuid) returns table (tabela text, chave jsonb, linha jsonb, apagar boolean)
language plpgsql security definer set search_path to '' as $function$
#variable_conflict use_column
declare r record; v_inicio timestamptz; v_nivel integer := 0; v_novos integer; v_linha jsonb; v_soma integer;
begin
  select s.iniciada_em into v_inicio from public.modo_teste_sessoes s where s.id = p_sessao;
  create temp table if not exists mt_alvo (tabela text, chave jsonb, linha jsonb, nivel integer, apagar boolean, primary key (tabela, chave)) on commit drop;
  truncate pg_temp.mt_alvo;
  insert into pg_temp.mt_alvo
    select distinct on (x.tabela, x.chave) x.tabela, x.chave, x.depois, 0, true
    from public.modo_teste_alteracoes x where x.sessao_id = p_sessao and x.acao = 'INSERT'
      and not exists (select 1 from public.modo_teste_alteracoes y where y.sessao_id = p_sessao and y.tabela = x.tabela and y.chave = x.chave and y.id < x.id)
    order by x.tabela, x.chave, x.id;
  loop
    v_novos := 0;
    for r in
      select f.oid, cf.relname as filho, cp.relname as pai,
        (select string_agg(format('d.%I = p.%I', ac.attname, ap.attname), ' and ')
           from unnest(f.conkey, f.confkey) k(c, p)
           join pg_catalog.pg_attribute ac on ac.attrelid = f.conrelid and ac.attnum = k.c
           join pg_catalog.pg_attribute ap on ap.attrelid = f.confrelid and ap.attnum = k.p) as ligacao,
        (select bool_and(ac.attnotnull) from pg_catalog.pg_attribute ac where ac.attrelid = f.conrelid and ac.attnum = any(f.conkey)) as obrigatoria,
        (select string_agg(format('%L, d.%I', a.attname, a.attname), ', ') from pg_catalog.pg_index i join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = f.conrelid and i.indisprimary) as chave
      from pg_catalog.pg_constraint f join pg_catalog.pg_class cf on cf.oid = f.conrelid join pg_catalog.pg_class cp on cp.oid = f.confrelid
      where f.contype = 'f' and cf.relnamespace = 'public'::regnamespace and cp.relnamespace = 'public'::regnamespace
        and cf.relname not like 'modo\_teste\_%' and cp.relname in (select m.tabela from pg_temp.mt_alvo m where m.nivel = v_nivel)
    loop
      continue when r.chave is null;
      execute format($q$
        insert into pg_temp.mt_alvo (tabela, chave, linha, nivel, apagar)
        select %1$L, jsonb_build_object(%2$s), to_jsonb(d), $1 + 1,
          %3$L::boolean or coalesce(nullif(coalesce(to_jsonb(d)->>'created_at', to_jsonb(d)->>'criado_em'), '')::timestamptz >= $2, false)
        from public.%1$I d
        where exists (select 1 from pg_temp.mt_alvo m cross join lateral jsonb_populate_record(null::public.%4$I, m.linha) p where m.tabela = %4$L and m.nivel = $1 and %5$s)
          and not exists (select 1 from public.modo_teste_alteracoes x where x.sessao_id = $3 and x.tabela = %1$L and x.chave = jsonb_build_object(%2$s))
        on conflict do nothing $q$, r.filho, r.chave, r.obrigatoria, r.pai, r.ligacao) using v_nivel, v_inicio, p_sessao;
      get diagnostics v_soma = row_count;
      v_novos := v_novos + v_soma;
    end loop;
    exit when v_novos = 0;
    v_nivel := v_nivel + 1;
  end loop;
  return query select m.tabela, m.chave, m.linha, m.apagar from pg_temp.mt_alvo m where m.nivel > 0;
end $function$;

-- Resumo para o Master conferir antes de reverter.
create or replace function public.modo_teste_previa(p_sessao uuid, p_empresa uuid) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare v jsonb;
begin
  if not exists (select 1 from public.modo_teste_sessoes s where s.id = p_sessao and s.empresa_id = p_empresa and s.revertida_em is null) then
    raise exception 'MODO_TESTE_SESSAO_INVALIDA';
  end if;
  select jsonb_build_object(
    'tabelas', coalesce((select jsonb_agg(x order by x.tabela) from (
      select p.tabela, count(*) filter (where p.acao = 'INSERT') criados, count(*) filter (where p.acao = 'UPDATE') alterados, count(*) filter (where p.acao = 'DELETE') excluidos
      from (select distinct on (a.tabela, a.chave) a.tabela, a.acao from public.modo_teste_alteracoes a where a.sessao_id = p_sessao order by a.tabela, a.chave, a.id) p group by p.tabela) x), '[]'),
    'outros', coalesce((select jsonb_agg(x order by x.tabela) from (select d.tabela, count(*) filter (where d.apagar) apagar, count(*) filter (where not d.apagar) presos from private.modo_teste_dependentes(p_sessao) d group by d.tabela) x), '[]')
  ) into v;
  return v;
end $function$;

-- Desfaz tudo, do fim para o começo, em uma única transação: ou volta inteiro, ou não mexe em nada.
create or replace function public.modo_teste_reverter(p_sessao uuid, p_empresa uuid, p_por uuid, p_incluir_outros boolean default false) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare
  s record; x record; r record; v_onde text; v_atual jsonb; v_sets text; v_n integer; v_conflitos jsonb := '[]'; v_arquivos jsonb; v_outros integer := 0; v_total integer := 0; c text;
  -- Saldos: se alguém de verdade movimentou o mesmo item no meio do teste, tira só a parte do teste.
  v_soma text[]; v_ruido text[] := array['updated_at', 'atualizado_em'];
begin
  if nullif(current_setting('atlas.modo_teste', true), '') is not null then raise exception 'MODO_TESTE_PROPRIO: o login de teste não reverte a si mesmo.'; end if;
  select * into s from public.modo_teste_sessoes q where q.id = p_sessao and q.empresa_id = p_empresa for update;
  if not found or s.revertida_em is not null then raise exception 'MODO_TESTE_SESSAO_INVALIDA'; end if;

  perform 1 from private.modo_teste_dependentes(p_sessao);
  if exists (select 1 from pg_temp.mt_alvo m where m.nivel > 0 and not m.apagar) then raise exception 'MODO_TESTE_PRESO: há registro real ligado ao teste.'; end if;
  if exists (select 1 from pg_temp.mt_alvo m where m.nivel > 0) and not p_incluir_outros then raise exception 'MODO_TESTE_OUTROS: outras pessoas gravaram em cima do teste.'; end if;

  -- Sem gatilhos: as anotações já têm tudo que os gatilhos fizeram na ida. A conferência das ligações é feita no fim.
  set local session_replication_role = replica;

  for x in select m.tabela, m.chave, m.linha from pg_temp.mt_alvo m where m.nivel > 0 order by m.nivel desc loop
    insert into public.modo_teste_alteracoes (sessao_id, tabela, acao, chave, antes) values (p_sessao, x.tabela, 'OUTROS', x.chave, x.linha);
    execute format('delete from public.%I t where %s', x.tabela, private.modo_teste_onde(x.tabela)) using x.chave;
    v_outros := v_outros + 1;
  end loop;

  for x in select * from public.modo_teste_alteracoes a where a.sessao_id = p_sessao and a.acao <> 'OUTROS' order by a.id desc loop
    v_total := v_total + 1;
    v_onde := private.modo_teste_onde(x.tabela);
    v_soma := case x.tabela when 'estoque_saldos' then array['quantidade', 'quantidade_reservada', 'valor_estoque'] else '{}'::text[] end;

    if x.acao = 'DELETE' then
      select string_agg(quote_ident(a.attname), ', ') into v_sets from pg_catalog.pg_attribute a
        where a.attrelid = format('public.%I', x.tabela)::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';
      execute format('insert into public.%1$I (%2$s) overriding system value select %2$s from jsonb_populate_record(null::public.%1$I, $1) on conflict do nothing', x.tabela, v_sets) using x.antes;
      get diagnostics v_n = row_count;
      if v_n = 0 then v_conflitos := v_conflitos || jsonb_build_object('tabela', x.tabela, 'chave', x.chave, 'motivo', 'já existe outro no lugar'); end if;
      continue;
    end if;

    execute format('select to_jsonb(t) from public.%I t where %s for update', x.tabela, v_onde) into v_atual using x.chave;
    continue when v_atual is null;

    if x.acao = 'INSERT' then
      if exists (select 1 from unnest(v_soma) k where v_atual->k is distinct from x.depois->k) then
        select string_agg(format('%1$I = coalesce(t.%1$I, 0) - coalesce(($2->>%2$L)::numeric, 0)', k, k), ', ') into v_sets from unnest(v_soma) k;
        execute format('update public.%I t set %s where %s', x.tabela, v_sets, v_onde) using x.chave, x.depois;
      else
        execute format('delete from public.%I t where %s', x.tabela, v_onde) using x.chave;
      end if;
      continue;
    end if;

    v_sets := null;
    for c in select a.attname from pg_catalog.pg_attribute a where a.attrelid = format('public.%I', x.tabela)::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
             and x.antes->a.attname is distinct from x.depois->a.attname loop
      if v_atual->c is not distinct from x.depois->c then
        v_sets := concat_ws(', ', v_sets, format('%1$I = (jsonb_populate_record(null::public.%2$I, $2)).%1$I', c, x.tabela));
      elsif c = any(v_soma) then
        v_sets := concat_ws(', ', v_sets, format('%1$I = coalesce(t.%1$I, 0) - (coalesce(($3->>%2$L)::numeric, 0) - coalesce(($2->>%2$L)::numeric, 0))', c, c));
      elsif c <> all(v_ruido) then
        v_conflitos := v_conflitos || jsonb_build_object('tabela', x.tabela, 'chave', x.chave, 'campo', c, 'motivo', 'alguém mudou depois do teste; ficou o valor atual');
      end if;
    end loop;
    if v_sets is not null then execute format('update public.%I t set %s where %s', x.tabela, v_sets, v_onde) using x.chave, x.antes, x.depois; end if;
  end loop;

  -- Nada pode ter ficado apontando para o que foi apagado. Se ficou, a exceção devolve tudo como estava.
  for r in
    select cf.relname as filho, cp.relname as pai,
      (select string_agg(format('d.%I = p.%I', ac.attname, ap.attname), ' and ') from unnest(f.conkey, f.confkey) k(c, p)
         join pg_catalog.pg_attribute ac on ac.attrelid = f.conrelid and ac.attnum = k.c join pg_catalog.pg_attribute ap on ap.attrelid = f.confrelid and ap.attnum = k.p) as ligacao,
      (select string_agg(format('v.%1$I = p.%1$I', ap.attname), ' and ') from pg_catalog.pg_attribute ap where ap.attrelid = f.confrelid and ap.attnum = any(f.confkey)) as igual
    from pg_catalog.pg_constraint f join pg_catalog.pg_class cf on cf.oid = f.conrelid join pg_catalog.pg_class cp on cp.oid = f.confrelid
    where f.contype = 'f' and cf.relnamespace = 'public'::regnamespace and cp.relnamespace = 'public'::regnamespace and cf.relname not like 'modo\_teste\_%'
      and cp.relname in (select m.tabela from pg_temp.mt_alvo m)
  loop
    execute format('select 1 from public.%1$I d where exists (select 1 from pg_temp.mt_alvo m cross join lateral jsonb_populate_record(null::public.%2$I, m.linha) p where m.tabela = %2$L and %3$s and not exists (select 1 from public.%2$I v where %4$s)) limit 1', r.filho, r.pai, r.ligacao, r.igual) into v_n;
    if v_n is not null then raise exception 'MODO_TESTE_LIGACAO: % ainda aponta para % do teste.', r.filho, r.pai; end if;
  end loop;
  set local session_replication_role = origin;

  -- Arquivos enviados durante o teste e citados só pelo que foi apagado (selfie do ponto, anexos). Quem remove é o servidor.
  select coalesce(jsonb_agg(distinct jsonb_build_object('bucket', o.bucket_id, 'nome', o.name)), '[]') into v_arquivos
    from pg_temp.mt_alvo m cross join lateral jsonb_each_text(m.linha) e join storage.objects o on o.name = e.value and o.created_at >= s.iniciada_em
    where length(e.value) between 5 and 1000;

  update public.modo_teste_sessoes q set revertida_em = clock_timestamp(), revertida_por = p_por,
    resultado = jsonb_build_object('desfeitos', v_total, 'outros', v_outros, 'conflitos', v_conflitos, 'arquivos', v_arquivos) where q.id = p_sessao;
  -- As anotações ficam 30 dias, para conferência.
  delete from public.modo_teste_alteracoes a using public.modo_teste_sessoes q where q.id = a.sessao_id and q.revertida_em < now() - interval '30 days';
  return (select q.resultado from public.modo_teste_sessoes q where q.id = p_sessao);
end $function$;

revoke all on function public.modo_teste_cobrir_tabelas(), public.modo_teste_ativo(), public.modo_teste_previa(uuid, uuid), public.modo_teste_reverter(uuid, uuid, uuid, boolean),
  private.modo_teste_onde(text), private.modo_teste_dependentes(uuid) from public, anon, authenticated;
grant execute on function public.modo_teste_cobrir_tabelas(), public.modo_teste_previa(uuid, uuid), public.modo_teste_reverter(uuid, uuid, uuid, boolean) to service_role;
grant execute on function public.modo_teste_ativo() to authenticated;
notify pgrst, 'reload schema';
