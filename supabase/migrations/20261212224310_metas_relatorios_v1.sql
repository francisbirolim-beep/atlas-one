create table if not exists public.metas_relatorios_config (
  empresa_id uuid primary key,
  dias_semana integer[] not null default '{1,3,5}',
  ativo boolean not null default false,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  check (dias_semana <@ array[1,2,3,4,5,6,7] and cardinality(dias_semana) >= 1)
);
create table if not exists public.metas_relatorios_destinatarios (
  empresa_id uuid not null,
  usuario_id uuid not null,
  ativo boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (empresa_id, usuario_id)
);
create table if not exists public.metas_relatorios_envios (
  chave text primary key,
  empresa_id uuid not null,
  usuario_id uuid not null,
  tipo text not null check (tipo in ('vendedor','gerencial')),
  teste boolean not null default false,
  data date not null,
  conteudo text not null,
  estado text not null default 'pendente_canal' check (estado in ('pendente_canal','enviado','falha')),
  criado_em timestamptz not null default now()
);
create index if not exists metas_relatorios_envios_emp_idx on public.metas_relatorios_envios (empresa_id, criado_em desc);
alter table public.metas_relatorios_config enable row level security;
alter table public.metas_relatorios_destinatarios enable row level security;
alter table public.metas_relatorios_envios enable row level security;
revoke all on public.metas_relatorios_config, public.metas_relatorios_destinatarios, public.metas_relatorios_envios from anon, authenticated;
