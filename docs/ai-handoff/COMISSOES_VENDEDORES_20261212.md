# Comissões de vendedores v1 (12/12/2026)
Estado: motor + cadastro de políticas (rascunho/aprovação Master) + tabelas de apuração. TUDO DESATIVADO: nenhuma política existe; sem política aprovada nada é calculado.
- `lib/comissaoMotor.ts`: faixas, modo (`faixa_total` ou `marginal`), política vigente por data, apuração mensal, ajuste/estorno por diferença. Teste: `npm run test:comissao-motor` (faixas do teste são fictícias).
- API `/api/comercial/politicas-comissao` (Master): proposta (rascunho) e aprovação explícita; auditoria em `comercial_comissao_auditoria`.
- Migration `20261212222921_comissoes_vendedores_v1` (aplicada; só tabelas novas). Rollback se vazias: `drop table comercial_comissao_auditoria, comercial_apuracoes_comissao, comercial_politicas_comissao;`
- Reaproveita `comercial_beneficiarios` (tipo vendedor) já existente.
## Pendente (depende de decisão do dono)
Faixas de faturamento, base (venda/margem/recebido), gatilho, modo; preencher `obra_responsavel_comercial` (0 linhas) para ligar venda→vendedor; tela de apuração/aprovação; geração de conta a pagar (hoje não existe, só após aprovação; `conta_pagar_id` é único para impedir duplicidade).

## Atualização (telas, fase 2)
- Tela `/crm/comissoes` (link na Central Comercial, só Master vê o botão): Apuração por competência, Políticas (rascunho, faixas, base, momento, modo, vigência, aprovação), Demonstrativo (aprovar/cancelar, imprimir), Vendedor por obra (inclui obras antigas, marca "retroativo") e Acessos (Master libera consultar/configurar/aprovar por usuário).
- API `/api/comercial/comissoes` (substitui `politicas-comissao`). Acesso: Master ou linha em `comercial_comissao_acessos`.
- Conta a pagar: só ao aprovar apuração positiva; o id da conta = id da apuração (sem duplicidade); origem `comissao_vendedor`, exige funcionário do RH vinculado e vencimento informado. Estorno aprovado não gera conta: cancelar/abater a conta original no Financeiro.
- Cálculo automático suporta apenas base `valor_venda` + momento `venda`. Margem/valor recebido podem ser cadastrados mas não calculam ("base não suportada").
- Migration `20261212230901_comissoes_acessos_retroativo_v1` (tabela de acessos + coluna `retroativo`). Rollback no cabeçalho do arquivo. `desempenhoVendedores` agora aceita vínculo `retroativo`.
- Não testado em aparelhos reais (ver regra de responsividade do CLAUDE.md).

## Atualização 13/12: valor recebido
- Combinações que calculam: (valor da venda, na venda) e (valor recebido, no recebimento). Margem segue bloqueada (falta definir qual custo conta).
- Valor recebido = alocações `tipo='conta'` de recebimentos não cancelados, pela `data_recebimento` na competência, ligadas ao vendedor pela obra (`obra_responsavel_comercial`: retroativo ou registrado até o dia do recebimento). Descontos/créditos não contam. Recebimento cancelado depois gera estorno/complemento por diferença.
