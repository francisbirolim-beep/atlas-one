import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

const source = readFileSync(new URL('../components/system/KanbanPageFixed.tsx', import.meta.url), 'utf8')
const start = source.indexOf('  const consultar = async')
const end = source.indexOf('  const [ativas,nulas', start)
const snippet = source.slice(start, end)
async function run({ superseded = false, fail = false } = {}) {
  let requests = 0
  let transferred = 0
  let active = 0
  let peak = 0
  const cargaId = {current: 1}
  const base = () => {
    let offset = 0
    const query = {
      order(){return query},range(a){offset=a;return query},
      is(){return query},in(){return query},or(){return query},gte(){return query},lt(){return query},lte(){return query},
      async then(resolve) {
        requests++
        active++
        peak = Math.max(peak, active)
        await new Promise(r=>setImmediate(r))
        if(superseded) cargaId.current = 2
        active--
        const data = offset < 2250 ? Array.from({length:750},(_,i)=>({id:offset+i})) : []
        transferred += data.length
        resolve({data,error:fail ? new Error('consulta falhou') : null})
      }
    }
    return query
  }
  const code = 'function build(){' + snippet + '\nreturn consultar}'
  const consultar = Function('base','cargaId','idCarga','modoHistorico','mesHistorico','mesLocalAtual','filtroDataDe','filtroDataAte',
    stripTypeScriptTypes(code) + '\nreturn build()')(base,cargaId,1,'atual','2026-12',()=> '2026-12','','')
  const results = await Promise.all(['abertas','nulas','historico','historico_sem_data','vendidos'].map(c=>consultar(['coluna'], c)))
  return {requests, transferred, peak, results}
}
test('carga atual mantém todas as páginas e os cinco grupos', async () => {
  const r = await run()
  assert.equal(r.requests,20)
  assert.equal(r.peak,5)
  assert.ok(r.results.every(x=>x.length===2250 && x[2249].id===2249))
})
test('troca de filtro encerra paginação antiga após as cinco consultas em voo', async () => {
  const r=await run({superseded:true})
  assert.equal(r.requests,5)
  assert.equal(r.transferred,3750)
  assert.ok(r.results.every(x=>x.length===0))
})
test('erro de carga vigente continua visível ao chamador', async () => {
  await assert.rejects(run({fail:true}), /consulta falhou/)
})
test('erro de carga superada não afeta a nova seleção', async () => {
  const r=await run({superseded:true,fail:true})
  assert.equal(r.requests,5)
})
