const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const mod={exports:{}}
const js=ts.transpileModule(fs.readFileSync('lib/enderecoObra.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
new Function('module','exports',js)(mod,mod.exports)
const {dadosLocalizacaoObra,registrarFeedbackLocalizacao}=mod.exports
const a=dadosLocalizacaoObra({endereco:'Rua A, 50',numero_endereco:'50',cidade:'José Bonifácio',uf:'SP',observacoes:registrarFeedbackLocalizacao('Manter acesso lateral','-21.052812,-49.690112')})
const b=dadosLocalizacaoObra({endereco:'Rua B',numero_endereco:'70',cidade:'Planalto',uf:'SP'})
assert.equal(new URL(a.url).searchParams.get('query'),'-21.052812,-49.690112')
assert.equal(new URL(a.rota).searchParams.get('destination'),'-21.052812,-49.690112')
assert.equal(new URL(b.url).searchParams.get('query'),'Rua B, 70, Planalto, SP, Brasil')
assert.equal(b.coordenadas,null)
assert.equal(dadosLocalizacaoObra({cidade:'Planalto'}).url,null)
for(const endereco of ['Rua, Sn','Avenida, S/N','Zona rural','Sítio','Endereço a confirmar','Sem endereço','Estrada']) assert.equal(dadosLocalizacaoObra({endereco,cidade:'José Bonifácio',uf:'SP'}).url,null,endereco)
assert.ok(dadosLocalizacaoObra({endereco:'Sítio São Domingos',cidade:'Nipoã',uf:'SP'}).url)
assert.ok(dadosLocalizacaoObra({endereco:'Rua, Sn',observacoes:'Localização: -21,-49'}).url)

assert.equal(dadosLocalizacaoObra({observacoes:'GPS rejeitado pelo usuário: -21.052812,-49.690112'}).url,null)
assert.equal(dadosLocalizacaoObra({observacoes:'Localização: 999,999'}).url,null)
assert.ok(dadosLocalizacaoObra({observacoes:'Localização: -21,-49'}).url)
for(const [file,marker] of [['components/clientes/CadastroCliente360.tsx','<LocalizacaoObra obra={obra}/>'],['components/clientes/Cliente360DashboardV2.tsx','<LocalizacaoObra obra={o}/>'],['components/clientes/Cliente360Dashboard.tsx','<LocalizacaoObra obra={o}/>'],['app/obras/[id]/page.tsx','<LocalizacaoObra obra={obra}/>']])assert.ok(fs.readFileSync(file,'utf8').includes(marker),file)
console.log('PASS: obras independentes, GPS rural, endereço aproximado, GPS rejeitado, Google Maps e cards Cliente 360.')
