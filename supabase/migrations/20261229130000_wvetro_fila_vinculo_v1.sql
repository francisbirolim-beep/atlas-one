-- Orçamentos do W.Vetro que ainda não têm card no Atlas. A sincronização para de criar card sozinha: o orçamento espera aqui
-- até alguém vincular a um card, criar um card ou dispensar. Não mexe em nenhum card existente.
-- Volta: ligar "criar card sozinho" na tela, ou voltar o deployment; a tabela pode ficar.
create table if not exists public.wvetro_orcamentos_fila (
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  numero text not null check (char_length(numero) between 1 and 40),
  cliente_nome text,
  cliente_telefone text,
  cidade text,
  valor numeric,
  itens integer not null default 0,
  data_referencia date,
  vendedor text,
  situacao_wvetro text,
  fonte text not null default 'orcamento' check (fonte in ('orcamento', 'pedido')),
  estado text not null default 'aberto' check (estado in ('aberto', 'vinculado', 'dispensado')),
  assumido_por_id uuid references public.usuarios(id) on delete set null,
  assumido_por_nome text,
  assumido_em timestamptz,
  orcamento_id uuid references public.orcamentos(id) on delete set null,
  motivo text check (motivo is null or char_length(motivo) <= 300),
  resolvido_por_id uuid references public.usuarios(id) on delete set null,
  resolvido_por_nome text,
  resolvido_em timestamptz,
  avisado_em timestamptz,
  historico jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (empresa_id, numero)
);
create index if not exists wvetro_orcamentos_fila_abertos_idx on public.wvetro_orcamentos_fila (empresa_id, created_at desc) where estado = 'aberto';
alter table public.wvetro_orcamentos_fila enable row level security;
revoke all on public.wvetro_orcamentos_fila from public, anon, authenticated;
grant select, insert, update on public.wvetro_orcamentos_fila to service_role;
