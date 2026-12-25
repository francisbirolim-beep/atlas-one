const fs=require('node:fs')
const assert=require('node:assert/strict')
const ts=require('typescript')
const {NextRequest}=require('next/server')
const route=fs.readFileSync('app/api/geocodificacao/municipios/route.ts','utf8')
const js=ts.transpileModule(route,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText
const mod={exports:{}}
new Function('require','exports','module',js)(x=>x==='@/lib/tenantServer'?{autenticarTenant:async()=>logado?{id:'u'}:null}:x.startsWith('@/lib/dados/')?require('../lib/dados/'+x.split('/').pop()):require(x),mod.exports,mod)
let logado=true
const get=q=>mod.exports.GET(new NextRequest('http://localhost/api/geocodificacao/municipios?'+q))
async function main(){
 const orig=global.fetch
 let chamadas=0
 global.fetch=async url=>{
  chamadas++
  if(url.includes('/localidades/'))return Response.json([{id:3525706,nome:'José Bonifácio'}])
  return Response.json({type:'FeatureCollection',features:[{type:'Feature',properties:{codarea:'3525706'},geometry:{type:'Polygon',coordinates:[[[-49,-21],[-49,-22],[-50,-22],[-49,-21]]]}}]})
 }
 assert.equal((await get('uf=XX')).status,400)
 assert.equal((await get('id=1')).status,400)
 assert.equal(chamadas,0)
 const rio=await (await get('bairros=3549805')).json()
 assert.equal(rio.cobertura,true);assert.equal(rio.bairros.length,10)
 const jb=await (await get('bairros=3525706')).json()
 assert.equal(jb.cobertura,false);assert.deepEqual(jb.bairros,[])
 assert.equal((await get('bairros=bad')).status,400)
 assert.equal(chamadas,0)
 assert.deepEqual(await (await get('uf=SP')).json(),[{id:'3525706',nome:'José Bonifácio'}])
 assert.equal((await get('id=3525706')).status,200)
 assert.equal((await get('id=3537305')).status,503)
 global.fetch=async()=>{throw Error('offline')}
 assert.equal((await get('uf=SP')).status,503)
 global.fetch=orig
 if(process.argv.includes('--live')){
  const list=await (await get('uf=SP')).json()
  for(const nome of ['José Bonifácio','São José do Rio Preto','Planalto','Penápolis']){
   const m=list.find(x=>x.nome===nome);assert.ok(m,nome)
   const r=await get('id='+m.id);assert.equal(r.status,200,nome)
   const geo=await r.json();assert.ok(geo.features.length)
   console.log('IBGE OK:',m.nome,m.id)
  }
 }
 const mapa=fs.readFileSync('components/MapaProspeccoes.tsx','utf8')
 assert.ok(mapa.includes('todosPontos.length > 0 || limiteMunicipal'))
 assert.ok(mapa.includes('L.geoJSON(limiteMunicipal'))
 assert.ok(mapa.includes('L.marker([ponto.latitude, ponto.longitude]'))
 console.log('PASS: entrada inválida, código divergente, contingência e camada municipal sem retirar pinos.')
}
main().catch(e=>{console.error(e);process.exitCode=1})
