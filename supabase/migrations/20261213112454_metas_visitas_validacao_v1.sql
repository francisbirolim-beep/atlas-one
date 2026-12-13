create table if not exists public.metas_visitas_validacao (prospeccao_id uuid primary key, empresa_id uuid not null, status text not null check (status in ('rejeitada')), motivo text, alterado_por uuid not null, alterado_em timestamptz not null default now());
create table if not exists public.metas_visitas_validacao_hist (id uuid primary key default gen_random_uuid(), prospeccao_id uuid not null, empresa_id uuid not null, acao text not null check (acao in ('rejeitar','restaurar')), motivo text, alterado_por uuid not null, alterado_em timestamptz not null default now());
create index if not exists metas_visitas_validacao_emp_idx on public.metas_visitas_validacao (empresa_id);
alter table public.metas_visitas_validacao enable row level security;
alter table public.metas_visitas_validacao_hist enable row level security;
revoke all on public.metas_visitas_validacao, public.metas_visitas_validacao_hist from anon, authenticated