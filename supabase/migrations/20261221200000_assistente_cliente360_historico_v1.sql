-- Histórico do Assistente do Cliente 360 (regra do Francis, 21/12/2026):
-- cada usuário mantém a própria conversa por cliente; o Master vê todas e as perguntas frequentes de cada usuário.
-- Acesso só pelas rotas do servidor (service role). RLS ligado e sem políticas: nada é lido direto do navegador.
create table if not exists public.assistente_cliente360_mensagens (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  usuario_id uuid not null,
  usuario_nome text,
  cliente_id uuid not null,
  cliente_nome text,
  orcamento_id uuid,
  pergunta text not null,
  pergunta_normalizada text,
  intencao text,
  origem text not null default 'pronta' check (origem in ('pronta', 'ia', 'sem_resposta', 'bloqueada')),
  resposta jsonb,
  created_at timestamptz not null default now()
);
create index if not exists assistente_c360_msg_usuario_cliente_idx on public.assistente_cliente360_mensagens (empresa_id, usuario_id, cliente_id, created_at desc);
create index if not exists assistente_c360_msg_empresa_data_idx on public.assistente_cliente360_mensagens (empresa_id, created_at desc);
alter table public.assistente_cliente360_mensagens enable row level security;
revoke all on public.assistente_cliente360_mensagens from anon, authenticated;
