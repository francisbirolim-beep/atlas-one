-- Prêmio por linha (vendedor) e comissão de parceiro (RT) proporcional ao recebido.
-- Só cria tabelas novas. Nada muda em vendas, recebimentos ou contas a pagar. Acesso apenas pelo servidor.
set local lock_timeout='2s';
set local statement_timeout='15s';
create table public.comercial_rt_regras (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id),
  beneficiario_id uuid not null,
  inicio date not null,
  percentual_bps integer not null check (percentual_bps between 0 and 10000),
  criado_por uuid not null references public.usuarios(id),
  criado_em timestamptz not null default now(),
  foreign key (empresa_id, beneficiario_id) references public.comercial_beneficiarios(empresa_id, id),
  unique (empresa_id, beneficiario_id, inicio)
);
create table public.comercial_premios_linha (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id),
  nome text not null check (length(trim(nome)) between 1 and 80),
  linhas uuid[] not null check (cardinality(linhas) between 1 and 200),
  beneficiario_id uuid,
  meta_centavos bigint not null check (meta_centavos > 0),
  premio_centavos bigint not null check (premio_centavos > 0),
  repete boolean not null default false,
  inicio text not null check (inicio ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  fim text check (fim ~ '^\d{4}-(0[1-9]|1[0-2])$' and fim >= inicio),
  criado_por uuid not null references public.usuarios(id),
  criado_em timestamptz not null default now(),
  foreign key (empresa_id, beneficiario_id) references public.comercial_beneficiarios(empresa_id, id)
);
create index comercial_premios_linha_empresa_idx on public.comercial_premios_linha (empresa_id, inicio);
create table public.comercial_extras_apurados (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id),
  origem text not null check (origem in ('rt', 'premio')),
  chave text not null check (length(chave) between 1 and 200),
  beneficiario_id uuid not null,
  venda_id uuid,
  recebimento_id uuid,
  premio_id uuid references public.comercial_premios_linha(id),
  competencia text not null check (competencia ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  descricao text not null check (length(descricao) between 1 and 200),
  base_centavos bigint not null check (base_centavos >= 0),
  percentual_bps integer check (percentual_bps between 0 and 10000),
  valor_centavos bigint not null check (valor_centavos > 0),
  vencimento date,
  estado text not null default 'calculada' check (estado in ('calculada', 'aprovada', 'cancelada')),
  motivo text,
  conta_pagar_id uuid unique,
  aprovado_por uuid,
  aprovado_em timestamptz,
  criado_em timestamptz not null default now(),
  foreign key (empresa_id, beneficiario_id) references public.comercial_beneficiarios(empresa_id, id),
  unique (empresa_id, origem, chave)
);
create index comercial_extras_estado_idx on public.comercial_extras_apurados (empresa_id, estado, criado_em desc);
alter table public.comercial_rt_regras enable row level security;
alter table public.comercial_premios_linha enable row level security;
alter table public.comercial_extras_apurados enable row level security;
revoke all on public.comercial_rt_regras, public.comercial_premios_linha, public.comercial_extras_apurados from public, anon, authenticated, service_role;
grant select, insert, update on public.comercial_rt_regras, public.comercial_premios_linha, public.comercial_extras_apurados to service_role;
