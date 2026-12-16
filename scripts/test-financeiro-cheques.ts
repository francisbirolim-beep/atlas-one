import assert from 'assert'
import fs from 'fs'
import { normalizarFormasServidor, precisaRecebimentoComposto, validarLinhasPagamento, chequeVazio, type LinhaPagamento } from '../lib/financeiroCheques'

// Migration só aditiva, sem acesso direto do navegador.
const sql = fs.readFileSync('supabase/migrations/20261216150000_financeiro_cheques_recebimento_v1.sql', 'utf8')
assert(!/\bdrop\s+(table|column|function|policy)|\btruncate\b|\bdelete\s+from\b|\balter\s+table\s+public\.(?!financeiro_cheques)/i.test(sql), 'migration aditiva')
assert(/REVOKE ALL ON public\.financeiro_cheques FROM PUBLIC, anon, authenticated/.test(sql), 'cheques só pelo backend')
assert((sql.match(/TO service_role;/g) || []).length === 2, 'RPCs só service_role')
assert(/'financeiro-cheques', 'financeiro-cheques', false/.test(sql), 'bucket privado')

const cheque = (valor: string, extra: Partial<ReturnType<typeof chequeVazio>> = {}): LinhaPagamento => ({
  forma: 'cheque', valor,
  cheque: { ...chequeVazio('2027-01-15'), banco: '001', numero: '000123', emitente_nome: 'Cliente Teste', ...extra },
})

// Exemplo do Francis: 40 mil, parte em dinheiro e o resto em vários cheques.
const linhas: LinhaPagamento[] = [{ forma: 'dinheiro', valor: '10000.00' }, cheque('10000.00'), cheque('10000.00', { numero: '000124', data_bom_para: '2027-02-15' }), cheque('10000.00', { numero: '000125', data_bom_para: '2027-03-15' })]
assert.equal(validarLinhasPagamento(linhas, 40000), null)
assert.equal(precisaRecebimentoComposto(linhas), true)
assert.match(validarLinhasPagamento(linhas, 39999.99) || '', /soma das formas/)
assert.match(validarLinhasPagamento([{ forma: 'dinheiro', valor: '100.00' }, cheque('100.00', { numero: '' })], 200) || '', /número do cheque/)
assert.match(validarLinhasPagamento([cheque('100.00', { data_bom_para: '' })], 100) || '', /data para depósito/)
assert.match(validarLinhasPagamento([{ forma: 'outro', valor: '50' }, { forma: 'pix', valor: '50' }], 100) || '', /Outro/)

// Uma forma só, sem cheque: continua no caminho antigo.
assert.equal(precisaRecebimentoComposto([{ forma: 'pix', valor: '100' }]), false)
assert.equal(precisaRecebimentoComposto([cheque('100')]), true)

// Servidor: normaliza valores e recusa cheque incompleto ou forma desconhecida.
const n = normalizarFormasServidor([{ forma: 'dinheiro', valor: '1234,5' }, { ...cheque('99.9'), cheque: { ...cheque('99.9').cheque!, emitente_documento: '123.456.789-00<x>' } }])
assert.equal(n.erro, undefined)
assert.equal(n.formas[0].valor, '1234.50')
assert.equal(n.formas[1].cheque.emitente_documento, '123.456.789-00')
assert.ok(normalizarFormasServidor([{ forma: 'cheque', valor: '10', cheque: { banco: 'x' } }]).erro)
assert.ok(normalizarFormasServidor([{ forma: 'bitcoin', valor: '10' }]).erro)
assert.ok(normalizarFormasServidor([]).erro)

// API: recebimento simples segue a RPC antiga; composto usa a nova; fotos presas à empresa.
const api = fs.readFileSync('app/api/financeiro/cliente-recebimento/route.ts', 'utf8')
assert(/registrar_recebimento_cliente_caixa_v1/.test(api) && /registrar_recebimento_cliente_servidor_v1/.test(api), 'caminho antigo preservado')
assert(/registrar_recebimento_cliente_composto_v1/.test(api), 'caminho composto')
assert(/startsWith\(u\.empresa_id\+'\/'\)/.test(api), 'foto da empresa')
const fluxo = fs.readFileSync('app/api/financeiro/fluxo-caixa/route.ts', 'utf8')
assert(/chqp-/.test(fluxo) && /chq-/.test(fluxo) && /valorRealizado/.test(fluxo), 'fluxo com cheques previstos e compensados')
console.log('ok cheques')
