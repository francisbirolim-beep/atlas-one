import assert from 'node:assert/strict'
import {consolidarMetas,progressoMeta,periodoMeta,avaliarMetas,prepararGravacaoMeta,listarConfiguracoesMetas,painelMetas,configurarAgendaMetas,entregasMetas,relatorioGeralMetas,restaurarMetasDemo,simularEnvioMetas,salvarMetaAutorizada,consultarMetasAutorizadas,resolverAtorMetas,atenderMetas,executarRelatoriosTeste} from '../lib/metasComerciais.ts'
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

const master={empresaId:'a',usuarioId:'m',papel:'master'}
const vendedor={empresaId:'a',usuarioId:'u',papel:'vendedor',vendedorId:'g'}
const membros=[{empresaId:'a',vendedorId:'g',ativo:true},{empresaId:'b',vendedorId:'x',ativo:true}]
const entrada={vendedorId:'g',frequencia:'semanal',inicio:'2026-12-07',alvos:{visitas:20,valorVendido:100000},revisaoEsperada:0}
const cfg=prepararGravacaoMeta(master,membros,[],entrada)
assert.equal(cfg.revisao,1)
assert.equal(cfg.empresaId,'a')
assert.equal(prepararGravacaoMeta(master,membros,[cfg],{...entrada,revisaoEsperada:1}).revisao,2)
assert.throws(()=>prepararGravacaoMeta(master,membros,[cfg],entrada),/revisão/)
assert.throws(()=>prepararGravacaoMeta(vendedor,membros,[],entrada),/Acesso/)
assert.throws(()=>prepararGravacaoMeta(master,membros,[],{...entrada,vendedorId:'x'}),/Acesso/)
assert.throws(()=>prepararGravacaoMeta(master,membros,[],{...entrada,inicio:'2026-12-08'}),/Início/)
assert.throws(()=>prepararGravacaoMeta(master,membros,[],{...entrada,alvos:{visitas:-1}}),/Alvo/)
assert.throws(()=>prepararGravacaoMeta(master,membros,[],{...entrada,alvos:{invalido:1}}),/Alvo/)
const outros=[cfg,{...cfg,vendedorId:'f'},{...cfg,empresaId:'b'}]
assert.equal(listarConfiguracoesMetas(master,outros).length,2)
assert.equal(listarConfiguracoesMetas(vendedor,outros).length,1)
const copia=listarConfiguracoesMetas(vendedor,outros)[0];copia.alvos.visitas=999
assert.equal(cfg.alvos.visitas,20)
console.log('PASS: configuração individual, revisão e isolamento de empresa/vendedor.')

const dados={visitas:[{...v,data:'2026-12-08',empresaId:'a'},{...v,data:'2026-12-08',empresaId:'b'},{...v,id:'future',data:'2026-12-12',empresaId:'a'}],orcamentos:[{...o,data:'2026-12-08',empresaId:'a'}],vendas:[{...s,data:'2026-12-08',empresaId:'a'}]}
const membros2=[...membros,{empresaId:'a',vendedorId:'f',ativo:true}]
const pg=painelMetas(vendedor,membros2,outros,dados,'semanal','2026-12-09')
assert.equal(pg.linhas.length,1)
assert.equal(pg.linhas[0].real.visitas,1)
assert.equal(pg.linhas[0].indicadores[0].meta,20)
assert.equal(painelMetas(master,membros2,outros,dados,'semanal','2026-12-09').linhas.length,2)
console.log('PASS: painel por vendedor, tenant e corte temporal.')

const destinatarios=[{empresaId:'a',usuarioId:'m',ativo:true,podeReceberRelatorioGeral:true},{empresaId:'a',usuarioId:'gerente',ativo:true,podeReceberRelatorioGeral:true},{empresaId:'b',usuarioId:'outro',ativo:true,podeReceberRelatorioGeral:true}]
const agenda=configurarAgendaMetas(master,destinatarios,{frequencia:'semanal',dia:1,horario:'08:00',destinatarios:['m','gerente','m'],ativo:true})
assert.equal(agenda.destinatarios.length,2)
assert.throws(()=>configurarAgendaMetas(vendedor,destinatarios,agenda),/Acesso/)
assert.throws(()=>configurarAgendaMetas(master,destinatarios,{...agenda,destinatarios:['outro']}),/autorização/)
assert.equal(entregasMetas(agenda,destinatarios,'2026-12-14','07:59',new Set()).length,0)
const entregas=entregasMetas(agenda,destinatarios,'2026-12-14','08:01',new Set())
assert.equal(entregas.length,2)
assert.deepEqual(entregas[0].periodo,{inicio:'2026-12-07',fim:'2026-12-13'})
assert.equal(entregasMetas(agenda,destinatarios,'2026-12-14','09:00',new Set([entregas[0].chave])).length,1)
assert.equal(entregasMetas(agenda,destinatarios.filter(d=>d.usuarioId!=='gerente'),'2026-12-14','09:00',new Set()).length,1)
const agendaMensal=configurarAgendaMetas(master,destinatarios,{...agenda,frequencia:'mensal',dia:31})
assert.deepEqual(entregasMetas(agendaMensal,destinatarios,'2027-02-28','08:00',new Set())[0].periodo,{inicio:'2027-01-01',fim:'2027-01-31'})
console.log('PASS: agenda semanal/mensal, destinatários, revogação e idempotência.')

const rg=relatorioGeralMetas(master,membros2,[cfg],dados,'semanal','2026-12-09')
assert.equal(rg.totais[0].realTotal,1)
assert.equal(rg.totais[0].meta,20)
assert.equal(rg.totais[0].vendedoresSemMeta,1)
assert.throws(()=>relatorioGeralMetas(vendedor,membros2,[cfg],dados,'semanal','2026-12-09'),/Acesso/)
const dados2={...dados,visitas:[...dados.visitas,{...v,id:'f1',vendedorId:'f',empresaId:'a',data:'2026-12-08'}]}
const rg2=relatorioGeralMetas(master,membros2,[cfg],dados2,'semanal','2026-12-09')
assert.equal(rg2.totais[0].realTotal,2)
assert.equal(rg2.totais[0].real,1)
assert.equal(rg2.totais[0].percentual,5)
console.log('PASS: relatório Master e denominador comparável.')

const salvo=JSON.stringify({versao:1,configs:[cfg],agendas:[agenda]})
assert.equal(restaurarMetasDemo(salvo,master,membros,destinatarios).configs[0].alvos.visitas,20)
assert.equal(restaurarMetasDemo(salvo,master,membros,destinatarios).agendas[0].destinatarios.length,2)
assert.equal(restaurarMetasDemo('{',master,membros,destinatarios),null)
assert.equal(restaurarMetasDemo(JSON.stringify({versao:1,configs:[cfg,cfg],agendas:[]}),master,membros,destinatarios),null)
assert.equal(restaurarMetasDemo(JSON.stringify({versao:1,configs:[{...cfg,empresaId:'b'}],agendas:[]}),master,membros,destinatarios),null)
assert.equal(restaurarMetasDemo(salvo,master,membros,[]),null)
console.log('PASS: restauração de prévia, corrupção, duplicidade e isolamento.')

const sim=simularEnvioMetas(master,agenda,destinatarios,membros2,[cfg],dados,'2026-12-14','08:00',[])
assert.equal(sim.length,2)
assert.equal(sim[0].estado,'simulada')
assert.equal(sim[0].relatorio.totais[0].realTotal,2)
assert.deepEqual(sim[0].periodo,{inicio:'2026-12-07',fim:'2026-12-13'})
assert.equal(simularEnvioMetas(master,agenda,destinatarios,membros2,[cfg],dados,'2026-12-14','09:00',sim).length,0)
assert.throws(()=>simularEnvioMetas(vendedor,agenda,destinatarios,membros2,[cfg],dados,'2026-12-14','08:00',[]),/Acesso/)
console.log('PASS: geração e entrega simulada do relatório encerrado.')

const registros=[]
const chamadas=[]
const repo={
 async listarMembros(empresa){chamadas.push(empresa);return membros2.filter(m=>m.empresaId===empresa)},
 async listarConfigs(empresa,vendedor){chamadas.push([empresa,vendedor]);return registros.filter(c=>c.empresaId===empresa&&(!vendedor||vendedor===c.vendedorId))},
 async gravarSeRevisao(c,r){const i=registros.findIndex(x=>x.empresaId===c.empresaId&&x.vendedorId===c.vendedorId&&x.frequencia===c.frequencia&&x.inicio===c.inicio);if((registros[i]?.revisao??0)!==r)return false;if(i<0)registros.push(c);else registros[i]=c;return true}
}
await salvarMetaAutorizada(master,repo,entrada)
await assert.rejects(()=>salvarMetaAutorizada(vendedor,repo,entrada),/Acesso/)
await assert.rejects(()=>salvarMetaAutorizada(master,repo,entrada),/revisão/)
const concorrentes=await Promise.allSettled([salvarMetaAutorizada(master,repo,{...entrada,revisaoEsperada:1}),salvarMetaAutorizada(master,repo,{...entrada,revisaoEsperada:1})])
assert.equal(concorrentes.filter(x=>x.status==='fulfilled').length,1)
assert.equal((await consultarMetasAutorizadas(vendedor,repo))[0].revisao,2)
assert.deepEqual(chamadas.at(-1),['a','g'])
assert.equal((await consultarMetasAutorizadas({...vendedor,empresaId:'b'},repo)).length,0)
console.log('PASS: serviço assíncrono, escopo de consulta e concorrência.')

const sessao={usuarioId:'u',empresaId:'a',role:'funcionario',ativo:true}
const vinculos=[{usuarioId:'u',empresaId:'a',vendedorId:'g',ativo:true},{usuarioId:'u',empresaId:'b',vendedorId:'x',ativo:true}]
assert.deepEqual(resolverAtorMetas(sessao,vinculos),vendedor)
assert.throws(()=>resolverAtorMetas({...sessao,ativo:false},vinculos),/Sessão/)
assert.throws(()=>resolverAtorMetas(sessao,[vinculos[1]]),/Acesso/)
assert.throws(()=>resolverAtorMetas(sessao,[...vinculos,{...vinculos[0],vendedorId:'f'}]),/Acesso/)
assert.throws(()=>resolverAtorMetas(null,vinculos),/Sessão/)
assert.deepEqual(resolverAtorMetas({...sessao,usuarioId:'m',role:'master'},[]),master)
console.log('PASS: identidade confirmada, vínculo único e isolamento de empresa.')

const deps={repositorio:repo,async confirmarSessao(token){return token==='m'?{...sessao,usuarioId:'m',role:'master'}:token==='v'?sessao:null},async listarVinculos(){return vinculos}}
const requisicao=(token,body)=>new Request('https://example.test/metas?empresaId=b',{method:body?'POST':'GET',headers:token?{authorization:'Bearer '+token}:{},...(body?{body:JSON.stringify(body)}:{})})
assert.equal((await atenderMetas(requisicao(null),deps)).status,401)
assert.equal((await atenderMetas(requisicao('inv'),deps)).status,401)
assert.equal((await atenderMetas(requisicao('v',{...entrada,papel:'master'}),deps)).status,403)
assert.equal((await atenderMetas(requisicao('m',{...entrada,empresaId:'b'}),deps)).status,400)
assert.equal((await atenderMetas(requisicao('m',entrada),deps)).status,409)
const resp=await atenderMetas(requisicao('m',{...entrada,revisaoEsperada:2}),deps)
assert.equal(resp.status,200)
assert.equal((await resp.json()).config.empresaId,'a')
const get=await atenderMetas(requisicao('v'),deps)
assert.equal(get.headers.get('cache-control'),'no-store')
assert.equal((await get.json()).configs[0].vendedorId,'g')
assert.equal((await atenderMetas(requisicao('m'),{...deps,confirmarSessao:async()=>{throw Error('segredo')}})).status,500)
console.log('PASS: fronteira HTTP, sessão, falsificação de papel/empresa, conflito e cache.')

const escopos=[]
const depsPainel={...deps,async consultarDados(empresa,vendedor,periodo){escopos.push({empresa,vendedor,periodo});return dados2}}
const reqPainel=(token,modo,frequencia='semanal',referencia='2026-12-09')=>new Request('https://example.test/metas?modo='+modo+'&frequencia='+frequencia+'&referencia='+referencia+'&vendedorId=f&empresaId=b',{headers:{authorization:'Bearer '+token}})
const painelHttp=await atenderMetas(reqPainel('v','painel'),depsPainel)
assert.equal(painelHttp.status,200)
assert.deepEqual((await painelHttp.json()).linhas.map(l=>l.vendedorId),['g'])
assert.deepEqual(escopos[0],{empresa:'a',vendedor:'g',periodo:{inicio:'2026-12-07',fim:'2026-12-13'}})
assert.equal((await atenderMetas(reqPainel('v','geral'),depsPainel)).status,403)
assert.equal(escopos.length,1)
const geralHttp=await atenderMetas(reqPainel('m','geral'),depsPainel)
assert.equal(geralHttp.status,200)
assert.equal((await geralHttp.json()).totais[0].realTotal,2)
assert.equal(escopos[1].vendedor,undefined)
assert.equal((await atenderMetas(reqPainel('m','geral','diaria'),depsPainel)).status,400)
assert.equal((await atenderMetas(reqPainel('m','geral','mensal','2026-02-30'),depsPainel)).status,400)
assert.equal((await atenderMetas(reqPainel('m','geral'),deps)).status,503)
console.log('PASS: HTTP painel individual e geral, escopo confirmado e validação de período.')

const agendasHttp=[]
const depsAgenda={...deps,agendas:{async listarDestinatarios(){return destinatarios},async listarAgendas(){return agendasHttp},async gravarAgenda(a){agendasHttp.push(a)}}}
const reqAgenda=(token,body)=>new Request('https://example.test/metas?modo=agenda&empresaId=b',{method:body?'POST':'GET',headers:{authorization:'Bearer '+token},...(body?{body:JSON.stringify(body)}:{})})
const entradaAgenda={frequencia:'semanal',dia:1,horario:'08:00',destinatarios:agenda.destinatarios,ativo:true}
assert.equal((await atenderMetas(reqAgenda('v'),depsAgenda)).status,403)
assert.equal((await atenderMetas(reqAgenda('v',entradaAgenda),depsAgenda)).status,403)
assert.equal((await atenderMetas(reqAgenda('m',{...entradaAgenda,empresaId:'b'}),depsAgenda)).status,400)
assert.equal((await atenderMetas(reqAgenda('m',{...entradaAgenda,destinatarios:['outro']}),depsAgenda)).status,403)
assert.equal((await atenderMetas(reqAgenda('m',{...entradaAgenda,horario:'25:00'}),depsAgenda)).status,400)
assert.equal((await atenderMetas(reqAgenda('m',entradaAgenda),depsAgenda)).status,200)
const agGET=await atenderMetas(reqAgenda('m'),depsAgenda)
assert.equal(agGET.status,200)
assert.equal((await agGET.json()).agendas[0].empresaId,'a')
assert.equal((await atenderMetas(reqAgenda('m'),deps)).status,503)
console.log('PASS: HTTP agenda Master, destinatários e isolamento.')

const fila=new Map()
const repoExecutor={...repo,...depsAgenda.agendas,async listarAgendas(){return [agenda,{...agenda,empresaId:'b'}]},async registrarSeNovo(r){if(fila.has(r.chave))return false;fila.set(r.chave,r);return true}}
assert.equal((await executarRelatoriosTeste(master,repoExecutor,async()=>dados2,new Date('2026-12-14T10:59:00Z'))).length,0)
const executar=()=>executarRelatoriosTeste(master,repoExecutor,async()=>dados2,new Date('2026-12-14T11:00:00Z'))
const execucoes=await Promise.all([executar(),executar()])
assert.equal(execucoes.flat().length,2)
assert.equal(fila.size,2)
assert.equal((await executar()).length,0)
assert.ok([...fila.values()].every(r=>r.empresaId==='a'&&r.estado==='simulada'))
await assert.rejects(()=>executarRelatoriosTeste(vendedor,repoExecutor,async()=>dados2,new Date()),/Acesso/)
console.log('PASS: executor simulado, horário São Paulo, concorrência e empresa.')
