# Fluxo de Caixa — PR 1: bancos, saldo inicial e vínculo de baixas (12/12/2026)
- Migration aditiva 20261212210541: financeiro_contas_bancarias, financeiro_baixa_conta_bancaria (único por baixa), financeiro_contas_bancarias_auditoria. RLS ligada, só service_role.
- API /api/financeiro/contas-bancarias (GET/POST criar|vincular), só Master, escopo empresa_id do token, auditada.
- Saldo = saldo inicial + recebimentos vinculados − pagamentos vinculados, a partir da data de corte. Baixas sem vínculo não entram; vínculo não é sobrescrito.
- Rollback: DROP das 3 tabelas (não afeta outros módulos). Backup: nada existente é alterado.
- Próximos: PR 2 lançamentos manuais/transferências; PR 3 classificação DRE de receitas (#1133).

## PR 2 — lançamentos manuais, transferências e estorno
- Migration aditiva 20261212211129: financeiro_movimentos_conta (idempotente por chave, transferência exige destino distinto, estorno com motivo, FK composta por empresa). Rollback: remover a tabela.
- API /api/financeiro/movimentos-conta (criar|estornar), só Master, auditada. Saldo das contas inclui manuais não estornados; transferências somam no destino e subtraem na origem e ficam fora das entradas/saídas do fluxo.
- Fluxo de Caixa mostra manuais como "Lançamento manual" com botão Estornar.

## PR 3 — classificação DRE de receitas e resultado por grupo
- Migration aditiva 20261212212330 (nome final conforme versão aplicada): financeiro_receita_classificacoes (uma por recebimento, FK composta por empresa). Rollback: remover a tabela.
- API /api/financeiro/classificar-receita (Master, auditada). Pagamentos reutilizam a classificação existente (lancamentos-manuais, operação classificar).
- Fluxo de Caixa: seletor "Classificar..." nas baixas realizadas e card "Resultado por grupo (caixa)". Regime de caixa, não competência; estoque, investimento e transferência ficam fora do resultado.
- Nota: o PR #1186 foi mesclado vazio por falha de push; o conteúdo do PR 2 segue junto com o PR 3 neste PR.

## Inadimplência (consulta)
- /financeiro/inadimplencia + GET /api/financeiro/inadimplencia: títulos a receber vencidos com saldo, faixas 1-30/31-60/61-90/90+, por cliente. Só Master, só leitura, sem migration.

## Centros de custo
- Migration aditiva 20261212214741 (2 tabelas: financeiro_centros_custo, financeiro_centro_custo_vinculos; um centro por lançamento). Rollback: remover as 2 tabelas.
- API /api/financeiro/centros-custo (GET/POST criar|vincular, Master, auditada). Fluxo de Caixa: seletor por baixa e card "Centros de custo (caixa)".

## DRE por competência (consulta)
- /financeiro/dre + GET /api/financeiro/dre: competência pela data de emissão (fallback vencimento). Receita = títulos a receber não cancelados menos descontos; despesas por grupo do plano de contas via financeiro_conta_classificacoes; manuais por categoria. Sem classificação ficam fora do resultado e aparecem como pendência. Só Master, só leitura, sem migration.
- Limite conhecido: receitas não têm classificação por título (só por recebimento, no regime de caixa), então toda venda entra como receita de vendas.

## Permissões das telas novas (13/12)
- As telas/APIs novas deixaram de ser só Master. lib/financeiroTelasPermissao.ts reutiliza ações já existentes: leitura de Fluxo/contas/centros = financeiro.geral.consultar; DRE e Inadimplência = financeiro.relatorios.relatorio; lançar/estornar/vincular = financeiro.contas_pagar.editar (edição); classificar receita = financeiro.contas_receber.editar (edição). Master continua com tudo; falha ao conferir nunca concede acesso. Nenhuma ação nova no catálogo e nenhum acesso removido; sem migration.

## Menu e saldo das obras (14/12)
- Menu: Fluxo de Caixa deixou de ser masterOnly e DRE e Inadimplência entraram no grupo Financeiro (lib/guias.ts) e na pesquisa. Quem não é Master vê conforme a liberação do setor financeiro; as APIs conferem as ações.
- Saldo a receber das obras: /obras (card e valor por obra) e o painel inicial deixaram de ler financeiro_contas_receber direto do navegador. Passam por GET /api/financeiro/saldo-obras, que só devolve números a Master, gerência (acesso_total) e a quem tem financeiro.contas_receber.consultar (Financeiro ou Balcão); os demais veem a tela sem esses valores.
- Limite conhecido: a política RLS "acesso_total_temporario" da tabela ainda permite leitura direta por quem montar a consulta; fechar isso é mudança de RLS e fica para decisão (pode bloquear telas que leem a tabela direto, como o detalhe da obra e o Cliente 360).
