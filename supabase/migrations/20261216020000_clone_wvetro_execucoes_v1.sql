-- Clone W.Vetro: histórico da revisão diária (acompanhar a evolução do acerto até 100%).
-- Aditiva: só cria a tabela nova. Gravação somente pelo servidor (cron). Leitura: master e acesso_total.
-- Rollback: drop table public.clone_wvetro_execucoes;

create table if not exists public.clone_wvetro_execucoes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  origem text not null default 'diaria' check (origem in ('diaria', 'manual')),
  tipologias integer not null default 0,
  itens integer not null default 0,
  itens_perfeitos integer not null default 0,
  pecas_iguais integer not null default 0,
  pecas_total integer not null default 0,
  acerto_perfis numeric(5,1),
  acerto_vidros numeric(5,1),
  acerto_acessorios numeric(5,1),
  detalhes jsonb not null default '[]'::jsonb check (jsonb_typeof(detalhes) = 'array'),
  created_at timestamptz not null default now()
);
create index if not exists clone_wvetro_execucoes_empresa_idx on public.clone_wvetro_execucoes(empresa_id, created_at desc);

alter table public.clone_wvetro_execucoes enable row level security;
create policy clone_wvetro_execucoes_select on public.clone_wvetro_execucoes for select to authenticated
  using (empresa_id = (select private.current_empresa_id()) and ((select private.is_master_atlas()) or (select private.is_acesso_total_atlas())));
grant select on public.clone_wvetro_execucoes to authenticated;
revoke all on public.clone_wvetro_execucoes from anon;
