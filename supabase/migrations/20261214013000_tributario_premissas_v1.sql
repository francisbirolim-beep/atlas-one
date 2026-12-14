-- Setor Tributário (fase 1): premissas editáveis por empresa. Tabela nova, não destrutiva.
-- Acesso somente pelo servidor (service role) via /api/tributario/premissas; RLS ligada sem policies.
create table if not exists public.tributario_premissas (
  empresa_id uuid primary key,
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);
alter table public.tributario_premissas enable row level security;
revoke all on public.tributario_premissas from anon, authenticated;
