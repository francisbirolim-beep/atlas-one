# W.Vetro: versão nova após conferência, "Marcar como vendido" no Cliente 360 e filtro do Kanban (17/12/2026)

Pedido do Francis (caso ARÃO GODAS, Atlas #186 = W.Vetro #1186): orçamento antigo que virou venda no W.Vetro
não atualizava no Atlas, não aparecia no Kanban e não havia como registrar a venda pelo Cliente 360.

## Diagnóstico
- O card estava em "Enviado ao cliente" desde 09/10; essa coluna mostra só o mês atual. A Daiane tem acesso a tudo (RLS por empresa).
- "Sincronizar e corrigir W.Vetro" só consultava os últimos 7 dias e as datas do histórico antigo, nunca a data dos orçamentos já ligados.
- Depois da conferência humana, versão diferente do W.Vetro era bloqueada (revisao_humana_necessaria) e descartada sem aviso útil.
- Kanban: qualquer mudança de filtro trocava a tela inteira por "Carregando..." (sumia busca e calendário); digitar na busca forçava o modo "todos" e recarregava tudo a cada letra.

## O que mudou
- `sincronizar-cliente`: reconsulta também a data de emissão e de venda dos orçamentos W.Vetro já ligados ao cliente (até 30, mais recentes). `lib/wvetroDatasLigados.ts`. maxDuration 300.
- `sincronizar`: quando a versão nova esbarra em conferência, guarda em `wvetro_fluxo.versao_pendente` (só esse campo, condicional por updated_at). Não toca itens, valor nem coluna. Versão já guardada ou descartada não é regravada.
- `lib/wvetroVersaoPendente.ts`: resumo (situação, valor, barras do plano de corte, esquadrias iguais/alteradas/novas/removidas), aceitar (esquadria igual no W.Vetro fica inteira, inclusive correção manual e conferência; alterada entra com o mesmo id e volta a pendente; histórico em `versoes_aceitas`) e descartar (`versao_pendente_descartada`).
- `POST /api/integracoes/wvetro/orcamentos/versao-pendente` (consultar/aceitar/descartar), mesma permissão da sincronização (comercial.orcamento.editar, edição), confere o hash visto.
- Cliente 360 › Orçamentos (`components/clientes/AcoesOrcamentoCliente360.tsx`): "Marcar como vendido" (ou "Vendido no W.Vetro · registrar venda") abre a mesma confirmação do Kanban (`/vendas/confirmar?orcamento=`); "Venda registrada no Atlas" quando já existe venda; "Versão nova do W.Vetro · ver o que mudou" com Aceitar/Descartar. Com versão pendente, pede aceitar antes de registrar a venda.
- Painel do Cliente 360 devolve `orcamentosVendidos` (vendas_obras do cliente; falha não derruba o painel). A RPC fn_iniciar_fluxo_venda_v2 já impede venda duplicada por orçamento.
- `lib/wvetroPreservacaoSincronizacao.ts`: releitura do mesmo documento mantém `versoes_aceitas` e `versao_pendente_descartada`.
- Kanban comercial: só a primeira carga mostra "Carregando..."; recargas mostram "Atualizando..." sem desmontar a tela; datas esperam 450 ms; a busca não muda mais o modo para "todos" (ela já procura em todos os meses; limite de resultados 60 → 200).
- Corrigido texto literal "\n\n" que aparecia no fim do Cliente 360.

## Sem migration. Testes
`npm run test:wvetro-versao-pendente`; regressões test-wvetro-preservacao-sincronizacao, test-wvetro-valor-venda, test-kanban-wvetro-numero-seguro, test-wvetro-cliente-historico-20261027 passam. test-wvetro-performance-20261125 já falhava no main (não relacionado).
