create table if not exists public.metas_relatorios_contatos (id uuid primary key default gen_random_uuid(), empresa_id uuid not null, nome text not null, telefone text not null, ativo boolean not null default true, updated_by uuid, updated_at timestamptz not null default now());
create unique index if not exists metas_relatorios_contatos_tel_idx on public.metas_relatorios_contatos (empresa_id, telefone) where ativo;
alter table public.metas_relatorios_contatos enable row level security;
revoke all on public.metas_relatorios_contatos from anon, authenticated