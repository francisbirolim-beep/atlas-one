set local lock_timeout = '2s';
alter table public.financeiro_contas_pagar add column if not exists rh_pessoa_id uuid references public.rh_pessoas(id) on delete restrict;
create index if not exists idx_financeiro_pagar_rh on public.financeiro_contas_pagar(empresa_id,rh_pessoa_id) where rh_pessoa_id is not null;
