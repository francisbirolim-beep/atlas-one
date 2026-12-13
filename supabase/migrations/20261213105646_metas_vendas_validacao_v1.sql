create table if not exists public.metas_vendas_validacao (venda_id uuid primary key, empresa_id uuid not null, vendedor_id uuid not null, valor_centavos bigint not null check (valor_centavos >= 0), revisao integer not null default 1, validado_por uuid not null, validado_em timestamptz not null default now());
create table if not exists public.metas_vendas_validacao_hist (id uuid primary key default gen_random_uuid(), venda_id uuid not null, empresa_id uuid not null, vendedor_id uuid not null, valor_centavos bigint not null, revisao integer not null, alterado_por uuid not null, alterado_em timestamptz not null default now());
create index if not exists metas_vendas_validacao_emp_idx on public.metas_vendas_validacao (empresa_id);
create index if not exists metas_vendas_validacao_hist_venda_idx on public.metas_vendas_validacao_hist (venda_id, alterado_em);
alter table public.metas_vendas_validacao enable row level security;
alter table public.metas_vendas_validacao_hist enable row level security;
revoke all on public.metas_vendas_validacao, public.metas_vendas_validacao_hist from anon, authenticated;
create or replace function public.metas_vendas_validar(p_empresa uuid, p_venda uuid, p_vendedor uuid, p_valor bigint, p_usuario uuid) returns integer language plpgsql security definer set search_path = public as $$
declare v_rev integer;
begin
  if not exists (select 1 from public.vendas_obras_data_comercial where id = p_venda and empresa_id = p_empresa and excluida_em is null and confirmado_em is not null) then raise exception 'Venda inválida'; end if;
  if not exists (select 1 from public.usuarios where id = p_vendedor and empresa_id = p_empresa) then raise exception 'Vendedor inválido'; end if;
  insert into public.metas_vendas_validacao (venda_id, empresa_id, vendedor_id, valor_centavos, revisao, validado_por) values (p_venda, p_empresa, p_vendedor, p_valor, 1, p_usuario)
  on conflict (venda_id) do update set vendedor_id = excluded.vendedor_id, valor_centavos = excluded.valor_centavos, revisao = public.metas_vendas_validacao.revisao + 1, validado_por = excluded.validado_por, validado_em = now()
  where public.metas_vendas_validacao.empresa_id = p_empresa
  returning revisao into v_rev;
  if v_rev is null then raise exception 'Venda inválida'; end if;
  insert into public.metas_vendas_validacao_hist (venda_id, empresa_id, vendedor_id, valor_centavos, revisao, alterado_por) values (p_venda, p_empresa, p_vendedor, p_valor, v_rev, p_usuario);
  return v_rev;
end $$;
revoke all on function public.metas_vendas_validar(uuid, uuid, uuid, bigint, uuid) from public, anon, authenticated;
grant execute on function public.metas_vendas_validar(uuid, uuid, uuid, bigint, uuid) to service_role