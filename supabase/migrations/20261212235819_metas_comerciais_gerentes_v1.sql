create table if not exists public.metas_comerciais_gerentes (
  empresa_id uuid not null,
  usuario_id uuid not null,
  ativo boolean not null default true,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (empresa_id, usuario_id)
);
alter table public.metas_comerciais_gerentes enable row level security;
revoke all on public.metas_comerciais_gerentes from anon, authenticated;