-- Login exclusivo do Atlas Ponto: a pessoa entra só para bater o ponto.
-- O papel atlas_ponto não recebe nenhuma permissão no banco. Todo acesso passa pelas rotas do ponto no servidor.
-- Quem usa este login não tem linha em public.usuarios; por isso as demais rotas do Atlas o recusam.
-- Nenhum usuário atual é alterado.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'atlas_ponto') then
    create role atlas_ponto nologin noinherit;
  end if;
end $$;
grant atlas_ponto to authenticator;

create table if not exists public.atlas_ponto_logins (
  usuario_id uuid primary key,
  empresa_id uuid not null references public.empresas(id) on delete restrict,
  rh_pessoa_id uuid not null references public.rh_pessoas(id) on delete restrict,
  login text not null check (login ~ '^[a-z0-9][a-z0-9._-]{2,39}$'),
  email text not null,
  ativo boolean not null default true,
  criado_por_id uuid,
  criado_por_nome text,
  created_at timestamptz not null default now(),
  desativado_em timestamptz
);
create unique index if not exists atlas_ponto_logins_login_uq on public.atlas_ponto_logins (login) where ativo;
create unique index if not exists atlas_ponto_logins_pessoa_uq on public.atlas_ponto_logins (empresa_id, rh_pessoa_id) where ativo;
alter table public.atlas_ponto_logins enable row level security;
revoke all on public.atlas_ponto_logins from public, anon, authenticated, service_role;
grant select, insert, update on public.atlas_ponto_logins to service_role;

-- Trava: se o papel do ponto alcançar qualquer tabela ou função do Atlas, a migration não passa.
do $$ declare v text; begin
  select string_agg(c.oid::regclass::text, ', ') into v from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'storage', 'private') and c.relkind in ('r', 'p', 'v', 'm') and has_table_privilege('atlas_ponto', c.oid, 'select, insert, update, delete');
  if v is not null then raise exception 'atlas_ponto alcança tabelas: %', v; end if;
  select string_agg(p.oid::regprocedure::text, ', ') into v from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('atlas_ponto', p.oid, 'execute');
  if v is not null then raise exception 'atlas_ponto alcança funções: %', v; end if;
end $$;
