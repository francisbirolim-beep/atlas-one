-- Venda parcial: os ajustes de material são histórico e ninguém apaga. Os de itens não vendidos ficam na versão, sem efeito.
do $mig$
declare v_linha text := '  delete from public.orcamento_item_componentes_overrides where orcamento_id = v_novo and item_ref not in (select ref from _parcial);' || E'\n';
begin
  execute replace(pg_get_functiondef('public.criar_versao_orcamento_v1(uuid,text,jsonb,uuid[])'::regprocedure), v_linha, '');
end $mig$;
