-- Comissões de vendedores v1 (aditiva). Nenhuma política é criada nem ativada por esta migration.
-- ROLLBACK (só se as tabelas estiverem vazias): drop table public.comercial_comissao_auditoria, public.comercial_apuracoes_comissao, public.comercial_politicas_comissao;
create table if not exists public.comercial_politicas_comissao (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  beneficiario_id uuid not null references public.comercial_beneficiarios(id),
  inicio date not null,
  fim date,
  estado text not null default 'rascunho' check (estado in ('rascunho','aprovada','encerrada')),
  base text not null check (base in ('valor_venda','margem','valor_recebido')),
  gatilho text not null check (gatilho in ('venda','recebimento')),
  modo text not null check (modo in ('faixa_total','marginal')),
  faixas jsonb not null,
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  aprovado_por uuid,
  aprovado_em timestamptz,
  check (fim is null or fim > inicio),
  check (estado <> 'aprovada' or (aprovado_por is not null and aprovado_em is not null)),
  unique (empresa_id, beneficiario_id, inicio)
);
create table if not exists public.comercial_apuracoes_comissao (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  beneficiario_id uuid not null references public.comercial_beneficiarios(id),
  competencia text not null check (competencia ~ '^\d{4}-\d{2}$'),
  seq integer not null default 1 check (seq >= 1),
  tipo text not null check (tipo in ('apuracao','complemento','estorno')),
  politica_id uuid not null references public.comercial_politicas_comissao(id),
  politica_snapshot jsonb not null,
  base_total_centavos bigint not null check (base_total_centavos >= 0),
  valor_centavos bigint not null,
  estado text not null default 'calculada' check (estado in ('calculada','aprovada','paga','cancelada')),
  conta_pagar_id uuid unique,
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  aprovado_por uuid,
  aprovado_em timestamptz,
  unique (empresa_id, beneficiario_id, competencia, seq),
  check (tipo <> 'estorno' or valor_centavos < 0),
  check (tipo = 'estorno' or valor_centavos >= 0)
);
create unique index if not exists comercial_apuracao_unica_idx on public.comercial_apuracoes_comissao (empresa_id, beneficiario_id, competencia) where tipo = 'apuracao' and estado <> 'cancelada';
create table if not exists public.comercial_comissao_auditoria (
  id bigint generated always as identity primary key,
  empresa_id uuid not null,
  entidade text not null,
  entidade_id uuid not null,
  acao text not null,
  dados jsonb,
  usuario_id uuid not null,
  em timestamptz not null default now()
);
alter table public.comercial_politicas_comissao enable row level security;
alter table public.comercial_apuracoes_comissao enable row level security;
alter table public.comercial_comissao_auditoria enable row level security;
revoke all on public.comercial_politicas_comissao, public.comercial_apuracoes_comissao, public.comercial_comissao_auditoria from anon, authenticated;
