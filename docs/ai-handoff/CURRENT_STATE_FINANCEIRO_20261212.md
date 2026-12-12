# Estado real do Financeiro, comissões e vendedores — 12/12/2026

Complementa `CURRENT_STATE.md`, cuja última entrada é de 25/11/2026. Registrado em arquivo próprio para não conflitar com PRs abertos que editam o topo dos documentos de handoff (ex.: #1178).

Base: `main` em `f0ff3f78` (08/12/2026). Último deploy de produção registrado no GitHub: 06/12/2026, SHA `4543a82f` (#1165). Como os deploys são manuais pela CLI, não dá para confirmar pelo GitHub se os commits de 07–08/12 já estão publicados.

## Na main (dezembro)

- #1155 (01/12): estorno de recebimento delegado nominalmente a usuário autorizado. Migration `20261201121800_delegacao_estorno_recebimento_nominal.sql`.
- #1159 (03/12): colaboradores do RH em Contas a Pagar. Migration `20261202202338_financeiro_colaborador_rh.sql`.
- #1165 (06/12): responsável comercial da obra e painel de desempenho de vendedores. Migration `20261206032231_obra_responsavel_comercial_v1.sql`; `lib/desempenhoVendedores.ts`; `/relatorios/desempenho-vendedores`.
- #1167 e #1168 (07/12): simulador de comissões por vendedor e demonstração fictícia. **Não cria comissão, lançamento, aprovação ou conta a pagar** (`lib/simulacaoComissoes.ts`, `/relatorios/comissoes`).
- #1169 e #1173 (07–08/12): recibo de baixa parcial mostra o saldo da venda vinculada e lê títulos e alocações sem cache.
- #1171 (08/12): múltiplos parceiros do pedido até a obra e previsão de comissão de parceiros (`lib/previsaoComissaoParceiros.ts`). **A migration está só proposta** em `docs/migracoes-propostas/pedido-parceiros-v1.sql` e não foi aplicada ao Supabase oficial (`docs/homologacao-pedido-parceiros-20261207.md`). O mesmo vale para `beneficiarios-comissao-v1.sql`.

## Situação por funcionalidade

| Funcionalidade | Estado |
|---|---|
| Contas a Pagar com lançamento manual parcelado, classificação DRE, desconto/juros/multa/troco | Concluído |
| Contas a Receber com escopo de empresa | Concluído |
| Recebimento total/parcial e multiforma no Cliente 360 | Concluído |
| Estorno auditado e delegado | Concluído |
| Recibos por lançamento, por obra e consolidados | Concluído; correção de alocação por obra no PR #1172 |
| Relatórios A4/CSV | Concluído |
| Fluxo de Caixa | Parcial: só consulta. Bancos, saldos e lançamentos pendentes (issue #1133; prévia visual no PR #1134) |
| DRE por competência e conciliação bancária | Pendente |
| Conciliação venda ajustada × Contas a Receber | Pendente (PR #1137) |
| Comissões reais | Pendente: só simulador e previsão |
| Metas comerciais | Em andamento (issue #1177, PR #1178) |

## Testes conferidos em 12/12 na main

`npm run typecheck` passou. Passaram também: `test-venda-fluxo-resumo`, permissões Master e Cliente 360, `test-financeiro-caixa-cliente-20261019`, `test-financeiro-dre-parcelas-20261019`, `test-correcao-venda-financeiro-20261027`, `test-relatorios-contas-financeiras`, `test-recibo-saldo-venda-vinculada-20261207`, `test-recibo-sem-cache-20261208`, `test-simulacao-comissoes`, `test-previsao-comissao-parceiros-20261207`, `test-desempenho-vendedores`, `test-pedido-multiplos-parceiros-20261207`.

`test-financeiro-preview-20261019.cjs` falhava porque procurava textos antigos do recibo (alterados em 03/11, commit `744d5478`). Foi atualizado neste PR para os textos atuais, mantendo as mesmas exigências.

`npm run build` e `release:check` não foram executados aqui porque exigem variáveis do Supabase.

## Triagem de PRs

Ver `docs/ai-handoff/TRIAGEM_PRS_FINANCEIRO_20261212.md`.

## Próximo passo recomendado

1. Com autorização, fechar os 10 PRs do financeiro já superados.
2. Seguir #1172 e depois #1137, cada um com homologação e merge manual.
3. Implementar a issue #1133 (Fluxo de Caixa com bancos e saldos) a partir da tela do #1134.
