-- Metas comerciais v1 (aditiva). Acesso somente pelo servidor (service role); sem policies para anon/authenticated.
-- Rollback: drop table public.metas_comerciais_auditoria; drop table public.metas_comerciais_config;
create table if not exists public.metas_comerciais_config (
  empresa_id uuid not null,
  vendedor_id uuid not null,
  frequencia text not null check (frequencia in ('semanal','mensal')),
  inicio date not null,
  alvos jsonb not null,
  revisao integer not null check (revisao >= 1),
  alterado_por uuid not null,
  updated_at timestamptz not null default now(),
  primary key (empresa_id, vendedor_id, frequencia, inicio)
);
create table if not exists public.metas_comerciais_auditoria (
  id bigint generated always as identity primary key,
  empresa_id uuid not null,
  vendedor_id uuid not null,
  frequencia text not null,
  inicio date not null,
  alvos jsonb not null,
  revisao integer not null,
  alterado_por uuid not null,
  alterado_em timestamptz not null default now()
);
create index if not exists metas_comerciais_auditoria_emp_idx on public.metas_comerciais_auditoria (empresa_id, alterado_em desc);
alter table public.metas_comerciais_config enable row level security;
alter table public.metas_comerciais_auditoria enable row level security;
revoke all on public.metas_comerciais_config, public.metas_comerciais_auditoria from anon, authenticated;

-- Gravação atômica com controle de revisão e auditoria.
create or replace function public.metas_comerciais_gravar(
  p_empresa uuid, p_vendedor uuid, p_frequencia text, p_inicio date, p_alvos jsonb,
  p_revisao integer, p_revisao_esperada integer, p_usuario uuid
) returns boolean language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if p_revisao_esperada = 0 then
    insert into metas_comerciais_config(empresa_id,vendedor_id,frequencia,inicio,alvos,revisao,alterado_por)
    values (p_empresa,p_vendedor,p_frequencia,p_inicio,p_alvos,p_revisao,p_usuario)
    on conflict do nothing;
  else
    update metas_comerciais_config set alvos=p_alvos, revisao=p_revisao, alterado_por=p_usuario, updated_at=now()
    where empresa_id=p_empresa and vendedor_id=p_vendedor and frequencia=p_frequencia and inicio=p_inicio and revisao=p_revisao_esperada;
  end if;
  get diagnostics n = row_count;
  if n = 1 then
    insert into metas_comerciais_auditoria(empresa_id,vendedor_id,frequencia,inicio,alvos,revisao,alterado_por)
    values (p_empresa,p_vendedor,p_frequencia,p_inicio,p_alvos,p_revisao,p_usuario);
  end if;
  return n = 1;
end $$;
revoke all on function public.metas_comerciais_gravar(uuid,uuid,text,date,jsonb,integer,integer,uuid) from public, anon, authenticated;
grant execute on function public.metas_comerciais_gravar(uuid,uuid,text,date,jsonb,integer,integer,uuid) to service_role;
