# Cheques e boletos a compensar (16/12/2026)

Pedido do Francis: cliente pagou a conta (ex.: R$ 40 mil) com uma parte em dinheiro e o resto em vários cheques; boletos seguem a mesma regra.

## Regra (igual ao banco)
- Dinheiro, PIX, cartão, transferência e "boleto já pago" dão baixa na hora, como antes.
- Cheque e boleto (aguarda pagamento) ficam registrados no cliente e RESERVAM o valor das parcelas, mas a parcela continua em aberto.
- O financeiro confirma em Financeiro › Cheques e boletos: "Compensou"/"Foi pago" faz a baixa (recebimento normal na data da compensação). "Voltou (devolvido)" ou "Cancelar boleto" só liberam a reserva; a parcela continua em aberto.
- Avisos: cheque na data "bom para" → depositar; cheque depositado há 3 dias ou mais, ou boleto vencido há 1 dia ou mais → conferir no extrato. Faixa de aviso no Fluxo de Caixa e no Contas a Receber.
- Fluxo de Caixa: previsto na data do cheque/vencimento do boleto; o valor reservado sai do previsto da parcela (não conta duas vezes); realizado só quando compensa.

## Onde
- Recebimento por parcelas (/clientes/[id]/financeiro/recebimento, também pelo Caixa e Contas a Receber): bloco "Como o cliente pagou". Cheque: banco, agência, conta, número, emitente, CPF/CNPJ, bom para, emissão, observação, foto frente e verso. Boleto: vencimento, emissão, banco, número, observação, PDF ou foto. Parcelas mostram o valor "em cheque/boleto aguardando compensar".
- Uma forma só que baixa na hora segue exatamente o caminho antigo (RPCs registrar_recebimento_cliente_servidor_v1 / _caixa_v1).
- Com cheque/boleto ou várias formas: RPC registrar_recebimento_cliente_composto_v1. O que é pago na hora cobre as primeiras parcelas; cada cheque/boleto cobre o restante pela data (lib/financeiroCheques.ts › dividirAlocacoes). No Caixa, cheque gera movimento "Cheque a compensar" (fica fisicamente no caixa); boleto não.
- Tela /financeiro/cheques ("Cheques e boletos"), RPC atualizar_recebivel_status_v1 com histórico em financeiro_recebiveis_historico.
- Permissões: consultar = financeiro.contas_receber.consultar (Caixa, Financeiro) ou recebimento de vendas; movimentar = financeiro.contas_receber.receber (edição) no Caixa ou Financeiro.

## Banco
- Migration aditiva 20261216150000_financeiro_recebiveis_cheques_boletos_v1 (aplicada em 16/12/2026): tabelas financeiro_recebiveis e financeiro_recebiveis_historico (RLS ligada, só service_role), bucket privado financeiro-recebiveis, função private.recebiveis_pendentes_por_conta e 2 RPCs só service_role.
- Teste transacional real (desfeito): dinheiro 100 baixou na hora, cheque 200 e boleto 50 reservados, excesso bloqueado, cheque compensado baixou 200.
- Rollback: drop das 3 funções, das 2 tabelas e do bucket. Nada existente foi alterado.

## Limites conhecidos
- A central da venda (VendaObraCentral, recebimento por venda) ainda registra cheque só como valor, sem os dados.
- Compensado é final: se um cheque compensado voltar depois, estornar pelo recebimento.
- Cheques/boletos em aberto com data anterior ao período não aparecem como previstos no Fluxo (aparecem nos avisos).
