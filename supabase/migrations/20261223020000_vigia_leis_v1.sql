-- Vigia de leis (tributário e RH): publicações oficiais encontradas e o andamento com o contador ou advogado.
-- Tabelas novas, não destrutivas. Acesso só pelas rotas do servidor; RLS ligada sem políticas.
create table if not exists public.vigia_alertas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  chave text not null,
  fonte text not null,
  titulo text not null,
  url text not null,
  resumo text,
  publicado_em date,
  areas text[] not null default '{}',
  regimes text[] not null default '{}',
  nivel text not null default 'info' check (nivel in ('info', 'atencao', 'urgente')),
  situacao text not null default 'novo' check (situacao in ('novo', 'levado', 'validado', 'descartado')),
  anotacao text,
  atualizado_por_id uuid,
  atualizado_por_nome text,
  atualizado_em timestamptz,
  created_at timestamptz not null default now(),
  unique (empresa_id, chave)
);
create index if not exists vigia_alertas_empresa_data_idx on public.vigia_alertas (empresa_id, publicado_em desc);
create table if not exists public.vigia_rodadas (
  id uuid primary key default gen_random_uuid(),
  data date not null unique,
  fontes jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.vigia_alertas enable row level security;
alter table public.vigia_rodadas enable row level security;
revoke all on public.vigia_alertas from anon, authenticated;
revoke all on public.vigia_rodadas from anon, authenticated;
