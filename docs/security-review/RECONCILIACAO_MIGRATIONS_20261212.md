# Reconciliação de migrations Supabase — 12/12/2026 (somente leitura)

Origem: log do job "Supabase Database Control" (run 47603382655, 06/12, PR #1165) + comparação dos arquivos em `supabase/migrations`. Nenhuma consulta nem alteração foi feita no banco de produção.

## Conclusão
- As 27 versões citadas na issue #1109 **já têm arquivo no repositório** (reconciliadas no PR #1116, 17/11). A issue está desatualizada.
- O estado real: 429 versões aplicadas conferem por hash; **50 arquivos locais têm uma versão (timestamp) que não existe no histórico remoto**.
- A maioria (~38) é cópia idêntica de uma migration já aplicada, só com outro timestamp/nome. Se alguém rodar `apply`, o `db push --include-all` tentaria reaplicar essas 50.
- Os arquivos com similaridade < 1.0 (abaixo) precisam de revisão humana antes de qualquer decisão.

## Os 50 pendentes e o par aplicado mais provável (arquivo | par | similaridade)
- 20261012151500_producao_separacao_por_peca_v1.sql | 20260827013630_fluxo_producao_instalacao_gates_v1.sql | 0.14
- 20261013105200_whatsapp_conexao_autorizacao_e_pausa.sql | 20261013132005_whatsapp_pausa_conexao_aplicado.sql | 0.44
- 20261013111500_whatsapp_pedido_reconectar_gateway.sql | 20261013141746_whatsapp_reconectar_gateway_aplicado.sql | 0.65
- 20261013175000_recebimento_venda_autorizado_v1.sql | 20261007173629_recebimento_venda_parcial_desconto_v1.sql | 0.18
- 20261013182000_venda_cmv_edicao_auditoria_v1.sql | 20261013204404_cmv_edicao_auditoria_aplicado.sql | 1.0
- 20261013222000_venda_cmv_recebimentos_peso_valor_v1.sql | 20261010162444_venda_cmv_lancamentos_v1.sql | 0.3
- 20261014020500_venda_cmv_destino_etapa_v1.sql | 20261014112712_venda_cmv_destino_etapa_v1_20261014.sql | 1.0
- 20261015173000_compras_nf_vinculo_pedidos_v1.sql | 20261015221456_compras_nf_vinculo_pedidos_v1_20261015.sql | 1.0
- 20261015183000_compras_solicitacoes_agrupadas_v1.sql | 20261015221508_compras_solicitacoes_carrinhos_v1_20261015.sql | 1.0
- 20261015235000_compras_destino_por_item_v1.sql | 20261015234848_compras_destino_por_item_v1_20261015.sql | 1.0
- 20261016010000_compras_cancelamento_auditoria_item_v1.sql | 20261013210907_cmv_cancelamento_auditado_aplicado.sql | 0.16
- 20261016020000_compras_destinacao_recebimento_v1.sql | 20260823161555_compras_conferencia_recebimento.sql | 0.13
- 20261016053000_kanban_layout_visual_seguro_v1.sql | 20261016042918_kanban_layout_visual_preserva_operacional_v1_20261016.sql | 1.0
- 20261016063000_kanban_layout_permissoes_por_usuario_v1.sql | 20261016080725_kanban_layout_acl_por_usuario_v1_20261016.sql | 1.0
- 20261016090000_compras_identificacao_aprendizado_v1.sql | 20261016094233_compras_identificacao_humana_aprendizado_v1_20261016.sql | 1.0
- 20261016101500_entrada_manual_romaneio_v1.sql | 20261016162003_entrada_manual_romaneio_v1_20261016.sql | 1.0
- 20261016102500_entrada_manual_romaneio_destinos_financeiro.sql | 20261016162007_entrada_manual_romaneio_destinos_financeiro_20261016.sql | 1.0
- 20261016112500_venda_conferencia_valor_wvetro_v1.sql | 20261016135822_venda_conferencia_valor_wvetro_v1_20261016.sql | 1.0
- 20261016130000_compras_cancelamento_pedido_agrupado_v1.sql | 20261016102225_compras_cancelamento_pedido_completo_auditado_v1_20261016.sql | 1.0
- 20261016140500_entrada_manual_parcelas_previstas.sql | 20261016171759_entrada_manual_parcelas_previstas_20261016.sql | 1.0
- 20261019102000_venda_cmv_recebimentos_unidades_v2.sql | 20261010162444_venda_cmv_lancamentos_v1.sql | 0.15
- 20261027115146_venda_correcao_com_parcela_e_recebimentos_master.sql | 20261027141723_venda_correcao_com_parcela_e_recebimentos_master_20261027.sql | 1.0
- 20261027130007_kanban_obra_cards_auditados_20261027.sql | 20261027163619_kanban_obra_cards_auditados_20261027.sql | 1.0
- 20261027170000_conferencia_independente_wvetro_atlas_pagamentos_v1.sql | 20261027162637_conferencia_independente_wvetro_atlas_pagamentos_v1_20261027.sql | 1.0
- 20261027203000_conferencia_financeira_respeitar_permissoes_v1.sql | 20261027194426_conferencia_financeira_respeitar_permissoes_20261027.sql | 1.0
- 20261028104500_inativacao_clientes_permissoes_auditoria.sql | 20261028134706_inativacao_clientes_permissoes_auditoria_20261028.sql | 1.0
- 20261028120000_kanban_comercial_retirada_auditada_v1.sql | 20261028141202_kanban_comercial_retirada_auditada_v1_20261028.sql | 1.0
- 20261103210000_compras_cliente_avulso_cotacoes_comparativo.sql | 20261104005929_compras_cliente_avulso_cotacoes_comparativo_20261103.sql | 1.0
- 20261103233500_clientes_unificacao_segura.sql | 20261104095136_clientes_unificacao_segura_20261104.sql | 1.0
- 20261104222000_venda_preparacao_compras_isolada.sql | 20261105010547_venda_preparacao_compras_isolada.sql | 0.95
- 20261109150000_evento_conclusoes_usuario_v1.sql | 20261109180923_evento_conclusoes_usuario_v1_20261109.sql | 1.0
- 20261109160000_tarefa_lembretes_usuario_v1.sql | 20261109180939_tarefa_lembretes_usuario_v1_20261109.sql | 1.0
- 20261110110000_kanban_principal_movimento_visual.sql | 20261110112610_kanban_principal_movimento_visual_20261110.sql | 1.0
- 20261110140000_kanban_colunas_compartilhadas_20261110.sql | 20261110122711_kanban_colunas_compartilhadas_20261110.sql | 1.0
- 20261110170000_kanban_geral_permissoes_contextuais_20261110.sql | 20261110140610_kanban_geral_permissoes_contextuais_20261110.sql | 1.0
- 20261110235500_venda_exclusao_usuarios_permitidos_motivo.sql | 20261110175946_venda_exclusao_usuarios_permitidos_motivo_20261110.sql | 1.0
- 20261111003000_kanban_status_por_etapa_v1.sql | 20261110210203_kanban_status_por_etapa_v1_20261110.sql | 1.0
- 20261111183005_chat_interno_reacoes_20261111.sql | 20261111183621_chat_interno_reacoes_20261111.sql | 1.0
- 20261114150000_tarefas_equipe_colaborativas.sql | 20261114181915_atlas_tarefas_equipe_colaborativas_20261114.sql | 1.0
- 20261114221500_kanban_comercial_movimento_sem_validacao.sql | 20261114220307_kanban_comercial_movimento_independente_validacao_20261114.sql | 1.0
- 20261117155000_kanban_comercial_mesclagem_auditada_v1.sql | 20261117180905_kanban_comercial_mesclagem_auditada_v1.sql | 1.0
- 20261117155100_whatsapp_orcamento_intake_relogio_idempotencia_v1.sql | 20261117180917_whatsapp_orcamento_intake_relogio_idempotencia_v1.sql | 1.0
- 20261117163000_kanban_comercial_mesclagem_editores_v2.sql | 20261117183605_kanban_comercial_mesclagem_editores_v2.sql | 1.0
- 20261117185500_kanban_mesclagem_multiplos_cards_v2.sql | 20261117184752_kanban_mesclagem_multiplos_cards_v2.sql | 1.0
- 20261118112500_rh_pessoas_holerites_isolados.sql | 20261118142820_rh_pessoas_holerites_isolados_20261118.sql | 0.98
- 20261118142000_rh_adiantamentos_modelo_duplicado.sql | 20261118170519_rh_adiantamentos_modelo_duplicado_20261118.sql | 0.97
- 20261120091500_assistencia_itens_parciais_fotos.sql | 20261120122219_assistencia_itens_parciais_fotos.sql | 1.0
- 20261124235000_medicao_contramarco_local_v1.sql | 20261125143502_medicao_contramarco_local_v1.sql | 1.0
- 20261125090000_contramarco_comercial_v1.sql | 20261125143512_contramarco_comercial_v1.sql | 1.0
- 20261201121800_delegacao_estorno_recebimento_nominal.sql | 20261104162401_corrigir_estorno_desconto_recebimentos.sql | 0.19

## Plano proposto (nada aplicado)
1. Mover os 50 duplicados para `supabase/migrations-review/` (ou renomear para a versão já aplicada), mantendo o histórico git. Isso zera os "pendentes" sem tocar no banco.
2. Para os de similaridade < 1.0, conferir caso a caso se o efeito já existe em produção (consulta somente leitura autorizada) antes de arquivar.
3. Fechar a issue #1109 com este relatório.

Rollback: é só mudança de arquivos no git; reverter o commit restaura tudo.
