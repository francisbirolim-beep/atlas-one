-- Relatórios em áudio com voz natural: fila de geração e registro de gasto por empresa. Tabela nova, vazia.
-- Acesso só pelas rotas do servidor: RLS ligada, sem políticas.
create table if not exists public.audios_voz (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  usuario_id uuid references public.usuarios(id) on delete cascade,
  canal_envio_id uuid not null references public.whatsapp_canais_envio(id) on delete cascade,
  telefone text not null check (telefone ~ '^55[1-9][0-9]{9,10}$'),
  legenda text not null default '' check (char_length(legenda) <= 500),
  roteiro text not null check (char_length(roteiro) between 1 and 5000),
  modelo text not null,
  voz text not null,
  instrucoes text check (char_length(instrucoes) <= 1000),
  status text not null default 'pendente' check (status in ('pendente', 'gerando', 'pronto', 'erro')),
  tentar_em timestamptz not null default now(),
  iniciado_em timestamptz,
  custo_usd numeric(10, 6) not null default 0 check (custo_usd >= 0),
  segundos numeric(8, 1),
  media_path text,
  erro text,
  created_at timestamptz not null default now()
);
create index if not exists audios_voz_fila_idx on public.audios_voz (tentar_em) where status in ('pendente', 'gerando');
create index if not exists audios_voz_gasto_idx on public.audios_voz (empresa_id, iniciado_em);
alter table public.audios_voz enable row level security;
revoke all on public.audios_voz from public, anon, authenticated;
grant select, insert, update, delete on public.audios_voz to service_role;
