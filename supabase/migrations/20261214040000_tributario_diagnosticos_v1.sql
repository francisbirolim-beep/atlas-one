-- Setor Tributário (fase 3): histórico do diagnóstico diário. Tabela nova, não destrutiva.
-- Acesso somente pelo servidor (service role); RLS ligada sem policies.
create table if not exists public.tributario_diagnosticos (
  empresa_id uuid not null,
  data date not null,
  resultado jsonb not null default '{}'::jsonb,
  alertas jsonb not null default '[]'::jsonb,
  criado_em timestamptz not null default now(),
  primary key (empresa_id, data)
);
alter table public.tributario_diagnosticos enable row level security;
revoke all on public.tributario_diagnosticos from anon, authenticated;
