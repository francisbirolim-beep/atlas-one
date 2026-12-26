-- RH: férias, folga, feriado, atestado e falta por funcionário, com início e fim (dias inteiros).
-- Só uma tabela nova. Não altera dados existentes. Acesso só pelas rotas do servidor; RLS ligada sem políticas.
-- Nada é apagado: cancelar marca quem cancelou e quando.
create table if not exists public.rh_afastamentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  rh_pessoa_id uuid not null references public.rh_pessoas(id) on delete restrict,
  tipo text not null check (tipo in ('ferias', 'folga', 'feriado', 'atestado', 'falta')),
  inicio date not null,
  fim date not null,
  observacao text check (observacao is null or char_length(observacao) <= 300),
  -- Mesmo lote para quem foi lançado junto (férias coletivas, folga geral, feriado).
  lote_id uuid not null,
  criado_por_id uuid,
  criado_por_nome text,
  created_at timestamptz not null default now(),
  cancelado_em timestamptz,
  cancelado_por_id uuid,
  cancelado_por_nome text,
  check (fim >= inicio and fim - inicio <= 365)
);
create unique index if not exists rh_afastamentos_pessoa_inicio_uq on public.rh_afastamentos (empresa_id, rh_pessoa_id, inicio) where cancelado_em is null;
create index if not exists rh_afastamentos_periodo_idx on public.rh_afastamentos (empresa_id, fim) where cancelado_em is null;

alter table public.rh_afastamentos enable row level security;
revoke all on public.rh_afastamentos from public, anon, authenticated;
grant select, insert, update on public.rh_afastamentos to service_role;
