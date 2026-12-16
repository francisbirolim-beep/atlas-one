import assert from 'assert'
import fs from 'fs'
import { avisoRecebivel, dividirAlocacoes, normalizarFormasServidor, precisaRecebimentoComposto, recebivelVazio, validarLinhasPagamento, type LinhaPagamento } from '../lib/financeiroCheques'

// Migration só aditiva, sem acesso direto do navegador.
const sql = fs.readFileSync('supabase/migrations/20261216150000_financeiro_recebiveis_cheques_boletos_v1.sql', 'utf8')
assert(!/\bdrop\s+(table|column|function|policy)|\btruncate\b|\bdelete\s+from\b|\balter\s+table\s+public\.(?!financeiro_recebiveis)/i.test(sql), 'migration aditiva')
assert(/REVOKE ALL ON public\.financeiro_recebiveis FROM PUBLIC, anon, authenticated/.test(sql), 'só pelo backend')
assert((sql.match(/TO service_role;/g) || []).length === 2, 'RPCs só service_role')
assert(/'financeiro-recebiveis', 'financeiro-recebiveis', false/.test(sql), 'bucket privado')
// Regra do banco: cheque/boleto não baixa na hora; baixa só no "compensado".
assert(/if v_status = 'compensado' then[\s\S]*registrar_recebimento_cliente_parcelas/.test(sql), 'baixa ao compensar')

const cheque = (valor: string, extra: Partial<ReturnType<typeof recebivelVazio>> = {}): LinhaPagamento => ({
  forma: 'cheque', valor,
  recebivel: { ...recebivelVazio('2027-01-20'), banco: '001', numero: '000123', emitente_nome: 'Cliente Teste', ...extra },
})

// Exemplo do Francis: 40 mil, parte em dinheiro e o resto em vários cheques.
const linhas: LinhaPagamento[] = [{ forma: 'dinheiro', valor: '10000.00' }, cheque('10000.00'), cheque('10000.00', { numero: '000124', data_bom_para: '2027-02-20' }), cheque('10000.00', { numero: '000125', data_bom_para: '2027-03-20' })]
assert.equal(validarLinhasPagamento(linhas, 40000), null)
assert.equal(precisaRecebimentoComposto(linhas), true)
assert.match(validarLinhasPagamento(linhas, 39999.99) || '', /soma das formas/)
assert.match(validarLinhasPagamento([{ forma: 'dinheiro', valor: '100.00' }, cheque('100.00', { numero: '' })], 200) || '', /número do cheque/)
assert.match(validarLinhasPagamento([cheque('100.00', { data_bom_para: '' })], 100) || '', /data para depósito/)
assert.match(validarLinhasPagamento([{ forma: 'boleto_a_receber', valor: '100', recebivel: recebivelVazio('') }], 100) || '', /vencimento do boleto/)
assert.equal(validarLinhasPagamento([{ forma: 'boleto_a_receber', valor: '100', recebivel: recebivelVazio('2027-01-10') }], 100), null)
assert.match(validarLinhasPagamento([{ forma: 'outro', valor: '50' }, { forma: 'pix', valor: '50' }], 100) || '', /Outro/)

// Uma forma só que baixa na hora: continua no caminho antigo. Boleto já pago também.
assert.equal(precisaRecebimentoComposto([{ forma: 'pix', valor: '100' }]), false)
assert.equal(precisaRecebimentoComposto([{ forma: 'boleto', valor: '100' }]), false)
assert.equal(precisaRecebimentoComposto([cheque('100')]), true)

// Divisão: dinheiro cobre as primeiras parcelas; cheques cobrem o resto pela data.
const d = dividirAlocacoes(
  [{ conta_receber_id: 'p1', valor: 2000000 }, { conta_receber_id: 'p2', valor: 2000000 }],
  [{ forma: 'dinheiro', centavos: 1000000 }, { forma: 'cheque', centavos: 1500000, data: '2027-02-20' }, { forma: 'cheque', centavos: 1500000, data: '2027-01-20' }],
)
assert.deepEqual(d.imediatas, [{ conta_receber_id: 'p1', valor: 1000000 }])
assert.deepEqual(d.porForma.get(2), [{ conta_receber_id: 'p1', valor: 1000000 }, { conta_receber_id: 'p2', valor: 500000 }])
assert.deepEqual(d.porForma.get(1), [{ conta_receber_id: 'p2', valor: 1500000 }])
const soTudoCheque = dividirAlocacoes([{ conta_receber_id: 'p1', valor: 500 }], [{ forma: 'cheque', centavos: 500, data: '2027-01-01' }])
assert.deepEqual(soTudoCheque.imediatas, [])

// Avisos para o financeiro.
assert.equal(avisoRecebivel({ tipo: 'cheque', status: 'em_aberto', data_bom_para: '2026-12-20' }, '2026-12-20'), 'depositar')
assert.equal(avisoRecebivel({ tipo: 'cheque', status: 'em_aberto', data_bom_para: '2026-12-21' }, '2026-12-20'), null)
assert.equal(avisoRecebivel({ tipo: 'cheque', status: 'depositado', data_bom_para: '2026-12-20', data_deposito: '2026-12-20' }, '2026-12-22'), null)
assert.equal(avisoRecebivel({ tipo: 'cheque', status: 'depositado', data_bom_para: '2026-12-20', data_deposito: '2026-12-20' }, '2026-12-23'), 'conferir')
assert.equal(avisoRecebivel({ tipo: 'boleto', status: 'em_aberto', data_bom_para: '2026-12-20' }, '2026-12-21'), 'conferir')

// Servidor: normaliza valores e recusa cheque incompleto ou forma desconhecida.
const n = normalizarFormasServidor([{ forma: 'dinheiro', valor: '1234,5' }, { ...cheque('99.9'), recebivel: { ...cheque('99.9').recebivel!, emitente_documento: '123.456.789-00<x>' } }])
assert.equal(n.erro, undefined)
assert.equal(n.formas[0].valor, '1234.50')
assert.equal(n.formas[1].recebivel.emitente_documento, '123.456.789-00')
assert.ok(normalizarFormasServidor([{ forma: 'cheque', valor: '10', recebivel: { banco: 'x', data_bom_para: '2027-01-01' } }]).erro)
assert.ok(normalizarFormasServidor([{ forma: 'bitcoin', valor: '10' }]).erro)
assert.ok(normalizarFormasServidor([]).erro)

// API: recebimento simples segue a RPC antiga; composto usa a nova; arquivos presos à empresa.
const api = fs.readFileSync('app/api/financeiro/cliente-recebimento/route.ts', 'utf8')
assert(/registrar_recebimento_cliente_caixa_v1/.test(api) && /registrar_recebimento_cliente_servidor_v1/.test(api), 'caminho antigo preservado')
assert(/registrar_recebimento_cliente_composto_v1/.test(api) && /dividirAlocacoes/.test(api), 'caminho composto')
assert(/startsWith\(u\.empresa_id\+'\/'\)/.test(api), 'arquivo da empresa')
const fluxo = fs.readFileSync('app/api/financeiro/fluxo-caixa/route.ts', 'utf8')
assert(/rcb-/.test(fluxo) && /reservadoConta/.test(fluxo), 'fluxo com cheques/boletos previstos sem contar duas vezes')
console.log('ok cheques e boletos')
