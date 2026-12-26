-- Atendimento: rodízio, encerramento automático, avaliação do cliente e regras editáveis. Tudo novo, vazio e desligado.
-- Acesso só pelas rotas do servidor: RLS ligada, sem políticas.
create table if not exists public.atendimento_automatico (
  empresa_id uuid primary key references public.empresas(id) on delete cascade,
  rodizio_ativo boolean not null default false,
  rodizio_usuarios uuid[] not null default '{}' check (cardinality(rodizio_usuarios) <= 50),
  rodizio_ultimo uuid,
  rodizio_desde timestamptz,
  encerrar_ativo boolean not null default false,
  encerrar_horas integer not null default 48 check (encerrar_horas between 4 and 720),
  encerrar_mensagem text check (char_length(encerrar_mensagem) <= 1000),
  encerrar_desde timestamptz,
  avaliacao_ativa boolean not null default false,
  avaliacao_mensagem text check (char_length(avaliacao_mensagem) <= 1000),
  avaliacao_desde timestamptz,
  atualizado_por uuid,
  updated_at timestamptz not null default now()
);
create table if not exists public.atendimento_regras_automaticas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 2 and 80),
  ativo boolean not null default false,
  condicoes jsonb not null check (jsonb_typeof(condicoes) = 'object'),
  acoes jsonb not null check (jsonb_typeof(acoes) = 'array' and jsonb_array_length(acoes) between 1 and 6),
  desde timestamptz,
  criado_por uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists atendimento_regras_automaticas_empresa_idx on public.atendimento_regras_automaticas (empresa_id, created_at);
-- Cada regra age uma vez por dia em cada conversa.
create table if not exists public.atendimento_regras_feitas (
  regra_id uuid not null references public.atendimento_regras_automaticas(id) on delete cascade,
  conversa_id uuid not null references public.atendimento_conversas(id) on delete cascade,
  dia date not null,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (regra_id, conversa_id, dia)
);
create table if not exists public.atendimento_avaliacoes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  conversa_id uuid not null references public.atendimento_conversas(id) on delete cascade,
  usuario_id uuid,
  nota smallint check (nota between 1 and 5),
  pedida_em timestamptz not null default now(),
  respondida_em timestamptz,
  encerrada boolean not null default false
);
create index if not exists atendimento_avaliacoes_empresa_idx on public.atendimento_avaliacoes (empresa_id, pedida_em desc);
create index if not exists atendimento_avaliacoes_conversa_idx on public.atendimento_avaliacoes (conversa_id, pedida_em desc);
alter table public.atendimento_automatico enable row level security;
alter table public.atendimento_regras_automaticas enable row level security;
alter table public.atendimento_regras_feitas enable row level security;
alter table public.atendimento_avaliacoes enable row level security;
revoke all on public.atendimento_automatico, public.atendimento_regras_automaticas, public.atendimento_regras_feitas, public.atendimento_avaliacoes from public, anon, authenticated;
grant select, insert, update, delete on public.atendimento_automatico, public.atendimento_regras_automaticas, public.atendimento_regras_feitas, public.atendimento_avaliacoes to service_role;
