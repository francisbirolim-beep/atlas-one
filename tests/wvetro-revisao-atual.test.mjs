import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const contexto = read('lib/wvetroContextoOrcamentos.ts').replace(/^import .*$/m, '').replace('export async', 'async')
const numerica = read('app/api/integracoes/wvetro/orcamentos/sincronizar-numero/route.ts').split('const existentes=await')[1].split('const outroCliente')[0]
const fallback = read('app/api/integracoes/wvetro/orcamentos/candidatos-cliente/route.ts').split('async function garantirOrcamentoFallback')[1].split('const itens =')[0]
const compile = (code, db) => Function('supabaseAdmin', 'db', 'txt', 'return (' + stripTypeScriptTypes('function factory(){' + code + '\n}') + ')()')(db, db, String)

for (const inverso of [true, false]) {
  test('seleção nas duas ordens: inverso=' + inverso, async () => {
    const anterior = { id: 'antigo', empresa_id: 'e', revisao_atual: false, cliente_id: 'c', wvetro_fluxo: {numero:'123'}, itens: [{medida: 10}] }
    const atual = { ...anterior, id: 'atual', revisao_atual: true, itens: [{medida: 20}] }
    const rows = inverso ? [atual, anterior] : [anterior, atual]
    const historico = structuredClone(anterior)
    const db = {from: () => {
      let selecionados = rows.slice()
      let refs = false
      const q = {
        select(campos) { refs = campos.includes('numero_ref:'); return q },
        eq(k,v) {selecionados = selecionados.filter(r=>r[k] === v); return q},
        in(k,vs) {selecionados = selecionados.filter(r=>vs.includes(r[k])); return q},
        neq(k,v) {selecionados = selecionados.filter(r=>r[k] !== v); return q},
        contains(k,v) {selecionados = selecionados.filter(r=>Object.entries(v).every(([key,val])=>r[k][key] === val));return q},
        order() {return q}, range(){return q},limit(){return q},
        then(resolve) {resolve({ data: refs ? selecionados.map(r=>({...r,numero_ref:r.wvetro_fluxo.numero})) : selecionados, error: null })},
        insert(){assert.fail('inserção operacional inesperada')}, update(){assert.fail('alteração de registro já vinculado')}
      }
      return q
    }}
    const carregar = compile(contexto + '\nreturn carregarOrcamentosContextoWVetro', db)
    const buscar = compile('return async function(numero,u){const existentes=await '+numerica+'return anterior.id}',db)
    const vincular = compile('return async function'+fallback+'throw Error("inserção inesperada")}',db)
    for(let rodada=0;rodada<2;rodada++) {
      assert.deepEqual((await carregar('e', new Set(['123']))).map(r=>r.id), ['atual'])
      assert.equal(await buscar('123',{empresa_id:'e'}), 'atual')
      assert.equal(await vincular({empresa_id:'e'}, {id:'c'}, {numero_wvetro:'123'}),'atual')
      assert.deepEqual(anterior, historico)
      assert.equal(rows.length,2)
    }
  })
}
