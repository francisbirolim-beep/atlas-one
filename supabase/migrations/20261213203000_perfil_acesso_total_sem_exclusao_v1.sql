-- Perfil "acesso_total" (gerente): ve/edita como funcionario com acesso liberado, mas nao exclui nem muda perfis/config.
-- Aditivo: nada existente e alterado; policies master-only (config, permissoes, automacoes, whatsapp) continuam so Master.
-- Backup das policies: public.backup_policies_acesso_total_20261213. Rollback: ver docs/ai-handoff/ACESSO_TOTAL.md

alter table public.usuarios drop constraint if exists usuarios_role_check;
alter table public.usuarios add constraint usuarios_role_check check (role = any (array['master'::text,'funcionario'::text,'acesso_total'::text]));

create or replace function private.is_acesso_total_atlas()
returns boolean language sql stable security definer set search_path to '' as $$
  select exists(
    select 1 from public.usuarios u
    where u.id=auth.uid()
      and u.empresa_id=private.current_empresa_id()
      and u.role='acesso_total'
  );
$$;
revoke execute on function private.is_acesso_total_atlas() from public, anon;
grant execute on function private.is_acesso_total_atlas() to authenticated, service_role;

-- Exclusao so Master: policy RESTRICTIVE de DELETE nas tabelas centrais (nao afeta Master nem Funcionario).
do $$
declare t text;
begin
  foreach t in array array[
    'clientes','fornecedores','produtos','orcamentos','orcamentos_contramarco','obras','vendas_obras','medicoes_finais',
    'empresas','usuarios','prospeccoes','kanban_obra_cards_manuais',
    'compras_nfs','compras_solicitacoes','compras_cotacoes','compras_entradas_manuais','compras_recebimentos',
    'financeiro_contas_pagar','financeiro_contas_receber','financeiro_recebimentos','financeiro_movimentos_conta',
    'financeiro_contas_bancarias','financeiro_plano_contas','financeiro_centros_custo','financeiro_recebimento_alocacoes',
    'metas_comerciais_vendedores','metas_comerciais_gerentes'
  ] loop
    if to_regclass('public.'||t) is not null then
      execute format('drop policy if exists acesso_total_sem_exclusao on public.%I', t);
      execute format('create policy acesso_total_sem_exclusao on public.%I as restrictive for delete to authenticated using (not (select private.is_acesso_total_atlas()))', t);
    end if;
  end loop;
end $$;

-- Ninguem alem do Master muda perfil/empresa de usuario (evita auto-promocao). Service role (auth.uid() nulo) nao e afetado.
create or replace function private.usuarios_bloqueia_troca_perfil()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if auth.uid() is not null
     and (new.role is distinct from old.role or new.empresa_id is distinct from old.empresa_id)
     and not private.is_master_atlas() then
    raise exception 'Somente o Master pode alterar o perfil do usuario.' using errcode='42501';
  end if;
  return new;
end $$;
revoke execute on function private.usuarios_bloqueia_troca_perfil() from public, anon;
drop trigger if exists trg_usuarios_bloqueia_troca_perfil on public.usuarios;
create trigger trg_usuarios_bloqueia_troca_perfil before update on public.usuarios
  for each row execute function private.usuarios_bloqueia_troca_perfil();
