# Cheques no recebimento (16/12/2026)

Pedido do Francis: cliente pagou a conta (ex.: R$ 40 mil) com uma parte em dinheiro e o resto em vários cheques.

## Regra
- O cheque abate a dívida do cliente na hora do recebimento.
- No Fluxo de Caixa ele fica PREVISTO na data "bom para" e vira REALIZADO na data em que compensa. A parte em cheque não conta como realizada na data do recebimento.
- Cheque devolvido reabre a dívida num título novo no Contas a Receber ("Cheque devolvido nº X - banco"), com vencimento na data da devolução. Recebimentos e parcelas antigos não mudam.

## Onde
- Recebimento por parcelas (/clientes/[id]/financeiro/recebimento, também pelo Caixa e Contas a Receber): bloco "Como o cliente pagou" com várias formas. Cada cheque: banco, agência, conta, número, emitente, CPF/CNPJ, bom para, emissão, observação e foto da frente e do verso (compactada no navegador, bucket privado financeiro-cheques).
- Uma forma só e sem cheque segue exatamente o caminho antigo (RPCs registrar_recebimento_cliente_servidor_v1 / _caixa_v1).
- Várias formas ou cheque: RPC nova registrar_recebimento_cliente_composto_v1 (mesma baixa registrar_recebimento_cliente_parcelas, forma "multiplo" + financeiro_recebimento_formas, cheques e, no Caixa, um movimento por forma), tudo numa transação.
- Tela /financeiro/cheques (menu Financeiro › Cheques): a cair, em carteira, depositados, compensados, devolvidos; ações Depositei, Compensou, Voltou (devolvido), Repassei, Voltar para a carteira; incluir/trocar foto. RPC atualizar_cheque_status_v1 com histórico em financeiro_cheques_historico.
- Permissões: consultar = financeiro.contas_receber.consultar (Caixa, Financeiro) ou recebimento de vendas; registrar = mesma do recebimento; movimentar = financeiro.contas_receber.receber (edição) no Caixa ou Financeiro.

## Banco
- Migration aditiva 20261216150000_financeiro_cheques_recebimento_v1: tabelas financeiro_cheques e financeiro_cheques_historico (RLS ligada, só service_role), bucket privado financeiro-cheques, 2 RPCs só service_role.
- Rollback: drop das 2 funções, das 2 tabelas e do bucket. Nada existente é alterado.

## Limites conhecidos
- A central da venda (VendaObraCentral, recebimento multiforma por venda) ainda registra cheque só como valor, sem os dados.
- Recebimento todo em cheque não aparece como linha "Recebimentos" no Fluxo; a classificação DRE dele é feita quando houver parte em outra forma.
- Cheque repassado a terceiro não gera entrada no Fluxo (o pagamento ao terceiro deve ser lançado no Contas a Pagar).
