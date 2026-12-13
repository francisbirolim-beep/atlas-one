alter table public.orcamentos add column if not exists vendedor_id uuid;
create index if not exists orcamentos_vendedor_meta_idx on public.orcamentos (empresa_id, vendedor_id) where vendedor_id is not null;
create table if not exists public.metas_orcamentos_vendedor_hist (id uuid primary key default gen_random_uuid(), orcamento_id uuid not null, empresa_id uuid not null, vendedor_anterior uuid, vendedor_novo uuid, alterado_por uuid not null, alterado_em timestamptz not null default now());
create index if not exists metas_orcamentos_vendedor_hist_idx on public.metas_orcamentos_vendedor_hist (orcamento_id, alterado_em);
alter table public.metas_orcamentos_vendedor_hist enable row level security;
revoke all on public.metas_orcamentos_vendedor_hist from anon, authenticated