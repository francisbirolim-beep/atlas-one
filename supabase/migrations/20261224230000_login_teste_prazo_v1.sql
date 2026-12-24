-- Login de teste com prazo. Quem não tem linha em usuarios_teste não muda em nada.
-- Vencido o prazo, o banco recusa tudo na hora, mesmo com a sessão ainda aberta. Nenhum dado é apagado.
set local lock_timeout = '5s';

create table if not exists public.usuarios_teste (
  usuario_id uuid primary key references auth.users(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  expira_em timestamptz not null,
  apps text[] not null check (cardinality(apps) > 0 and apps <@ array['ponto', 'chat', 'sistema']),
  encerrado_em timestamptz,
  convertido_em timestamptz,
  criado_por_id uuid,
  atualizado_por_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists usuarios_teste_empresa_idx on public.usuarios_teste (empresa_id);
alter table public.usuarios_teste enable row level security;
revoke all on public.usuarios_teste from public, anon, authenticated;
grant select, insert, update on public.usuarios_teste to service_role;

-- true para quem não é teste. Para teste: só dentro do prazo e, sem o Atlas Sistema, só nas tabelas do chat da equipe.
create or replace function private.teste_libera(p_tabela text) returns boolean
language sql stable security definer set search_path to '' as $function$
  select coalesce((
    select t.convertido_em is not null or (
      t.encerrado_em is null and t.expira_em > now() and (
        'sistema' = any(t.apps)
        or p_tabela = 'usuario_proprio'
        or ('chat' = any(t.apps) and p_tabela = any(array[
          'usuarios', 'chat_conversas', 'chat_participantes', 'chat_mensagens', 'chat_mensagem_reacoes',
          'notificacoes', 'notificacao_preferencias', 'notificacao_push_assinaturas']))
      )
    )
    from public.usuarios_teste t where t.usuario_id = (select auth.uid())
  ), true)
$function$;
revoke all on function private.teste_libera(text) from public;
grant execute on function private.teste_libera(text) to anon, authenticated, service_role;

-- Regra restritiva: só tira acesso, nunca dá. Vale também para tempo real e consultas encadeadas.
do $$ declare r record; begin
  for r in
    select c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relrowsecurity
      and exists (select 1 from pg_policy p where p.polrelid = c.oid and p.polpermissive)
    order by c.relname
  loop
    execute format('drop policy if exists teste_prazo on public.%I', r.relname);
    if r.relname = 'usuarios' then
      execute 'create policy teste_prazo on public.usuarios as restrictive for all to authenticated using ((select private.teste_libera(''usuarios'')) or (id = (select auth.uid()) and (select private.teste_libera(''usuario_proprio''))))';
    else
      execute format('create policy teste_prazo on public.%I as restrictive for all to authenticated using ((select private.teste_libera(%L)))', r.relname, r.relname);
    end if;
  end loop;
end $$;

drop policy if exists teste_prazo on storage.objects;
create policy teste_prazo on storage.objects as restrictive for all to authenticated
using ((select private.teste_libera('storage.objects')) or (bucket_id = 'chat-anexos' and (select private.teste_libera('chat_mensagens'))));

-- Conferência no começo de cada pedido à API do banco: alcança também as funções, que não passam pelas regras de tabela.
create or replace function public.atlas_conferir_acesso() returns void
language plpgsql stable security definer set search_path to '' as $function$
declare v_claims jsonb; v_path text; t record;
begin
  v_claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  if coalesce(v_claims->>'role', '') <> 'authenticated' then return; end if;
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
revoke all on function public.atlas_conferir_acesso() from public;
grant execute on function public.atlas_conferir_acesso() to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'public.atlas_conferir_acesso';
notify pgrst, 'reload config';
