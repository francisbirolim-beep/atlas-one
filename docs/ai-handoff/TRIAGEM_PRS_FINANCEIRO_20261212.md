# Triagem dos PRs do Financeiro — 12/12/2026

Base de comparação: `main` em `f0ff3f78` (08/12/2026). Levantamento somente leitura: nenhum PR foi fechado, atualizado ou mergeado.

## Método

Para cada PR aberto ligado ao financeiro:

1. `git merge-base` com a main e quantidade de commits de atraso.
2. `git merge-tree --write-tree origin/main <branch>`: indica se o merge conflita e, quando não conflita, qual seria o efeito real sobre a main (`git diff --stat origin/main <árvore>`).
3. Para cada arquivo criado pelo PR: se já existe na main, e para migrations se existe na main uma migration com o mesmo nome (timestamp diferente), o que indica que a mudança já foi aplicada por outro caminho.
4. Situação dos checks do GitHub no último commit do PR.

Observação: muitos PRs foram integrados por squash ou recriados em outra branch, então "commits únicos" (`git cherry`) não serve sozinho como prova de que o conteúdo é novo. A decisão abaixo usa o conteúdo dos arquivos.

## Recomendação por PR

### Seguir (conteúdo novo e relevante)

| PR | Assunto | Atraso | Conflito | Checks | Recomendação |
|---|---|---|---|---|---|
| #1172 | Recibo por obra: mesma alocação no detalhe e no resumo | 1 commit | não | build ok | **Primeiro da fila.** Muda 5 arquivos (rota do recibo, Cliente 360, impressão, `lib/financeiroRecibos.ts`, teste novo). Falta validação com autenticação e banco reais, como o próprio PR diz. |
| #1137 | Conciliação auditada entre venda ajustada e Contas a Receber | 51 | não | build ok, **controle de migrations falha** | **Segundo.** Traz rota `app/api/vendas/financeiro/conciliar-titulo`, ajuste em `VendaConferenciaImportacao.tsx` e migration nova `20261119084000_financeiro_conciliar_titulo_venda_auditavel.sql`, que não existe na main. A falha do controle de migrations vem do bloqueio geral da issue #1109, não necessariamente deste PR. Precisa ser atualizado com a main e testado em banco isolado antes de aplicar a migration. |
| #1134 | Prévia do Fluxo de Caixa no modelo visual aprovado | 66 | não | build ok | **Manter como referência visual da issue #1133.** Só muda `app/financeiro/fluxo-caixa/page.tsx` (tela). Não tem bancos, saldos nem gravação, então não resolve #1133 sozinho. A implementação de #1133 deve partir dele. |
| #1157 | Contabilidade: competência consolidada e pendências | 18 | não | build ok | Seguir na frente da contabilidade, fora do núcleo do financeiro. Sem migration. |
| #1158 | Contabilidade: protótipo do cofre do certificado A1 | 18 | não | build ok | Protótipo isolado, sem migration. Manter em rascunho até decisão sobre o certificado. |
| #917 | Prévia de conferência de RT e comissões | 340 | sim (`contas-pagar/page.tsx`) | — | **Não mergear.** Guardar como referência para as comissões reais (página `comissoes-previa`). Recriar sobre a main quando as regras de comissão forem validadas. |

### Fechar como superados (conteúdo já está na main por outro caminho)

| PR | Assunto | Evidência de que já está na main |
|---|---|---|
| #1156 | Central contábil e consultoria (release) | Merge com a main não muda nenhum arquivo. |
| #1089 | Contas a Pagar: baixa com desconto, juros, multa e troco | Commit `4879ba5e` na main com o mesmo título; migration `20261116160737_contas_pagar_ajustes_wvetro_20261116.sql`; telas com juros e multa em `app/financeiro/contas-pagar/page.tsx`. |
| #1003 | Cancelar recebimento com desconto sem estorno duplo | Main tem `20261104162401_corrigir_estorno_desconto_recebimentos.sql`. A versão do PR só acrescenta uma checagem prévia da definição da função (18 linhas), útil apenas se a migration ainda não tivesse sido aplicada. |
| #1120 | Cadastro RH, Financeiro e holerites manuais | Main tem `app/rh/{pessoas,holerites,adiantamentos}`, `app/api/rh/*`, migrations `20261118*_rh_pessoas_holerites_isolados*` e `20261202202338_financeiro_colaborador_rh.sql` (#1159). |
| #985 | Exclusão individual auditada de venda | Main tem `app/api/vendas/excluir-incorreta/route.ts` e migrations `20261028185336_venda_exclusao_individual_auditada_v1_20261028.sql` e `20261028185421_*`. |
| #911 | Prévia final Financeiro Caixa/Cliente unificado | Todos os arquivos criados já existem na main; migration `20261019142659_financeiro_recebimento_unificado_caixa_v1.sql` na main. |
| #909 | Caixa e Cliente com recebimento unificado | Mesma migration com outro timestamp já está na main (`20261019142659`). Integrado como #914. |
| #904 | Prévia de recebimento parcial e recibos por obra | Todos os arquivos já existem na main (`cliente-recebimento`, `contas-receber`, `recibo`). |
| #902 | Prévia de títulos manuais, DRE, relatórios e recibos | Rota `recebimento-cliente` virou `cliente-recebimento` na main; demais arquivos já existem. |
| #900 | Prévia de contas a pagar/receber e lançamentos manuais | Variante anterior de #902. Componentes `NovoLancamento`, `BarraRelatorio`, `Recibos.ts` e rota `cadastros-rapidos` foram substituídos por `FormLancamentoManual.tsx` e `lancamentos-manuais`. |

### Conferir com o responsável antes de fechar

| PR | Assunto | Situação |
|---|---|---|
| #927 | Conciliar valor da venda e cancelar recebimentos com justificativa Master | Rotas e migrations do PR (`conciliar-valor-venda`, `recebimentos-cancelar`, `ajustar-titulo`) **não** estão na main. Mas a main recebeu depois `venda_correcao_com_parcela_e_recebimentos_master` (27/10), `corrigir-recebimento`, `ajustar-recebimento` e o #1137 trata a mesma divergência. Provavelmente superado; confirmar que nenhuma regra dele ficou de fora. |
| #377, #383, #390, #391, #410, #415 | P0 de setembro (tenant e permissões em balcão, compras, recebimento, vendas) | ~1.480 commits de atraso. As migrations P0 com os mesmos nomes existem na main, com conteúdo diferente (versão aplicada). Os arquivos de teste SQL em `supabase/tests/` do #377 não estão na main. Provavelmente superados; vale uma conferência de segurança antes de fechar. |
| #815, #820, #846, #848 | Correções de CMV de outubro | 437 a 460 commits de atraso. Main tem `20261013210907_cmv_cancelamento_auditado_aplicado.sql` e os testes de revisão do CMV. Provavelmente superados. |

## Ordem segura sugerida

1. Fechar os 10 PRs superados da segunda tabela (reduz ruído; nada muda em produção).
2. #1172: atualizar com a main, rodar `npm run release:check`, validar recibo por obra com login e banco reais em homologação, merge manual.
3. #1137: atualizar com a main, testar a migration em banco isolado, revisar junto com a issue #1109, merge manual e aplicação controlada da migration com backup.
4. Issue #1133 (Fluxo de Caixa com bancos e saldos), partindo da tela do #1134, em branch nova sobre a main.
5. Comissões reais, partindo do #917 e de `lib/simulacaoComissoes.ts`, depois de validar as regras com o proprietário.
6. Conferir e fechar #927, os P0 de setembro e os de CMV.

## Riscos

- Fechar um PR não apaga a branch nem o histórico; dá para reabrir. Ainda assim, só fechar com autorização.
- O controle de migrations do CI está bloqueado pela issue #1109; qualquer PR com migration vai falhar ali até a reconciliação.
- Os três arquivos principais de handoff (`CURRENT_STATE.md`, `NEXT_TASK.md`, `IMPLEMENTATIONS.md`) são editados no topo por quase todo PR, inclusive o #1178 de metas em andamento. Por isso esta triagem e o estado de dezembro foram registrados em arquivos próprios.
