-- ROLLBACK (se vazias): drop table public.comercial_comissao_acessos; alter table public.obra_responsavel_comercial drop column retroativo;
create table if not exists public.comercial_comissao_acessos (
  empresa_id uuid not null,
  usuario_id uuid not null,
  consultar boolean not null default true,
  configurar boolean not null default false,
  aprovar boolean not null default false,
  concedido_por uuid not null,
  concedido_em timestamptz not null default now(),
  primary key (empresa_id, usuario_id)
);
alter table public.comercial_comissao_acessos enable row level security;
revoke all on public.comercial_comissao_acessos from anon, authenticated;
alter table public.obra_responsavel_comercial add column if not exists retroativo boolean not null default false;
