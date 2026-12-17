# Relatórios por setor — Financeiro primeiro (16/12/2026)

Pedido do Francis: em cada setor, uma aba "Relatórios" (como Metas no Comercial). Começar pelo Financeiro com vários relatórios, saída em PDF, Excel e impressão.

## Financeiro › Relatórios (/financeiro/relatorios)
Catálogo em lib/relatoriosFinanceiro.ts; dados em GET /api/financeiro/relatorios?tipo=&inicio=&fim=&status=&busca= (só leitura, empresa do token, permissão financeiro.relatorios.relatorio; Master sempre).
- Pagar e receber: Contas a pagar (categoria, centro de custo, saldo, atraso); Contas a receber (saldo, valor em cheque/boleto aguardando, atraso).
- Fornecedor e cliente: Por fornecedor; Por cliente (total, pago, em aberto, vencido, último pagamento, próximo vencimento).
- Fluxo e realizados: Fluxo de caixa por dia (usa /api/financeiro/fluxo-caixa, saldo acumulado); Pagamentos e recebimentos feitos (com forma, recebimento com várias formas detalhado).
- Categoria e cheques: Por categoria (plano de contas); Por centro de custo; Cheques e boletos.
- Período com atalhos (este mês, mês passado, próximos 30 dias, este ano, últimos 12 meses), situação, busca, ordenação por coluna.
- Exportação no navegador (lib/exportarRelatorio.ts): Excel .xlsx próprio (fflate; moeda e data como número/data de verdade, filtro e cabeçalho congelado), PDF (jsPDF, A4 paisagem, cabeçalho repetido, página X de Y), Imprimir (iframe, A4 paisagem).

## Aba Relatórios nos outros setores
Menu: Produção, Engenharia, Compras e Assistência ganharam "Relatórios" → /relatorios?setor=… (tela geral já existente, agora abre direto no setor). Comercial já tinha /crm/relatorios. RH e Cadastros ainda não têm.

## Próximos
- Relatórios detalhados no mesmo formato para Compras, Produção, Comercial etc. (reaproveitar ResultadoRelatorio + exportarRelatorio).
