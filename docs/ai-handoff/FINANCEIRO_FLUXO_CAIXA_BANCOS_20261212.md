# Fluxo de Caixa — PR 1: bancos, saldo inicial e vínculo de baixas (12/12/2026)
- Migration aditiva 20261212210000: financeiro_contas_bancarias, financeiro_baixa_conta_bancaria (único por baixa), financeiro_contas_bancarias_auditoria. RLS ligada, só service_role.
- API /api/financeiro/contas-bancarias (GET/POST criar|vincular), só Master, escopo empresa_id do token, auditada.
- Saldo = saldo inicial + recebimentos vinculados − pagamentos vinculados, a partir da data de corte. Baixas sem vínculo não entram; vínculo não é sobrescrito.
- Rollback: DROP das 3 tabelas (não afeta outros módulos). Backup: nada existente é alterado.
- Próximos: PR 2 lançamentos manuais/transferências; PR 3 classificação DRE de receitas (#1133).
