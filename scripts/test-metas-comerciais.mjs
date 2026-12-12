import assert from 'node:assert/strict'
import {consolidarMetas,progressoMeta,periodoMeta,avaliarMetas} from '../lib/metasComerciais.ts'
const p={inicio:'2026-12-01',fim:'2026-12-31'}
const data='2026-12-05'
const v={id:'v',vendedorId:'g',data,salva:true,foto:true,gps:false,endereco:'Rua A'}
const o={id:'o',vendedorId:'g',data,centavos:10000000,valido:true}
const s={id:'s',orcamentoId:'o',vendedorId:'g',data,centavos:1000000,confirmada:true}
assert.equal(consolidarMetas(p,[v,v],[o],[s]).visitas,1)
assert.equal(consolidarMetas(p,[{...v,foto:false}],[o],[s]).visitas,0)
assert.equal(consolidarMetas(p,[{...v,endereco:'',gps:true}],[o],[s]).visitas,1)
assert.equal(consolidarMetas(p,[{...v,endereco:''}],[o],[s]).visitas,0)
assert.equal(consolidarMetas(p,[],[o],[s]).conversaoFinanceira,10)
assert.equal(consolidarMetas(p,[],[{...o,vendedorId:'f'}],[s],'g').orcamentos,0)
assert.equal(consolidarMetas(p,[],[{...o,vendedorId:'f'}],[s],'f').orcamentos,1)
assert.equal(consolidarMetas(p,[],[o],[{...s,data:'2027-01-01'}]).razaoFluxo,0)
assert.equal(consolidarMetas(p,[],[o],[{...s,data:'2027-01-01'}]).conversaoFinanceira,10)
assert.equal(consolidarMetas(p,[],[],[]).conversaoQuantidade,null)
assert.throws(()=>consolidarMetas(p,[],[o,{...o,vendedorId:'f'}],[]))
assert.throws(()=>consolidarMetas(p,[],[{...o,centavos:-1}],[]))
assert.deepEqual(progressoMeta(120,100),{real:120,meta:100,percentual:120,faltante:0,superado:20})
assert.equal(progressoMeta(0,null).percentual,null)
console.log('PASS: metas, visita GPS/manual, foto, deduplicação, reatribuição, valores e conversão.')

assert.deepEqual(periodoMeta('2026-12-12','semanal'),{inicio:'2026-12-07',fim:'2026-12-13'})
assert.deepEqual(periodoMeta('2027-01-01','semanal'),{inicio:'2026-12-28',fim:'2027-01-03'})
assert.deepEqual(periodoMeta('2028-02-29','mensal'),{inicio:'2028-02-01',fim:'2028-02-29'})
assert.throws(()=>periodoMeta('2026-02-30','mensal'))
const real={visitas:5,orcamentos:0,vendas:0,valorOrcado:0,valorVendido:0}
const semana=periodoMeta('2026-12-09','semanal')
assert.equal(avaliarMetas(real,{visitas:20},semana,'2026-12-09')[0].status,'atrasada')
assert.equal(avaliarMetas(real,{visitas:20},semana,'2026-12-06')[0].status,'no_ritmo')
assert.equal(avaliarMetas(real,{visitas:20},semana,'2026-12-13')[0].status,'nao_atingida')
assert.equal(avaliarMetas(real,{visitas:5},semana,'2026-12-13')[0].status,'atingida')
assert.equal(avaliarMetas(real,{},semana,'2026-12-13')[0].status,'sem_meta')
console.log('PASS: períodos semanais/mensais e alertas de ritmo.')
