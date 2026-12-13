-- Revoga EXECUTE de anon/PUBLIC em 19 funcoes do schema public (auditoria rls-audit de 13/12/2026).
-- Nenhuma e SECURITY DEFINER. 16 sao funcoes de trigger (nao sao chamaveis como RPC); 3 sao RPCs de invoker
-- (alocar_recebimento_cliente_em_obra, aplicar_margem_balcao_produtos, fn_formula_tipologia_snapshot_v1).
-- Usuarios logados (authenticated) e service_role continuam com EXECUTE. Triggers nao checam EXECUTE ao disparar.
-- ROLLBACK: grant execute on function <assinatura> to anon;  (assinaturas na lista abaixo)
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prokind='f'
      and p.proname in (
        'alocar_recebimento_cliente_em_obra','aplicar_margem_balcao_produtos','atlas_melhorias_touch_updated_at',
        'bloquear_financeiro_de_venda_excluida_v1','cliente360_definir_obra_conta_receber','cliente360_definir_obra_medicao',
        'definir_kanban_entrada_em','fn_formula_tipologia_snapshot_v1','fn_formula_tipologia_versionar_v1',
        'fn_snapshot_parceiros_venda_v1','fn_validar_movimento_card_producao_v1','ordens_producao_touch_updated_at_v1',
        'proteger_data_venda_comercial_v1','proteger_exclusao_direta_venda_v1','proteger_retirada_kanban_comercial_v1',
        'update_updated_at_cliente360','validar_etapa_andamento_orcamento_v1','vendas_obras_preencher_config_snapshot_v1',
        'workflow_touch_updated_at_v1')
  loop
    execute format('revoke execute on function %s from public, anon', r.sig);
  end loop;
end $$;
