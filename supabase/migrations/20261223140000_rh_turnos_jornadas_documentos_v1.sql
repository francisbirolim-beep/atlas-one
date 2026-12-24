-- RH: turnos da empresa, horário do colaborador com data de início e documentos (contrato, aditivo).
-- Só tabelas novas e um bucket privado. Não altera rh_pessoas nem dados existentes.
-- Acesso só pelas rotas do servidor; RLS ligada sem políticas.
create table if not exists public.rh_turnos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (char_length(trim(nome)) between 2 and 80),
  dias jsonb not null check (jsonb_typeof(dias) = 'array' and jsonb_array_length(dias) = 7),
  tolerancia_min integer not null default 5 check (tolerancia_min between 0 and 15),
  ativo boolean not null default true,
  criado_por_id uuid,
  criado_por_nome text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists rh_turnos_empresa_nome_uq on public.rh_turnos (empresa_id, lower(nome)) where ativo;

-- Cada mudança de horário é um registro novo. Os dias ficam copiados aqui: mudar o turno depois não altera o passado.
create table if not exists public.rh_jornadas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  rh_pessoa_id uuid not null references public.rh_pessoas(id) on delete restrict,
  vigente_desde date not null,
  turno_id uuid references public.rh_turnos(id) on delete set null,
  turno_nome text,
  dias jsonb not null check (jsonb_typeof(dias) = 'array' and jsonb_array_length(dias) = 7),
  tolerancia_min integer not null default 5 check (tolerancia_min between 0 and 15),
  motivo text check (motivo is null or char_length(motivo) <= 300),
  criado_por_id uuid,
  criado_por_nome text,
  created_at timestamptz not null default now(),
  cancelada_em timestamptz,
  cancelada_por_id uuid,
  cancelada_por_nome text
);
create unique index if not exists rh_jornadas_pessoa_data_uq on public.rh_jornadas (empresa_id, rh_pessoa_id, vigente_desde) where cancelada_em is null;

create table if not exists public.rh_documentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  rh_pessoa_id uuid not null references public.rh_pessoas(id) on delete restrict,
  tipo text not null check (tipo in ('contrato', 'aditivo', 'outro')),
  titulo text not null check (char_length(trim(titulo)) between 2 and 160),
  data_documento date,
  observacoes text check (observacoes is null or char_length(observacoes) <= 1000),
  arquivo_path text not null unique,
  arquivo_nome text,
  criado_por_id uuid,
  criado_por_nome text,
  created_at timestamptz not null default now(),
  removido_em timestamptz,
  removido_por_id uuid,
  removido_por_nome text
);
create index if not exists rh_documentos_pessoa_idx on public.rh_documentos (empresa_id, rh_pessoa_id, created_at desc);

alter table public.rh_turnos enable row level security;
alter table public.rh_jornadas enable row level security;
alter table public.rh_documentos enable row level security;
revoke all on public.rh_turnos from public, anon, authenticated;
revoke all on public.rh_jornadas from public, anon, authenticated;
revoke all on public.rh_documentos from public, anon, authenticated;
grant select, insert, update on public.rh_turnos to service_role;
grant select, insert, update on public.rh_jornadas to service_role;
grant select, insert, update on public.rh_documentos to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rh-documentos', 'rh-documentos', false, 20971520, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
