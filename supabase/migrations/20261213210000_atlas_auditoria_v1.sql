-- Historico unico de auditoria (quem criou/alterou/excluiu, com perfil). Aditivo: nao altera tabelas existentes, so adiciona triggers AFTER.
-- Leitura: Master e Acesso total da mesma empresa. Ninguem edita/apaga o log (sem policies de escrita + trigger de bloqueio).
-- Limite: gravacoes feitas por rotas com service role (auth.uid() nulo) ficam como perfil 'servidor'.
-- Rollback: remover o trigger trg_atlas_auditoria de cada tabela (lista no fim) e a tabela public.atlas_auditoria.

create table if not exists public.atlas_auditoria (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  empresa_id uuid,
  usuario_id uuid,
  usuario_nome text,
  perfil text not null default 'servidor',
  setor text not null,
  tabela text not null,
  registro_id text,
  acao text not null check (acao in ('criou','alterou','excluiu')),
  campos_alterados text[],
  antes jsonb,
  depois jsonb
);
create index if not exists atlas_auditoria_empresa_data_idx on public.atlas_auditoria (empresa_id, criado_em desc);
create index if not exists atlas_auditoria_setor_data_idx on public.atlas_auditoria (empresa_id, setor, criado_em desc);
create index if not exists atlas_auditoria_usuario_idx on public.atlas_auditoria (empresa_id, usuario_id, criado_em desc);

alter table public.atlas_auditoria enable row level security;
create policy atlas_auditoria_leitura on public.atlas_auditoria for select to authenticated
  using (empresa_id = (select private.current_empresa_id()) and ((select private.is_master_atlas()) or (select private.is_acesso_total_atlas())));
revoke all on public.atlas_auditoria from anon, authenticated;
grant select on public.atlas_auditoria to authenticated;
grant all on public.atlas_auditoria to service_role;

create or replace function private.atlas_auditoria_imutavel()
returns trigger language plpgsql set search_path to '' as $$
begin
  raise exception 'O historico de auditoria nao pode ser alterado ou apagado.' using errcode='42501';
end $$;
create trigger trg_atlas_auditoria_imutavel before update or delete on public.atlas_auditoria
  for each row execute function private.atlas_auditoria_imutavel();

create or replace function private.atlas_auditar()
returns trigger language plpgsql security definer set search_path to '' as $$
declare
  v_old jsonb; v_new jsonb; v_antes jsonb; v_depois jsonb; v_campos text[]; v_acao text;
  v_uid uuid := auth.uid(); v_nome text; v_perfil text := 'servidor'; v_emp uuid; v_reg text; v_setor text;
  v_ruido text[] := array['updated_at','atualizado_em','ultimo_acesso'];
begin
  if tg_op = 'INSERT' then v_new := to_jsonb(new); v_acao := 'criou';
  elsif tg_op = 'DELETE' then v_old := to_jsonb(old); v_acao := 'excluiu';
  else
    v_old := to_jsonb(old); v_new := to_jsonb(new); v_acao := 'alterou';
    select array_agg(k order by k) into v_campos
      from jsonb_object_keys(v_new) k
      where k <> all(v_ruido) and (v_new->k) is distinct from (v_old->k);
    if v_campos is null then return null; end if;
    select jsonb_object_agg(k, v_old->k), jsonb_object_agg(k, v_new->k) into v_antes, v_depois
      from unnest(v_campos) k;
  end if;
  if tg_op = 'INSERT' then v_depois := v_new; elsif tg_op = 'DELETE' then v_antes := v_old; end if;
  v_reg := coalesce(v_new->>'id', v_old->>'id');
  v_emp := coalesce((v_new->>'empresa_id')::uuid, (v_old->>'empresa_id')::uuid);
  if v_uid is not null then
    select u.nome, u.role, coalesce(v_emp, u.empresa_id) into v_nome, v_perfil, v_emp from public.usuarios u where u.id = v_uid;
    v_perfil := coalesce(v_perfil, 'desconhecido');
  end if;
  v_setor := case
    when tg_table_name like 'financeiro\_%' then 'Financeiro'
    when tg_table_name like 'compras\_%' then 'Compras'
    when tg_table_name like 'metas\_%' or tg_table_name like 'comercial\_%' then 'Comercial'
    when tg_table_name in ('clientes') then 'Clientes'
    when tg_table_name in ('fornecedores') then 'Fornecedores'
    when tg_table_name in ('produtos') then 'Produtos'
    when tg_table_name like 'orcamentos%' or tg_table_name = 'balcao_vendas' then 'Orçamentos e vendas'
    when tg_table_name in ('obras','vendas_obras','medicoes_finais','kanban_obra_cards_manuais') then 'Obras'
    when tg_table_name in ('ordens_producao') then 'Produção'
    when tg_table_name in ('assistencias') then 'Assistência'
    when tg_table_name = 'prospeccoes' then 'Prospecção'
    when tg_table_name in ('usuarios','empresas') then 'Usuários e empresa'
    else tg_table_name end;
  insert into public.atlas_auditoria(empresa_id, usuario_id, usuario_nome, perfil, setor, tabela, registro_id, acao, campos_alterados, antes, depois)
  values (v_emp, v_uid, v_nome, v_perfil, v_setor, tg_table_name, v_reg, v_acao, v_campos, v_antes, v_depois);
  return null;
end $$;
revoke execute on function private.atlas_auditar() from public, anon;

do $$
declare t text;
begin
  foreach t in array array[
    'clientes','fornecedores','produtos','orcamentos','orcamentos_contramarco','obras','vendas_obras','medicoes_finais',
    'empresas','usuarios','prospeccoes','kanban_obra_cards_manuais','balcao_vendas','ordens_producao','assistencias',
    'compras_nfs','compras_solicitacoes','compras_cotacoes','compras_entradas_manuais','compras_recebimentos',
    'financeiro_contas_pagar','financeiro_contas_receber','financeiro_recebimentos','financeiro_movimentos_conta',
    'financeiro_contas_bancarias','financeiro_plano_contas','financeiro_centros_custo','financeiro_recebimento_alocacoes',
    'metas_comerciais_vendedores','metas_comerciais_gerentes',
    'comercial_apuracoes_comissao','comercial_comissao_acessos','comercial_politicas_comissao','comercial_regras_comissao'
  ] loop
    if to_regclass('public.'||t) is not null then
      if not exists (select 1 from pg_trigger where tgname='trg_atlas_auditoria' and tgrelid=to_regclass('public.'||t)) then
      execute format('create trigger trg_atlas_auditoria after insert or update or delete on public.%I for each row execute function private.atlas_auditar()', t);
      end if;
    end if;
  end loop;
end $$;
