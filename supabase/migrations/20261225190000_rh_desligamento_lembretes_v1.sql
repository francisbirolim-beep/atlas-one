-- RH: cartão alimentação, desligamento com data e ligação do login do Atlas com o cadastro do funcionário.
-- Atlas Ponto: lembrete no celular na hora de bater o ponto.
-- Só acrescenta colunas vazias e tabelas novas. Não altera dados existentes. Acesso só pelas rotas do servidor.
alter table public.rh_pessoas
  add column if not exists cartao_alimentacao numeric check (cartao_alimentacao is null or cartao_alimentacao >= 0),
  add column if not exists usuario_id uuid references public.usuarios(id) on delete set null,
  add column if not exists data_desligamento date,
  add column if not exists motivo_desligamento text check (motivo_desligamento is null or char_length(motivo_desligamento) <= 300),
  add column if not exists desligado_por_nome text;
create unique index if not exists rh_pessoas_usuario_uq on public.rh_pessoas (usuario_id) where usuario_id is not null;

-- Logins que o Master marcou como "não é funcionário" (contas da empresa, do dono), para o aviso não insistir.
create table if not exists public.rh_logins_ignorados (
  usuario_id uuid primary key references public.usuarios(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  criado_por_nome text,
  created_at timestamptz not null default now()
);

-- Celulares que pediram o lembrete. usuario_id pode ser login só do ponto, que não existe em usuarios.
create table if not exists public.rh_ponto_aparelhos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  usuario_id uuid not null,
  endpoint text not null unique check (char_length(endpoint) <= 1000),
  p256dh text not null,
  auth text not null,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rh_ponto_aparelhos_usuario_idx on public.rh_ponto_aparelhos (empresa_id, usuario_id) where ativo;

-- Um registro por lembrete: impede mandar duas vezes o mesmo.
create table if not exists public.rh_ponto_lembretes (
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  rh_pessoa_id uuid not null references public.rh_pessoas(id) on delete cascade,
  data date not null,
  indice smallint not null check (indice between 0 and 9),
  etapa text not null check (etapa in ('antes', 'depois')),
  created_at timestamptz not null default now(),
  primary key (rh_pessoa_id, data, indice, etapa)
);

-- Par de chaves dos avisos do ponto, criado pelo próprio servidor no primeiro uso.
create table if not exists public.rh_ponto_chave_aviso (
  id boolean primary key default true check (id),
  publica text not null,
  privada text not null,
  created_at timestamptz not null default now()
);

alter table public.rh_logins_ignorados enable row level security;
alter table public.rh_ponto_aparelhos enable row level security;
alter table public.rh_ponto_lembretes enable row level security;
alter table public.rh_ponto_chave_aviso enable row level security;
revoke all on public.rh_logins_ignorados, public.rh_ponto_aparelhos, public.rh_ponto_lembretes, public.rh_ponto_chave_aviso from public, anon, authenticated;
grant select, insert, update, delete on public.rh_logins_ignorados to service_role;
grant select, insert, update on public.rh_ponto_aparelhos to service_role;
grant select, insert, update, delete on public.rh_ponto_lembretes to service_role;
grant select, insert on public.rh_ponto_chave_aviso to service_role;
