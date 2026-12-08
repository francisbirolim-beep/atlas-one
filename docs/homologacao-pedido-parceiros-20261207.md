# Pedido, obra e parceiros — homologação isolada

- Pedido: lista opcional de parceiros, atividade e nome livres, vinculação cadastral, rascunho e proteção contra duplicidade.
- Kanban: acrescentar parceiros com validação de empresa, permissão, revisão atual e venda não confirmada; conflito de gravação bloqueado.
- Venda: exibição dos parceiros na confirmação e snapshot identificativo copiado no INSERT, imutável após a venda; consulta por obra com autorização e filtro de empresa.
- Banco: proposta de migração testada em PostgreSQL PGlite com esquema sintético. Não aplicada ao Supabase oficial.
- Comissão: motor isolado de homologação com dados sintéticos; regras em rascunho ou fora da vigência não geram valor elegível, arquitetos sem comissão por indicação, alocações por venda e empresa, estornos, duplicidade, conflitos, desconto/crédito excluídos. Nenhum pagamento autorizado. O valor previsto é simulação, não lançamento.

## Bloqueios antes da liberação integral

1. Integrar com o cadastro de beneficiários e sua migração, ainda em desenvolvimento separado; testar permissões e migração em esquema completo isolado. O cadastro proposto tem somente regras em rascunho. Não alterar essa restrição por atalho.
2. Definir e implementar aprovação explícita e auditável, congelamento da versão aprovada e vigência por venda, e integração com alocações financeiras reais. Validar base de cálculo, gatilhos e tratamento de estornos/revisões com o fluxo financeiro; motor QA não é fonte de pagamento.
3. Testar UI autenticada, cadastro manual e busca real, persistência, revisões, venda, consulta da obra e regressões, com dados sintéticos. Não utilizar dados reais para ensaio de comissão.
4. Aplicar migração apenas após os testes completos e controle de concorrência/revisão; verificar versões do Git e Vercel, publicar sem substituir ajustes concorrentes e homologar produção.

Não há gravações financeiras, aplicação de migração oficial ou autorização de pagamentos nesta etapa. A versão de telefone anteriormente publicada em preview permanece separada.

## Release comercial separada

Esta branch contém telefone, cadastro de beneficiários com regras em rascunho, múltiplos parceiros do pedido à obra e preservação de histórico. Não contém rotas de aprovação de regra, liberação financeira, conciliação, proteção de baixa, nem migrações de contas a pagar. A previsão de comissão é somente um motor de teste, não uma operação financeira.

Testes TypeScript, cadastro, múltiplos parceiros, revisão/snapshot e recibo aprovados. Antes de disponibilizar em produção: confirmar validação dos vínculos no banco real, migrações aditivas e homologação autenticada. Não usar preview conectado ao banco oficial para ensaiar gravações. O banco oficial não foi alterado.
