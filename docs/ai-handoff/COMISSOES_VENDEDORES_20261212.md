# Comissões de vendedores v1 (12/12/2026)
Estado: motor + cadastro de políticas (rascunho/aprovação Master) + tabelas de apuração. TUDO DESATIVADO: nenhuma política existe; sem política aprovada nada é calculado.
- `lib/comissaoMotor.ts`: faixas, modo (`faixa_total` ou `marginal`), política vigente por data, apuração mensal, ajuste/estorno por diferença. Teste: `npm run test:comissao-motor` (faixas do teste são fictícias).
- API `/api/comercial/politicas-comissao` (Master): proposta (rascunho) e aprovação explícita; auditoria em `comercial_comissao_auditoria`.
- Migration `20261212222921_comissoes_vendedores_v1` (aplicada; só tabelas novas). Rollback se vazias: `drop table comercial_comissao_auditoria, comercial_apuracoes_comissao, comercial_politicas_comissao;`
- Reaproveita `comercial_beneficiarios` (tipo vendedor) já existente.
## Pendente (depende de decisão do dono)
Faixas de faturamento, base (venda/margem/recebido), gatilho, modo; preencher `obra_responsavel_comercial` (0 linhas) para ligar venda→vendedor; tela de apuração/aprovação; geração de conta a pagar (hoje não existe, só após aprovação; `conta_pagar_id` é único para impedir duplicidade).
