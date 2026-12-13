import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {abrirRepositorioMetasTeste} from './metas-repositorio-sqlite.mjs'
import {salvarMetaAutorizada,consultarMetasAutorizadas,salvarAgendaAutorizada,consultarAgendasAutorizadas,executarRelatoriosTeste} from '../lib/metasComerciais.ts'
const dir=mkdtempSync(join(tmpdir(),'atlas-metas-'))
const arquivo=join(dir,'teste.sqlite')
const membros=[{empresaId:'a',vendedorId:'g',ativo:true},{empresaId:'b',vendedorId:'g',ativo:true}]
const master={empresaId:'a',usuarioId:'m',papel:'master'}
const entrada={vendedorId:'g',frequencia:'semanal',inicio:'2026-12-07',alvos:{visitas:20},revisaoEsperada:0}
const destinatarios=[{empresaId:'a',usuarioId:'m',ativo:true,podeReceberRelatorioGeral:true},{empresaId:'a',usuarioId:'gerente',ativo:true,podeReceberRelatorioGeral:true},{empresaId:'b',usuarioId:'x',ativo:true,podeReceberRelatorioGeral:true}]
let repo=abrirRepositorioMetasTeste(arquivo,membros,destinatarios)
try{
 await salvarMetaAutorizada(master,repo,entrada)
 await salvarMetaAutorizada({...master,empresaId:'b'},repo,{...entrada,alvos:{visitas:10}})
 const ag={frequencia:'semanal',dia:1,horario:'08:00',destinatarios:['m','gerente'],ativo:true}
 await salvarAgendaAutorizada(master,repo,ag)
 await salvarAgendaAutorizada(master,repo,{...ag,frequencia:'mensal',dia:31})
 await assert.rejects(()=>salvarAgendaAutorizada(master,repo,{...ag,destinatarios:['x']}),/autorização/)
 repo.close();repo=abrirRepositorioMetasTeste(arquivo,membros,destinatarios)
 assert.equal((await consultarAgendasAutorizadas(master,repo)).length,2)
 assert.equal((await consultarAgendasAutorizadas({...master,empresaId:'b'},repo)).length,0)
 await assert.rejects(()=>consultarAgendasAutorizadas({...master,papel:'vendedor',vendedorId:'g'},repo),/Acesso/)
 await salvarAgendaAutorizada(master,repo,{...ag,horario:'09:15'})
 assert.equal((await consultarAgendasAutorizadas(master,repo)).find(a=>a.frequencia==='semanal').horario,'09:15')
 console.log('PASS: agenda persistente, atualização, múltiplos destinatários e isolamento.')
 assert.equal((await consultarMetasAutorizadas(master,repo))[0].alvos.visitas,20)
 assert.equal((await consultarMetasAutorizadas({...master,empresaId:'b'},repo))[0].alvos.visitas,10)
 const repo2=abrirRepositorioMetasTeste(arquivo,membros)
 try{const results=await Promise.allSettled([salvarMetaAutorizada(master,repo,{...entrada,revisaoEsperada:1}),salvarMetaAutorizada(master,repo2,{...entrada,revisaoEsperada:1})]);assert.equal(results.filter(x=>x.status==='fulfilled').length,1)}finally{repo2.close()}
 assert.equal((await consultarMetasAutorizadas(master,repo))[0].revisao,2)
 await assert.rejects(()=>salvarMetaAutorizada({...master,papel:'vendedor',vendedorId:'g'},repo,entrada),/Acesso/)
 const dados={visitas:[],orcamentos:[],vendas:[]}
 const instante=new Date('2026-12-14T12:15:00Z')
 const segundo=abrirRepositorioMetasTeste(arquivo,membros,destinatarios)
 try{
  const resultados=await Promise.all([repo,segundo].map(r=>executarRelatoriosTeste(master,r,async()=>dados,instante)))
  assert.equal(resultados.flat().length,2)
 }finally{segundo.close()}
 repo.close();repo=abrirRepositorioMetasTeste(arquivo,membros,destinatarios)
 assert.equal((await repo.listarEntregas('a')).length,2)
 assert.equal((await repo.listarEntregas('b')).length,0)
 assert.equal((await executarRelatoriosTeste(master,repo,async()=>dados,instante)).length,0)
 const registro=(await repo.listarEntregas('a'))[0]
 assert.equal(await repo.registrarSeNovo({...registro,usuarioId:'x'}),false)
 assert.ok((await repo.listarEntregas('a')).every(r=>r.estado==='simulada'))
 console.log('PASS: fila persistente, concorrência entre conexões, retomada e destinatário autorizado.')
 console.log('PASS: SQLite isolado, persistência após reabertura, tenant e CAS atômico.')
}finally{repo.close();rmSync(dir,{recursive:true,force:true})}
